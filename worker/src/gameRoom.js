import {
  createDeck,
  shuffleDeck,
  evaluateInitialTable,
  resolveTurn,
  awardRemainingTableCards,
  calculateRoundScores,
} from '../../shared/rules.js';

const MAX_PLAYERS = 4;
const MIN_PLAYERS = 2;
const INACTIVITY_ALARM_MS = 30 * 60 * 1000;

function nowId() {
  return crypto.randomUUID();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function safeName(name) {
  const cleaned = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 18);
  return cleaned || 'Jugador';
}

function initialState(roomCode) {
  return {
    roomCode,
    phase: 'lobby', // lobby | playing | round_summary | game_over
    targetScore: 15,
    round: 0,
    players: [], // {id,name,token,connected,hand,capturedCards,escobasRound,scoreTotal}
    deck: [],
    table: [],
    dealerIndex: 0,
    turnPlayerId: null,
    lastCapturerId: null,
    lastEvent: null,
    roundSummary: null,
  };
}

function publicPlayer(player, state) {
  const index = state.players.findIndex((p) => p.id === player.id);
  return {
    id: player.id,
    name: player.name,
    connected: !!player.connected,
    isDealer: index === state.dealerIndex && state.players.length > 0,
    isHand: player.id === getHandPlayerId(state),
    handCount: player.hand.length,
    capturedCount: player.capturedCards.length,
    escobasRound: player.escobasRound,
    scoreTotal: player.scoreTotal,
  };
}

function getHandPlayerId(state) {
  if (!state.players.length) return null;
  const handIndex = (state.dealerIndex + 1) % state.players.length;
  return state.players[handIndex]?.id ?? null;
}

function getDealerPlayer(state) {
  if (!state.players.length) return null;
  return state.players[state.dealerIndex] || null;
}

function getPlayerById(state, playerId) {
  return state.players.find((p) => p.id === playerId) || null;
}

function getPlayerIndex(state, playerId) {
  return state.players.findIndex((p) => p.id === playerId);
}

function nextTurnPlayerId(state, fromPlayerId) {
  const idx = getPlayerIndex(state, fromPlayerId);
  if (idx < 0 || state.players.length === 0) return null;
  return state.players[(idx - 1 + state.players.length) % state.players.length].id;
}

function isRoundOver(state) {
  return state.players.length > 0 && state.players.every((p) => p.hand.length === 0) && state.deck.length === 0;
}

function needsRedeal(state) {
  return state.players.length > 0 && state.players.every((p) => p.hand.length === 0) && state.deck.length > 0;
}

function dealCardsToPlayers(state, countEach) {
  const handIndex = (state.dealerIndex + 1) % state.players.length;
  const ordered = state.players.map((_, i) => state.players[(handIndex + i) % state.players.length]);
  for (let i = 0; i < countEach; i += 1) {
    for (const p of ordered) {
      if (state.deck.length > 0) p.hand.push(state.deck.shift());
    }
  }
}

function willBeLastPlayOfRound(state) {
  const totalHandCards = state.players.reduce((s, p) => s + p.hand.length, 0);
  return state.deck.length === 0 && totalHandCards === 1;
}

function resetRoundPlayerCards(state) {
  for (const p of state.players) {
    p.hand = [];
    p.capturedCards = [];
    p.escobasRound = 0;
  }
  state.table = [];
  state.lastCapturerId = null;
  state.lastEvent = null;
  state.roundSummary = null;
}

