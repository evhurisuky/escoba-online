import { API_BASE_URL, WS_BASE_URL } from './config.js';

export class RoomSocket {
  constructor({ onWelcome, onState, onError, onStatus } = {}) {
    this.ws = null;
    this.roomCode = null;
    this.onWelcome = onWelcome || (() => {});
    this.onState = onState || (() => {});
    this.onError = onError || (() => {});
    this.onStatus = onStatus || (() => {});
    this.manualClose = false;
    this.joinPayload = null; // { roomCode, name, playerToken }
    this.reconnectTimer = null;
    this.reconnectAttempt = 0;
    this.maxReconnectDelay = 10000;
  }

  get connected() {
    return this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  async createRoom() {
    const res = await fetch(`${API_BASE_URL}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`No se pudo crear la sala (${res.status}) ${text}`.trim());
    }
    const data = await res.json();
    return data.roomCode;
  }

  connect({ roomCode, name, playerToken }) {
    this.clearReconnectTimer();
    this.manualClose = false;
    this.roomCode = String(roomCode || '').trim().toUpperCase();
    this.joinPayload = {
      roomCode: this.roomCode,
      name: String(name || 'Jugador').trim().slice(0, 18) || 'Jugador',
      playerToken: playerToken || undefined,
    };
    this.openSocket();
    return this;
  }

  updateJoinPayload(patch = {}) {
    if (!this.joinPayload) return;
    this.joinPayload = { ...this.joinPayload, ...patch };
    if (this.joinPayload.roomCode) {
      this.roomCode = String(this.joinPayload.roomCode).trim().toUpperCase();
      this.joinPayload.roomCode = this.roomCode;
    }
  }

  openSocket() {
    const payload = this.joinPayload;
    if (!payload?.roomCode) return;

    // Close existing socket without triggering manual-close semantics for reconnects
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
        this.ws.onopen = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    const url = `${WS_BASE_URL}/ws/${encodeURIComponent(payload.roomCode)}`;
    this.onStatus({ type: 'connecting', roomCode: payload.roomCode, attempt: this.reconnectAttempt });
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.addEventListener('open', () => {
      if (this.ws !== ws) return;
      this.reconnectAttempt = 0;
      this.onStatus({ type: 'open', roomCode: payload.roomCode });
      this.send({
        type: 'JOIN',
        name: payload.name,
        playerToken: payload.playerToken || undefined,
      });
    });

    ws.addEventListener('message', (event) => {
      if (this.ws !== ws) return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        this.onError({ message: 'Mensaje inválido del servidor.' });
        return;
      }
      this.handleMessage(msg);
    });

    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.onStatus({ type: 'closed', roomCode: payload.roomCode, manual: this.manualClose });
      if (!this.manualClose && this.joinPayload?.roomCode) {
        this.scheduleReconnect();
      }
    });

    ws.addEventListener('error', () => {
      if (this.ws !== ws) return;
      // Let close handler manage reconnect; emit status for UI.
      this.onStatus({ type: 'error', roomCode: payload.roomCode });
    });
  }

  scheduleReconnect() {
    if (this.manualClose || !this.joinPayload?.roomCode) return;
    this.clearReconnectTimer();
    const delay = Math.min(1000 * (2 ** this.reconnectAttempt), this.maxReconnectDelay);
    this.reconnectAttempt += 1;
    this.onStatus({
      type: 'reconnecting',
      roomCode: this.joinPayload.roomCode,
      attempt: this.reconnectAttempt,
      delayMs: delay,
    });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualClose && this.joinPayload?.roomCode) {
        this.openSocket();
      }
    }, delay);
  }

  clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  handleMessage(msg) {
    switch (msg?.type) {
      case 'WELCOME':
        // Keep latest token for future auto-reconnects
        if (this.joinPayload) {
          this.joinPayload.playerToken = msg.playerToken || this.joinPayload.playerToken;
          this.joinPayload.roomCode = msg.roomCode || this.joinPayload.roomCode;
          this.roomCode = this.joinPayload.roomCode;
        }
        this.onWelcome(msg);
        break;
      case 'STATE_UPDATE':
        this.onState(msg.state);
        break;
      case 'ERROR':
        this.onError(msg);
        break;
      default:
        // ignore unknown messages
        break;
    }
  }

  send(payload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.ws.send(JSON.stringify(payload));
    return true;
  }

  startGame(targetScore = 15) {
    return this.send({ type: 'START_GAME', targetScore });
  }

  playCard(cardId, selectedTableCardIds = []) {
    return this.send({ type: 'PLAY_CARD', cardId, selectedTableCardIds });
  }

  nextRound() {
    return this.send({ type: 'NEXT_ROUND' });
  }

  leave() {
    this.manualClose = true;
    this.clearReconnectTimer();
    this.send({ type: 'LEAVE' });
    this.disconnect(false);
    this.joinPayload = null;
    this.reconnectAttempt = 0;
  }

  disconnect(clearPayload = false) {
    this.manualClose = true;
    this.clearReconnectTimer();
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      try {
        ws.onclose = null;
        ws.close();
      } catch {
        // ignore
      }
    }
    if (clearPayload) {
      this.joinPayload = null;
      this.reconnectAttempt = 0;
    }
  }
}
