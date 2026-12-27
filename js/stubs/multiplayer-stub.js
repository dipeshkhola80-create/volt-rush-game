// Zero-dependency Multiplayer stub used ONLY in the Playgama build target.
export class MultiplayerClient {
  constructor() {
    this.connected = false;
  }
  getSnapshot() { return { user: null, players: [], isHost: false }; }
  pushTelemetry() {}
  setAppearance() {}
  async finishRoom() {}
  async leaveRoom() {}
  dispose() {}
}

export class MultiplayerUI {
  constructor() {}
  async initLaunchFlow() { return false; }
  open() {}
  close() {}
  showResult() {}
}
