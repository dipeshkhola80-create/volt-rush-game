import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth, signInAsGuest, signInWithVerifiedCustomToken, handleFirestoreError, OperationType } from './firebase.js';
import { crazyGames } from './crazygames.js';
import {
  generateRoomCode,
  generateGuestName,
  normalizeRoomCode,
  isValidRoomCode,
  sanitizeDisplayName,
  sanitizeAvatarUrl,
  pickCarColor,
  clampTelemetry,
  clampAppearance,
  computeStandings,
  shouldSendSync,
  clampLobbySize,
  MIN_PLAYERS,
  MAX_PLAYERS,
  SYNC_INTERVAL_MS,
} from './mp-logic.js';

export class MultiplayerClient {
  constructor() {
    this.user = null;
    this.authReady = false;
    this.authError = '';
    this.identitySource = 'guest'; // 'guest' | 'crazygames-display' | 'crazygames-verified'
    this.myName = generateGuestName();
    this.myAvatar = '';
    this.myColor = pickCarColor(0);
    this.myAppearance = clampAppearance({});
    this.roomId = null;
    this.room = null;
    this.players = [];
    this.unsubRoom = null;
    this.unsubPlayers = null;
    this.lastSentMs = 0;
    this.lastSentState = null;
    this.sending = false;
    this.listeners = new Set();
    this.sessionPromise = null;

    onAuthStateChanged(auth, user => {
      this.user = user;
      this.authReady = true;
      this.emit('auth');
    });

    // React if the player logs into/out of CrazyGames without any forced popup.
    crazyGames.onChange(state => {
      if (state.signedIn && state.user) {
        this.myName = sanitizeDisplayName(state.user.username, this.myName);
        this.myAvatar = sanitizeAvatarUrl(state.user.profilePictureUrl);
        this.identitySource = state.authEndpointConfigured ? this.identitySource : 'crazygames-display';
      } else {
        this.myAvatar = '';
        this.identitySource = 'guest';
      }
      this.emit('identity');
    });

    if (typeof addEventListener === 'function') {
      addEventListener('pagehide', () => {
        if (this.roomId) crazyGames.leftRoom();
      });
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(type) {
    for (const fn of this.listeners) fn(type, this.getSnapshot());
  }

  getSnapshot() {
    return {
      authReady: this.authReady,
      authError: this.authError,
      user: this.user,
      identitySource: this.identitySource,
      crazyGamesState: crazyGames.getState(),
      roomId: this.roomId,
      room: this.room,
      players: this.players,
      standings: computeStandings(this.players),
      isHost: Boolean(this.user && this.room && this.room.hostUid === this.user.uid),
      minPlayers: MIN_PLAYERS,
      maxPlayers: clampLobbySize(this.room?.maxPlayers ?? MAX_PLAYERS),
      myName: this.myName,
      myAvatar: this.myAvatar,
      myColor: this.myColor,
    };
  }

  // Ensures the player has an active session silently (no login popup, ever).
  // Order:
  //   1. CrazyGames SDK init -> retrieve username/avatar for display if signed in.
  //   2. If a trusted auth backend URL (VITE_CRAZYGAMES_AUTH_URL) is configured AND CrazyGames JWT exists,
  //      verify JWT server-side and sign into Firebase with the returned custom token.
  //   3. Otherwise silently sign in via Firebase Anonymous Auth so guests play immediately.
  async ensureSession() {
    if (this.sessionPromise) return this.sessionPromise;
    this.sessionPromise = (async () => {
      this.authError = '';
      const cg = await crazyGames.init();
      if (cg.signedIn && cg.user) {
        this.myName = sanitizeDisplayName(cg.user.username, this.myName);
        this.myAvatar = sanitizeAvatarUrl(cg.user.profilePictureUrl);
        this.identitySource = 'crazygames-display';
        if (cg.hasToken && cg.authEndpointConfigured) {
          try {
            const exchanged = await crazyGames.exchangeTokenForFirebaseCustomToken();
            if (exchanged?.customToken) {
              await signInWithVerifiedCustomToken(exchanged.customToken);
              if (exchanged.verifiedUser?.username) {
                this.myName = sanitizeDisplayName(exchanged.verifiedUser.username, this.myName);
              }
              if (exchanged.verifiedUser?.profilePictureUrl) {
                this.myAvatar = sanitizeAvatarUrl(exchanged.verifiedUser.profilePictureUrl);
              }
              this.identitySource = 'crazygames-verified';
              this.emit('auth');
              return this.user;
            }
          } catch (err) {
            // Fall back cleanly to guest session rather than locking out the player.
            console.warn('CrazyGames verified token exchange failed, continuing as guest:', err?.message || err);
          }
        }
      }

      if (!auth.currentUser) {
        try {
          await signInAsGuest();
        } catch (err) {
          const code = err?.code || '';
          if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
            this.authError = 'Enable Anonymous sign-in in Firebase Console (Authentication → Sign-in method → Anonymous) to connect guest rooms.';
          } else {
            this.authError = err?.message || 'Could not start guest multiplayer session.';
          }
          this.emit('auth');
          throw err;
        }
      }
      this.user = auth.currentUser;
      this.authReady = true;
      this.emit('auth');
      return this.user;
    })().finally(() => {
      this.sessionPromise = null;
    });
    return this.sessionPromise;
  }

  setProfile(name, color) {
    this.myName = sanitizeDisplayName(name, this.myName);
    if (typeof color === 'number') this.myColor = color;
  }

  setAppearance(rawAppearance) {
    this.myAppearance = clampAppearance(rawAppearance);
  }

  async createRoom({ mode = 'race', weather = 'Sunset', density = 1, targetDistance = 2000, maxPlayers = MAX_PLAYERS, name, color } = {}) {
    await this.ensureSession();
    if (!this.user) throw new Error(this.authError || 'Multiplayer session is unavailable.');
    this.setProfile(name ?? this.myName, color ?? this.myColor);
    const safeMode = mode === 'free' ? 'free' : 'race';
    const safeDist = safeMode === 'free' ? 0 : targetDistance;
    const safeMax = clampLobbySize(maxPlayers);
    const roomId = generateRoomCode();
    const roomPath = `rooms/${roomId}`;
    try {
      await setDoc(doc(db, 'rooms', roomId), {
        hostUid: this.user.uid,
        hostName: this.myName,
        mode: safeMode,
        status: 'waiting',
        weather,
        density,
        targetDistance: safeDist,
        maxPlayers: safeMax,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, roomPath);
    }

    const playerPath = `rooms/${roomId}/players/${this.user.uid}`;
    try {
      await setDoc(doc(db, 'rooms', roomId, 'players', this.user.uid), {
        uid: this.user.uid,
        roomId,
        name: this.myName,
        avatarUrl: sanitizeAvatarUrl(this.myAvatar),
        color: this.myColor,
        x: 1.8,
        latV: 0,
        distance: 0,
        speed: 0,
        steer: 0,
        brake: 0,
        finished: false,
        finishTimeMs: 0,
        hornSeq: 0,
        hornMs: 0,
        ...this.myAppearance,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, playerPath);
    }

    this.attachRoom(roomId, {
      hostUid: this.user.uid,
      hostName: this.myName,
      mode: safeMode,
      status: 'waiting',
      weather,
      density,
      targetDistance: safeDist,
      maxPlayers: safeMax,
    }, 1);
    return roomId;
  }

  async joinRoom(rawCode, { name, color } = {}) {
    await this.ensureSession();
    if (!this.user) throw new Error(this.authError || 'Multiplayer session is unavailable.');
    const roomId = normalizeRoomCode(rawCode);
    if (!isValidRoomCode(roomId)) throw new Error('Enter a valid 6-character room code.');
    const roomPath = `rooms/${roomId}`;
    let snap;
    try {
      snap = await getDoc(doc(db, 'rooms', roomId));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, roomPath);
    }
    if (!snap.exists()) throw new Error(`Room ${roomId} not found.`);
    const data = snap.data();
    if (data.status === 'finished') throw new Error(`Room ${roomId} has already finished.`);

    const roomMax = clampLobbySize(data.maxPlayers ?? MAX_PLAYERS);
    const playersSnap = await getDocs(
      query(collection(db, 'rooms', roomId, 'players'), where('roomId', '==', roomId), limit(MAX_PLAYERS))
    );
    const alreadyInRoom = playersSnap.docs.some(d => d.id === this.user.uid);
    if (!alreadyInRoom && playersSnap.size >= roomMax) {
      throw new Error(`Room ${roomId} is full (${playersSnap.size}/${roomMax}).`);
    }

    this.setProfile(name ?? this.myName, color ?? pickCarColor(playersSnap.size));
    const playerPath = `rooms/${roomId}/players/${this.user.uid}`;
    try {
      await setDoc(doc(db, 'rooms', roomId, 'players', this.user.uid), {
        uid: this.user.uid,
        roomId,
        name: this.myName,
        avatarUrl: sanitizeAvatarUrl(this.myAvatar),
        color: this.myColor,
        x: 1.8,
        latV: 0,
        distance: 0,
        speed: 0,
        steer: 0,
        brake: 0,
        finished: false,
        finishTimeMs: 0,
        hornSeq: 0,
        hornMs: 0,
        ...this.myAppearance,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, playerPath);
    }

    const nextCount = playersSnap.size + (alreadyInRoom ? 0 : 1);
    this.attachRoom(roomId, data, nextCount);
    return roomId;
  }

  attachRoom(roomId, initialRoom = null, initialPlayerCount = null) {
    this.detachListeners();
    this.roomId = roomId;
    this.room = initialRoom;
    this.lastSentState = null;
    this.lastSentMs = 0;
    if (initialRoom) this.syncPlatformRoom(initialPlayerCount);

    const roomPath = `rooms/${roomId}`;
    this.unsubRoom = onSnapshot(
      doc(db, 'rooms', roomId),
      snap => {
        if (!snap.exists()) {
          this.room = null;
          crazyGames.leftRoom();
          this.emit('room-closed');
          return;
        }
        const prevStatus = this.room?.status;
        this.room = snap.data();
        this.syncPlatformRoom();
        this.emit(prevStatus !== this.room.status ? 'room-status' : 'room');
      },
      error => handleFirestoreError(error, OperationType.GET, roomPath)
    );

    const playersPath = `rooms/${roomId}/players`;
    const playersQuery = query(
      collection(db, 'rooms', roomId, 'players'),
      where('roomId', '==', roomId),
      limit(MAX_PLAYERS)
    );
    this.unsubPlayers = onSnapshot(
      playersQuery,
      snap => {
        const nowMs = Date.now();
        this.players = snap.docs.map(d => ({
          ...d.data(),
          _recvMs: nowMs,
        }));
        this.syncPlatformRoom();
        this.emit('players');
      },
      error => handleFirestoreError(error, OperationType.LIST, playersPath)
    );
  }

  syncPlatformRoom(playerCountOverride = null) {
    if (!this.roomId || !this.room) {
      crazyGames.leftRoom();
      return;
    }
    if (this.room.status === 'finished') {
      crazyGames.leftRoom();
      return;
    }
    const maxP = clampLobbySize(this.room.maxPlayers ?? MAX_PLAYERS);
    const count = Number.isFinite(playerCountOverride) ? playerCountOverride : this.players.length;
    const hasSpace = count < maxP;
    const isJoinable = hasSpace && (this.room.status === 'waiting' || this.room.mode === 'free');
    crazyGames.updateRoom({
      roomId: this.roomId,
      isJoinable,
      inviteParams: { roomCode: this.roomId, roomId: this.roomId },
    });
  }

  getInviteLink(roomId = this.roomId) {
    return crazyGames.getInviteLink(roomId);
  }

  getInviteLinkInfo(roomId = this.roomId) {
    return crazyGames.getInviteLinkInfo(roomId);
  }

  async startRace() {
    if (!this.roomId || !this.user || !this.room || this.room.hostUid !== this.user.uid) return;
    if (this.room.status !== 'waiting') return;
    const roomPath = `rooms/${this.roomId}`;
    try {
      await updateDoc(doc(db, 'rooms', this.roomId), {
        status: 'racing',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  async finishRoom() {
    if (!this.roomId || !this.user || !this.room || this.room.hostUid !== this.user.uid) return;
    if (this.room.status !== 'racing') return;
    const roomPath = `rooms/${this.roomId}`;
    try {
      await updateDoc(doc(db, 'rooms', this.roomId), {
        status: 'finished',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  // Throttled telemetry push (~350ms) so highway sessions stay smooth without exhausting Firestore quota.
  pushTelemetry(rawState, force = false) {
    if (!this.roomId || !this.user || this.sending) return;
    const nowMs = performance.now();
    const clamped = clampTelemetry(rawState);
    if (!force && !shouldSendSync(this.lastSentState, clamped, nowMs, this.lastSentMs, SYNC_INTERVAL_MS)) {
      return;
    }
    this.sending = true;
    this.lastSentMs = nowMs;
    this.lastSentState = clamped;
    const playerPath = `rooms/${this.roomId}/players/${this.user.uid}`;
    updateDoc(doc(db, 'rooms', this.roomId, 'players', this.user.uid), {
      ...clamped,
      name: this.myName,
      avatarUrl: sanitizeAvatarUrl(this.myAvatar),
      color: this.myColor,
      ...this.myAppearance,
      updatedAt: serverTimestamp(),
    })
      .catch(error => handleFirestoreError(error, OperationType.UPDATE, playerPath))
      .finally(() => {
        this.sending = false;
      });
  }

  detachListeners() {
    if (this.unsubRoom) {
      this.unsubRoom();
      this.unsubRoom = null;
    }
    if (this.unsubPlayers) {
      this.unsubPlayers();
      this.unsubPlayers = null;
    }
  }

  async leaveRoom() {
    const rid = this.roomId;
    const uid = this.user?.uid;
    this.detachListeners();
    crazyGames.leftRoom();
    this.roomId = null;
    this.room = null;
    this.players = [];
    this.lastSentState = null;
    if (rid && uid) {
      const playerPath = `rooms/${rid}/players/${uid}`;
      try {
        await deleteDoc(doc(db, 'rooms', rid, 'players', uid));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, playerPath);
      }
    }
    this.emit('left');
  }
}