export class GameRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.state = null;
    this.loaded = false;
  }

  async loadState() {
    if (this.loaded) return;
    const stored = await this.ctx.storage.get('state');
    this.state = stored || null;
    this.loaded = true;
  }

  async saveState() {
    if (!this.state) return;
    await this.ctx.storage.put('state', this.state);
  }

  async touchActivity() {
    // Refresh inactivity alarm. alarm() only cleans up when nobody is connected.
    await this.ctx.storage.setAlarm(Date.now() + INACTIVITY_ALARM_MS);
  }

  async ensureState(roomCode) {
    await this.loadState();
    if (!this.state) {
      this.state = initialState(roomCode);
      await this.saveState();
    } else if (roomCode && this.state.roomCode !== roomCode) {
      this.state.roomCode = roomCode;
      await this.saveState();
    }
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === '/init' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      await this.ensureState(String(body.roomCode || '').toUpperCase());
      return Response.json({ ok: true, roomCode: this.state.roomCode });
    }

    if (url.pathname === '/status') {
      await this.loadState();
      if (!this.state) return Response.json({ exists: false, roomCode: null, phase: null });
      return Response.json({
        exists: true,
        roomCode: this.state.roomCode,
        phase: this.state.phase,
        players: this.state.players.length,
      });
    }

    if (request.headers.get('Upgrade') === 'websocket') {
      const roomCode = url.pathname.split('/').pop()?.toUpperCase() || '';
      await this.ensureState(roomCode);
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      // Attachment set after JOIN/WELCOME; keep placeholder to mark unjoined socket.
      server.serializeAttachment({ joined: false, roomCode: this.state.roomCode });
      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response('Not found', { status: 404 });
  }

  async webSocketMessage(ws, message) {
    await this.loadState();
    if (!this.state) return;

    let data;
    try {
      data = JSON.parse(typeof message === 'string' ? message : new TextDecoder().decode(message));
    } catch {
      this.send(ws, { type: 'ERROR', message: 'Mensaje inválido (JSON esperado).' });
      return;
    }

    const type = data?.type;
    try {
      switch (type) {
        case 'JOIN':
        case 'RECONNECT': // alias compatible
          await this.handleJoin(ws, data);
          break;
        case 'START_GAME':
          await this.handleStartGame(ws, data);
          break;
        case 'PLAY_CARD':
          await this.handlePlayCard(ws, data);
          break;
        case 'NEXT_ROUND':
          await this.handleNextRound(ws);
          break;
        case 'LEAVE':
          await this.handleLeave(ws);
          break;
        default:
          this.send(ws, { type: 'ERROR', message: `Tipo de mensaje no soportado: ${String(type)}` });
      }
    } catch (err) {
      this.send(ws, { type: 'ERROR', message: err?.message || 'Error interno de sala.' });
    }
  }

  async webSocketClose(ws) {
    await this.loadState();
    if (!this.state) return;
    await this.handleDisconnect(ws);
  }

  async webSocketError(ws) {
    await this.loadState();
    if (!this.state) return;
    await this.handleDisconnect(ws);
  }

  async alarm() {
    await this.loadState();
    if (!this.state) return;
    const sockets = this.ctx.getWebSockets();
    const anyConnectedSocket = sockets.some((ws) => {
      const att = this.getAttachment(ws);
      return att?.joined && att?.playerId;
    });
    const anyConnectedPlayer = this.state.players.some((p) => p.connected);
    if (!anyConnectedSocket && !anyConnectedPlayer) {
      for (const ws of sockets) {
        try { ws.close(1001, 'Sala inactiva'); } catch { /* ignore */ }
      }
      await this.ctx.storage.deleteAll();
      this.state = null;
      this.loaded = true;
    }
  }

  send(ws, payload) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // socket may be dead; ignore
    }
  }

  getAttachment(ws) {
    try {
      return ws.deserializeAttachment() || {};
    } catch {
      return {};
    }
  }

  getSockets() {
    return this.ctx.getWebSockets();
  }

  getSocketByPlayerId(playerId) {
    for (const ws of this.getSockets()) {
      const att = this.getAttachment(ws);
      if (att.playerId === playerId) return ws;
    }
    return null;
  }

  async broadcastState() {
    for (const ws of this.getSockets()) {
      const att = this.getAttachment(ws);
      if (!att.joined || !att.playerId) continue;
      const player = getPlayerById(this.state, att.playerId);
      if (!player) continue;
      this.send(ws, { type: 'STATE_UPDATE', state: this.buildStateView(att.playerId) });
    }
  }

  buildStateView(playerId) {
    const player = getPlayerById(this.state, playerId);
    return {
      phase: this.state.phase,
      roomCode: this.state.roomCode,
      targetScore: this.state.targetScore,
      round: this.state.round,
      deckCount: this.state.deck.length,
      table: clone(this.state.table),
      turnPlayerId: this.state.turnPlayerId,
      lastCapturerId: this.state.lastCapturerId,
      lastEvent: clone(this.state.lastEvent),
      roundSummary: clone(this.state.roundSummary),
      myId: playerId,
      myHand: clone(player?.hand || []),
      players: this.state.players.map((p) => publicPlayer(p, this.state)),
    };
  }

  async handleJoin(ws, data) {
    const name = safeName(data?.name);
    const requestedToken = typeof data?.playerToken === 'string' ? data.playerToken : null;

    let player = null;
    if (requestedToken) {
      player = this.state.players.find((p) => p.token === requestedToken) || null;
    }

    if (!player) {
      if (this.state.phase !== 'lobby') {
        throw new Error('La partida ya comenzó y no se encontró tu asiento para reconectar.');
      }
      if (this.state.players.length >= MAX_PLAYERS) {
        throw new Error('La sala está llena (mÃ¡ximo 4 jugadores).');
      }
      player = {
        id: nowId(),
        name,
        token: nowId(),
        connected: true,
        hand: [],
        capturedCards: [],
        escobasRound: 0,
        scoreTotal: 0,
      };
      this.state.players.push(player);
      // Default dealerIndex for first round setup: last seat when round starts.
      this.state.dealerIndex = Math.max(0, this.state.players.length - 1);
    } else {
      // Reconnection: close duplicate old socket for same player if any
      const oldSocket = this.getSocketByPlayerId(player.id);
      if (oldSocket && oldSocket !== ws) {
        try { oldSocket.close(1000, 'Reconnected'); } catch { /* ignore */ }
      }
      player.connected = true;
      player.name = name || player.name;
    }

    // Someone is active: cancel pending cleanup and refresh inactivity window.
    await this.ctx.storage.deleteAlarm();
    await this.touchActivity();

    ws.serializeAttachment({
      joined: true,
      roomCode: this.state.roomCode,
      playerId: player.id,
      playerToken: player.token,
    });

    await this.saveState();
    this.send(ws, {
      type: 'WELCOME',
      playerId: player.id,
      playerToken: player.token,
      roomCode: this.state.roomCode,
    });
    await this.broadcastState();
  }

  requireJoined(ws) {
    const att = this.getAttachment(ws);
    if (!att.joined || !att.playerId) throw new Error('Debes unirte a la sala primero.');
    const player = getPlayerById(this.state, att.playerId);
    if (!player) throw new Error('Jugador no encontrado en esta sala.');
    return { att, player };
  }

  async handleStartGame(ws, data) {
    const { player } = this.requireJoined(ws);
    if (this.state.phase !== 'lobby') throw new Error('La partida ya fue iniciada.');
    if (this.state.players[0]?.id !== player.id) throw new Error('Solo el anfitrión puede iniciar la partida.');
    if (this.state.players.length < MIN_PLAYERS) throw new Error('Se necesitan al menos 2 jugadores para iniciar.');

    const target = Number(data?.targetScore);
    this.state.targetScore = target === 21 ? 21 : 15;
    this.state.round = 0;
    // Dealer for round 1 will be last seat so hand is seat 0 (host) in common flow.
    this.state.dealerIndex = this.state.players.length - 1;

    this.startRound();
    await this.saveState();
    await this.broadcastState();
  }

  startRound() {
    this.state.round += 1;
    resetRoundPlayerCards(this.state);

    this.state.deck = shuffleDeck(createDeck());
    dealCardsToPlayers(this.state, 3);
    this.state.table = this.state.deck.splice(0, 4);

    const initial = evaluateInitialTable(this.state.table);
    const dealer = getDealerPlayer(this.state);
    const handId = getHandPlayerId(this.state);

    if (initial.escobas > 0 && dealer) {
      dealer.capturedCards.push(...clone(initial.capturedCards));
      dealer.escobasRound += initial.escobas;
      this.state.table = [];
      // La escoba de mano la recoge el repartidor (pie): cuenta como última captura de la ronda.
      this.state.lastCapturerId = dealer.id;
      this.state.lastEvent = {
        type: 'ESCOBA_DE_MANO',
        playerId: dealer.id,
        playerName: dealer.name,
        count: initial.escobas,
      };
    } else {
      this.state.lastEvent = null;
    }

    this.state.turnPlayerId = handId;
    this.state.phase = 'playing';
  }

  async handlePlayCard(ws, data) {
    const { player } = this.requireJoined(ws);
    if (this.state.phase !== 'playing') throw new Error('No hay una ronda en juego.');
    if (this.state.turnPlayerId !== player.id) throw new Error('No es tu turno.');

    const playedCardId = String(data?.cardId || '');
    const selectedTableCardIds = Array.isArray(data?.selectedTableCardIds)
      ? data.selectedTableCardIds.map(String)
      : [];

    const isLastPlayOfRound = willBeLastPlayOfRound(this.state);

    const result = resolveTurn({
      hand: clone(player.hand),
      table: clone(this.state.table),
      playedCardId,
      selectedTableCardIds,
      isLastPlayOfRound,
    });

    // Apply result
    player.hand = clone(result.hand);
    this.state.table = clone(result.table);

    if (result.captured.length > 0) {
      player.capturedCards.push(...clone(result.captured));
      this.state.lastCapturerId = player.id;
    }

    if (result.isEscoba) {
      player.escobasRound += 1;
      this.state.lastEvent = { type: 'ESCOBA', playerId: player.id, playerName: player.name, count: 1 };
    } else if (result.captured.length > 0) {
      this.state.lastEvent = {
        type: 'CAPTURA',
        playerId: player.id,
        playerName: player.name,
        count: result.captured.length,
      };
    } else {
      this.state.lastEvent = { type: 'DESCARTE', playerId: player.id, playerName: player.name, count: 1 };
    }

    if (isRoundOver(this.state)) {
      this.finishRound();
    } else {
      if (needsRedeal(this.state)) {
        dealCardsToPlayers(this.state, 3);
      }
      this.state.turnPlayerId = nextTurnPlayerId(this.state, player.id);
    }

    await this.touchActivity();
    await this.saveState();
    await this.broadcastState();
  }

  finishRound() {
    // Assign remaining table cards to last capturer, if any
    if (this.state.table.length > 0 && this.state.lastCapturerId) {
      const award = awardRemainingTableCards({
        table: clone(this.state.table),
        lastCapturerId: this.state.lastCapturerId,
        players: this.state.players.map((p) => ({
          id: p.id,
          capturedCards: clone(p.capturedCards),
          escobas: p.escobasRound,
        })),
      });
      for (const ap of award.players) {
        const p = getPlayerById(this.state, ap.id);
        if (p) p.capturedCards = clone(ap.capturedCards);
      }
      this.state.table = [];
    } else if (this.state.table.length > 0 && !this.state.lastCapturerId) {
      // Defensive fallback: no captures in whole round (rare). Give remaining to hand player.
      const handId = getHandPlayerId(this.state);
      const fallback = handId ? getPlayerById(this.state, handId) : this.state.players[0];
      if (fallback) fallback.capturedCards.push(...clone(this.state.table));
      this.state.table = [];
    }

    const roundScores = calculateRoundScores(
      this.state.players.map((p) => ({
        id: p.id,
        capturedCards: clone(p.capturedCards),
        escobas: p.escobasRound,
      })),
    );

    for (const rs of roundScores) {
      const p = getPlayerById(this.state, rs.playerId);
      if (p) p.scoreTotal += rs.total;
    }

    this.state.roundSummary = {
      round: this.state.round,
      scores: roundScores,
      players: this.state.players.map((p) => ({ id: p.id, name: p.name, scoreTotal: p.scoreTotal })),
    };

    const target = this.state.targetScore;
    const reached = this.state.players.filter((p) => p.scoreTotal >= target);
    if (reached.length > 0) {
      const max = Math.max(...this.state.players.map((p) => p.scoreTotal));
      const leaders = this.state.players.filter((p) => p.scoreTotal === max);
      this.state.phase = leaders.length === 1 ? 'game_over' : 'round_summary';
    } else {
      this.state.phase = 'round_summary';
    }

    this.state.turnPlayerId = null;
    this.state.lastEvent = { type: 'FIN_RONDA' };
  }

  async handleNextRound(ws) {
    const { player } = this.requireJoined(ws);
    if (this.state.phase !== 'round_summary') throw new Error('Solo puedes iniciar la siguiente ronda al terminar una ronda.');
    if (this.state.players[0]?.id !== player.id) throw new Error('Solo el anfitrión puede iniciar la siguiente ronda.');

    // Rotate dealer to next seat
    this.state.dealerIndex = (this.state.dealerIndex + 1) % this.state.players.length;
    this.startRound();

    await this.saveState();
    await this.broadcastState();
  }

  async handleLeave(ws) {
    const att = this.getAttachment(ws);
    if (att?.playerId) {
      const player = getPlayerById(this.state, att.playerId);
      if (player) {
        player.connected = false;
      }
    }
    try { ws.close(1000, 'Leave'); } catch { /* ignore */ }
    await this.afterDisconnect();
  }

  async handleDisconnect(ws) {
    const att = this.getAttachment(ws);
    if (att?.playerId) {
      const player = getPlayerById(this.state, att.playerId);
      // Only mark disconnected if no other active socket for same player exists.
      const stillConnected = this.getSockets().some((s) => {
        if (s === ws) return false;
        const a = this.getAttachment(s);
        return a.playerId === att.playerId;
      });
      if (player && !stillConnected) {
        player.connected = false;
      }
    }
    await this.afterDisconnect();
  }

  async afterDisconnect() {
    const anyConnected = this.getSockets().some((s) => {
      const a = this.getAttachment(s);
      return a.joined && a.playerId;
    });

    // If lobby and nobody connected, clear players eventually via alarm; keep simple.
    if (!anyConnected) {
      // mark all disconnected
      for (const p of this.state.players) p.connected = false;
      await this.ctx.storage.setAlarm(Date.now() + INACTIVITY_ALARM_MS);
    }

    await this.saveState();
    // Broadcast updated connection states to any remaining sockets (usually none)
    await this.broadcastState();
  }
}






