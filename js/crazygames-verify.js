// Pure Web Crypto / Node 20+ RS256 JWT verification helper for CrazyGames SDK v3 user tokens.
// Contains NO firebase-admin imports so it can be reused safely inside any trusted backend or Cloud Function
// once you deploy on a user-owned Firebase project with Cloud Billing enabled.

export const CRAZYGAMES_PUBLIC_KEY_URL = 'https://sdk.crazygames.com/publicKey.json';

function base64UrlToUint8Array(input) {
  const str = String(input || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = str.padEnd(str.length + ((4 - (str.length % 4)) % 4), '=');
  if (typeof atob === 'function') {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

function decodeJsonSegment(segment) {
  const bytes = base64UrlToUint8Array(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text);
}

function pemToArrayBuffer(pem) {
  const stripped = String(pem || '')
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  return base64UrlToUint8Array(stripped).buffer;
}

async function importRsaPublicKey(publicKey, subtle) {
  if (!publicKey) throw new Error('Missing CrazyGames public key.');
  if (typeof publicKey === 'object' && publicKey.type === 'public') {
    return publicKey; // Already a CryptoKey
  }
  if (typeof publicKey === 'object' && publicKey.kty === 'RSA') {
    return subtle.importKey(
      'jwk',
      publicKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
  }
  if (typeof publicKey === 'string' && publicKey.includes('BEGIN PUBLIC KEY')) {
    return subtle.importKey(
      'spki',
      pemToArrayBuffer(publicKey),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
  }
  throw new Error('Unsupported public key format.');
}

/**
 * Verifies a CrazyGames SDK v3 RS256 JWT strictly (algorithm, RSA-SHA256 signature, exp, optional nbf, and gameId).
 * Never trusts client-provided user IDs or usernames outside the verified signature.
 *
 * @param {string} token - JWT returned by CrazyGames.SDK.user.getUserToken()
 * @param {object} options
 * @param {string|object|CryptoKey} options.publicKey - PEM SPKI string, JWK object, or CryptoKey
 * @param {string} options.expectedGameId - Your CrazyGames gameId (mandatory to prevent cross-game replay)
 * @param {number} [options.nowSec] - Current UNIX timestamp in seconds (defaults to Date.now()/1000)
 * @param {number} [options.clockSkewSec] - Allowed skew in seconds (default 60)
 * @param {SubtleCrypto} [options.subtle] - Optional SubtleCrypto override
 */
export async function verifyCrazyGamesToken(
  token,
  { publicKey, expectedGameId, nowSec = Math.floor(Date.now() / 1000), clockSkewSec = 60, subtle = globalThis.crypto?.subtle } = {}
) {
  if (!subtle) throw new Error('Web Crypto SubtleCrypto is unavailable in this runtime.');
  if (typeof token !== 'string' || !token.trim()) {
    throw new Error('Missing CrazyGames token.');
  }
  if (typeof expectedGameId !== 'string' || !expectedGameId.trim()) {
    throw new Error('expectedGameId is required to prevent cross-game token replay.');
  }

  const parts = token.trim().split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Malformed JWT.');
  }

  let header;
  let payload;
  try {
    header = decodeJsonSegment(parts[0]);
    payload = decodeJsonSegment(parts[1]);
  } catch {
    throw new Error('Malformed JWT JSON payload.');
  }

  if (!header || header.alg !== 'RS256') {
    throw new Error('Unsupported JWT algorithm; expected RS256.');
  }
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid JWT payload.');
  }

  const key = await importRsaPublicKey(publicKey, subtle);
  const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const signature = base64UrlToUint8Array(parts[2]);
  const validSig = await subtle.verify('RSASSA-PKCS1-v1_5', key, signature, signingInput);
  if (!validSig) {
    throw new Error('Invalid CrazyGames JWT signature.');
  }

  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    throw new Error('Missing JWT exp claim.');
  }
  if (payload.exp + clockSkewSec <= nowSec) {
    throw new Error('CrazyGames token has expired.');
  }
  if (typeof payload.nbf === 'number' && payload.nbf - clockSkewSec > nowSec) {
    throw new Error('CrazyGames token is not yet valid.');
  }
  if (payload.gameId !== expectedGameId) {
    throw new Error('CrazyGames token gameId mismatch.');
  }
  if (typeof payload.userId !== 'string' || !payload.userId.trim()) {
    throw new Error('CrazyGames token missing userId claim.');
  }

  return {
    userId: payload.userId,
    username: typeof payload.username === 'string' ? payload.username : '',
    profilePictureUrl: typeof payload.profilePictureUrl === 'string' ? payload.profilePictureUrl : '',
    gameId: payload.gameId,
    exp: payload.exp,
  };
}
