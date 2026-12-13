import {
  createDeck,
  shuffleDeck,
  evaluateInitialTable,
  resolveTurn,
  calculateRoundScores,
  awardRemainingTableCards,
} from '../shared/rules.js';
import { render, renderCard, showBanner, showModal, hideModal, renderRoundSummary, getWinners } from './render.js';
import { RoomSocket } from './ws.js';

const HUMAN_ID = 'human';
const SESSION_KEY = 'escoba-online-session-v1';
const TARGET_KEY = 'escoba-target-score-v1';
const BOT_COUNT_KEY = 'escoba-bot-count-v1';
const NAME_KEY = 'escoba-online-name-v1';

let state = null;
let busy = false;
let roundScoresCache = [];
let selectedTargetScore = loadTargetScore();
let selectedBotCount = loadBotCount();

let mode = 'local'; // local | online
let socket = null;
let myOnlineId = null;
let lastOnlineEventKey = null;
let onlineConnectionStatus = 'local';

function loadTargetScore() {
  try { const n = Number(localStorage.getItem(TARGET_KEY)); return n === 21 ? 21 : 15; } catch { return 15; }
}
function saveTargetScore(v) { selectedTargetScore = v === 21 ? 21 : 15; try { localStorage.setItem(TARGET_KEY, String(selectedTargetScore)); } catch {} }
function normalizeBotCount(v) {
  const n = Number(v);
  return (n === 2 || n === 3) ? n : 1;
}
function loadBotCount() {
  try { return normalizeBotCount(localStorage.getItem(BOT_COUNT_KEY)); } catch { return 1; }
}
function saveBotCount(v) {
  selectedBotCount = normalizeBotCount(v);
  try { localStorage.setItem(BOT_COUNT_KEY, String(selectedBotCount)); } catch {}
}
function loadOnlineName() { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } }
function saveOnlineName(name) { try { localStorage.setItem(NAME_KEY, name); } catch {} }
function loadOnlineSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return { roomCode: '', playerToken: '', name: '' };
    const data = JSON.parse(raw);
    return { roomCode: String(data?.roomCode || '').trim().toUpperCase(), playerToken: String(data?.playerToken || ''), name: String(data?.name || '') };
  } catch { return { roomCode: '', playerToken: '', name: '' }; }
}
function saveOnlineSession({ roomCode, playerToken, name }) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ roomCode: String(roomCode || '').trim().toUpperCase(), playerToken: String(playerToken || ''), name: String(name || '') })); } catch {}
}
function clearOnlineSession(keepName = true) {
  const prev = loadOnlineSession();
  try { sessionStorage.removeItem(SESSION_KEY); } catch {}
  if (keepName && prev.name) saveOnlineSession({ roomCode: '', playerToken: '', name: prev.name });
}

function cloneCard(c) { return c ? { ...c } : c; }
function cloneCards(cards) { return (cards || []).map(cloneCard); }

function buildPlayers(botCount = selectedBotCount) {
  const players = [{
    id: HUMAN_ID, name: 'Tú', isHuman: true, hand: [], capturedCards: [], capturedCount: 0,
    escobasRound: 0, scoreTotal: 0, isDealer: false, isHand: false, connected: true,
  }];
  const n = normalizeBotCount(botCount);
  for (let i = 0; i < n; i += 1) {
    players.push({
      id: 'cpu' + (i + 1), name: n === 1 ? 'CPU' : ('CPU ' + (i + 1)), isHuman: false,
      hand: [], capturedCards: [], capturedCount: 0, escobasRound: 0, scoreTotal: 0,
      isDealer: false, isHand: false, connected: true,
    });
  }
  return players;
}

function initialState(targetScore = selectedTargetScore, botCount = selectedBotCount) {
  const n = normalizeBotCount(botCount);
  return {
    phase: 'lobby', mode: 'local', roomCode: 'LOCAL', connectionStatus: 'local',
    targetScore, botCount: n, round: 0, deck: [], deckCount: 0, table: [],
    turnPlayerId: HUMAN_ID, lastCapturerId: null, players: buildPlayers(botCount),
    selectedHandCardId: null, selectedTableCardIds: [], message: '',
  };
}

function getPlayer(id) { return (state.players || []).find((p) => p.id === id) || null; }
function getPlayerIndex(id) { return (state.players || []).findIndex((p) => p.id === id); }
function nextPlayerId(id) { const idx = getPlayerIndex(id); if (idx < 0) return state.players[0]?.id; return state.players[(idx - 1 + state.players.length) % state.players.length].id; }
function syncCounts() { for (const p of state.players) { p.capturedCount = (p.capturedCards || []).length; p.handCount = (p.hand || []).length; } state.deckCount = (state.deck || []).length; }

function resetRoundFlags() {
  for (const p of state.players) { p.hand = []; p.capturedCards = []; p.escobasRound = 0; p.capturedCount = 0; }
  state.table = [];
  state.lastCapturerId = null;
  state.selectedHandCardId = null;
  state.selectedTableCardIds = [];
}
function setRolesForRound() {
  const total = state.players.length;
  const dealerIndex = ((state.round - 1) % total + total) % total; // round 1 dealer index 0
  const handIndex = (dealerIndex + 1) % total;
  state.players.forEach((p, idx) => { p.isDealer = idx === dealerIndex; p.isHand = idx === handIndex; });
}
function getHandPlayer() { return state.players.find((p) => p.isHand) || state.players[0]; }
function getDealerPlayer() { return state.players.find((p) => p.isDealer) || state.players[0]; }

function dealCardsToPlayers(count) {
  const handIndex = state.players.indexOf(getHandPlayer());
  const orderedPlayers = state.players.map((_, i) =>
    state.players[(handIndex - i + state.players.length) % state.players.length]
  );
  for (let r = 0; r < count; r += 1) {
    for (const p of orderedPlayers) {
      if (state.deck.length === 0) return;
      p.hand.push(state.deck.shift());
    }
  }
}

function willBeLastPlayOfRound() {
  const totalHandCards = state.players.reduce((sum, p) => sum + (p.hand?.length || 0), 0);
  return (state.deck?.length || 0) === 0 && totalHandCards === 1;
}
function isRoundOver() { return state.players.every((p) => (p.hand?.length || 0) === 0) && (state.deck?.length || 0) === 0; }
function needsRedeal() { return state.players.every((p) => (p.hand?.length || 0) === 0) && (state.deck?.length || 0) > 0; }
function myHumanId() { return mode === 'online' ? myOnlineId : HUMAN_ID; }
function renderLocal() {
  if (!state) return;
  if (mode === 'local') state.mode = 'local';
  const subtitle = document.getElementById('modeSubtitle');
  if (subtitle) subtitle.textContent = mode === 'online' ? ('Modo online (sala ' + (state.roomCode || '----') + ')') : 'Modo local (vs CPU)';
  render(state);
}

function startNewRound() {
  state.round += 1;
  state.phase = 'playing';
  resetRoundFlags();
  setRolesForRound();
  state.deck = shuffleDeck(createDeck());
  dealCardsToPlayers(3);
  state.table = state.deck.splice(0, 4).map(cloneCard);

  const initial = evaluateInitialTable(state.table);
  const dealer = getDealerPlayer();
  const handPlayer = getHandPlayer();
  if (initial.escobas > 0) {
    dealer.capturedCards.push(...cloneCards(initial.capturedCards));
    dealer.escobasRound += initial.escobas;
    state.table = [];
    // La escoba de mano la recoge el repartidor (pie) y cuenta como última captura.
    state.lastCapturerId = dealer.id;
    const msg = initial.escobas === 2 ? '¡DOBLE ESCOBA de mano!' : '¡ESCOBA de mano!';
    showBanner(msg + ' Se las lleva ' + dealer.name + '.', { escoba: true, duration: 2200 });
  }

  state.turnPlayerId = handPlayer.id;
  // lastCapturerId ya pudo quedar seteado por escoba de mano; si no, null.
  state.selectedHandCardId = null;
  state.selectedTableCardIds = [];
  state.message = initial.escobas > 0
    ? dealer.name + ' hizo escoba de mano. Juega ' + handPlayer.name + '.'
    : 'Ronda ' + state.round + '. Juega ' + handPlayer.name + '.';
  syncCounts();
  renderAndMaybeAutoTurn();
}

function finishRound() {
  if (!state || state.phase !== 'playing') return;
  if (state.table.length > 0 && state.lastCapturerId) {
    const award = awardRemainingTableCards({
      table: cloneCards(state.table),
      lastCapturerId: state.lastCapturerId,
      players: state.players.map((p) => ({ id: p.id, capturedCards: cloneCards(p.capturedCards) })),
    });
    for (const ap of award.players) {
      const p = getPlayer(ap.id);
      if (p) p.capturedCards = cloneCards(ap.capturedCards);
    }
    state.table = [];
  } else if (state.table.length > 0 && !state.lastCapturerId) {
    // Caso defensivo: no hubo capturas en toda la ronda.
    const fallback = getHandPlayer() || state.players[0];
    if (fallback) fallback.capturedCards.push(...cloneCards(state.table));
    state.table = [];
  }

  const scores = calculateRoundScores(state.players.map((p) => ({ id: p.id, capturedCards: cloneCards(p.capturedCards), escobas: p.escobasRound })));
  for (const s of scores) { const p = getPlayer(s.playerId); if (p) p.scoreTotal += (s.total ?? s.roundTotal ?? 0); }
  roundScoresCache = scores;
  syncCounts();
  const winners = getWinners(state.players, state.targetScore);
  state.phase = winners.length > 0 ? 'game_over' : 'round_summary';
  renderLocal();
  showEndOfRoundModal(scores, winners);
}

function showEndOfRoundModal(scores, winners) {
  const isGameOver = winners.length > 0;
  const bodyHtml = renderRoundSummary(state, scores);
  const title = isGameOver
    ? (winners.length === 1 ? ('¡' + winners[0].name + ' gana la partida!') : 'Empate en la partida')
    : ('Fin de la ronda ' + state.round);
  const eyebrow = isGameOver ? 'Partida terminada' : 'Resumen de ronda';
  showModal({
    eyebrow, title, bodyHtml,
    primary: { label: isGameOver ? 'Nueva partida' : 'Siguiente ronda', disabled: false },
    secondary: { label: isGameOver ? 'Volver al inicio' : 'Reiniciar partida', disabled: false },
  });
  const primaryBtn = document.getElementById('modalPrimaryBtn');
  const secondaryBtn = document.getElementById('modalSecondaryBtn');
  if (primaryBtn) primaryBtn.onclick = () => { hideModal(); if (isGameOver) onRestart(); else onNextRound(); };
  if (secondaryBtn) secondaryBtn.onclick = () => { hideModal(); if (isGameOver) goHome(); else onRestart(); };
}

function goHome() {
  busy = false;
  if (socket) { try { socket.leave(); } catch {} try { socket.disconnect(true); } catch {} socket = null; }
  mode = 'local'; myOnlineId = null; lastOnlineEventKey = null; onlineConnectionStatus = 'local';
  state = initialState(selectedTargetScore, selectedBotCount);
  hideModal();
  renderLocal();
  showHomeScreen();
}

function onRestart() {
  busy = false;
  hideModal();
  if (mode === 'online') { leaveOnlineRoom(); return; }
  state = initialState(selectedTargetScore, selectedBotCount);
  roundScoresCache = [];
  showGameScreen();
  startNewRound();
}

function onExit() {
  busy = false;
  hideModal();
  if (mode === 'online') { leaveOnlineRoom(); return; }
  goHome();
}

function onNextRound() {
  if (busy) return;
  hideModal();
  if (mode === 'online') {
    if (state?.phase === 'game_over') { leaveOnlineRoom(); return; }
    if (!socket?.nextRound()) showBanner('No hay conexión con la sala.', { duration: 1600 });
    return;
  }
  if (!state) return;
  if (state.phase === 'game_over') { onRestart(); return; }
  if (state.phase !== 'round_summary') return;
  startNewRound();
}

function applyMove(playerId, playedCardId, selectedTableCardIds) {
  const player = getPlayer(playerId);
  if (!player) return false;
  const isLast = willBeLastPlayOfRound();
  const result = resolveTurn({
    hand: cloneCards(player.hand),
    table: cloneCards(state.table),
    playedCardId,
    selectedTableCardIds: [...selectedTableCardIds],
    isLastPlayOfRound: isLast,
  });

  player.hand = cloneCards(result.hand);
  state.table = cloneCards(result.table).map((c) => ({ ...c, _justPlayed: c.id === result.playedCard?.id && (selectedTableCardIds || []).length === 0 }));
  if (result.captured.length > 0) {
    player.capturedCards.push(...cloneCards(result.captured));
    state.lastCapturerId = player.id;
  }
  if (result.isEscoba) {
    player.escobasRound += 1;
    showBanner('¡ESCOBA! ' + player.name + ' se lleva las cartas.', { escoba: true, duration: 1800 });
  } else if (result.captured.length > 0) {
    showBanner(player.name + ' captura ' + result.captured.length + ' cartas.', { duration: 1000 });
  } else {
    showBanner(player.name + ' descarta.', { duration: 700 });
  }

  state.selectedHandCardId = null;
  state.selectedTableCardIds = [];
  syncCounts();

  if (isRoundOver()) {
    renderLocal();
    busy = true;
    setTimeout(() => { busy = false; finishRound(); }, result.isEscoba ? 900 : 450);
    return true;
  }
  if (needsRedeal()) {
    dealCardsToPlayers(3);
    syncCounts();
    showBanner('Nuevas cartas repartidas.', { duration: 1100 });
  }
  state.turnPlayerId = nextPlayerId(playerId);
  return false;
}

function renderAndMaybeAutoTurn() { renderLocal(); maybeRunBotTurn(); }

function maybeRunBotTurn() {
  if (mode !== 'local' || busy || !state || state.phase !== 'playing') return;
  const current = getPlayer(state.turnPlayerId);
  if (!current || current.isHuman) return;
  busy = true;
  const delay = 550 + Math.floor(Math.random() * 450);
  setTimeout(() => {
    try {
      if (!state || state.phase !== 'playing') { busy = false; return; }
      const bot = getPlayer(state.turnPlayerId);
      if (!bot || bot.isHuman) { busy = false; return; }
      const move = chooseBotMove(bot);
      busy = false;
      const ended = applyMove(bot.id, move.playedCardId, move.selectedTableCardIds);
      if (!ended) renderAndMaybeAutoTurn(); else renderLocal();
    } catch (err) {
      console.error('Bot turn error', err);
      busy = false;
      try {
        const bot = getPlayer(state?.turnPlayerId);
        if (bot && !bot.isHuman && bot.hand?.length) {
          const ended = applyMove(bot.id, bot.hand[0].id, []);
          if (!ended) renderAndMaybeAutoTurn();
        }
      } catch (e2) { console.error('Bot fallback error', e2); renderLocal(); }
    }
  }, delay);
}

function findCaptureCombos(card, table) {
  const combos = [];
  const target = 15 - card.value;
  const n = table.length;
  function rec(start, sum, ids) {
    if (sum === target && ids.length > 0) { combos.push([...ids]); return; }
    if (sum >= target) return;
    for (let i = start; i < n; i += 1) { ids.push(table[i].id); rec(i + 1, sum + table[i].value, ids); ids.pop(); }
  }
  rec(0, 0, []);
  return combos;
}

function chooseBotMove(bot) {
  const hand = cloneCards(bot.hand || []);
  const table = cloneCards(state.table || []);
  let best = null;

  for (const card of hand) {
    if (table.length > 0) {
      const sumAll = table.reduce((s, c) => s + c.value, 0) + card.value;
      if (sumAll === 15) {
        const allIds = table.map((c) => c.id);
        const score = 100 + card.value;
        if (!best || score > best.score) best = { playedCardId: card.id, selectedTableCardIds: allIds, score };
      }
    }
  }
  if (!best) {
    for (const card of hand) {
      const combos = findCaptureCombos(card, table);
      for (const combo of combos) {
        const capturedCards = combo.map((id) => table.find((c) => c.id === id)).filter(Boolean);
        let score = 10 + capturedCards.length * 2 + (capturedCards.some((c) => c.suit === 'oros' && c.rank === 7) ? 8 : 0) + (capturedCards.filter((c) => c.suit === 'oros').length * 0.5) + card.value * 0.01;
        if (!best || score > best.score) best = { playedCardId: card.id, selectedTableCardIds: combo, score };
      }
    }
  }
  if (!best) {
    const sorted = [...hand].sort((a, b) => a.value - b.value || a.rank - b.rank);
    best = { playedCardId: sorted[0].id, selectedTableCardIds: [], score: 0 };
  }
  return { playedCardId: best.playedCardId, selectedTableCardIds: best.selectedTableCardIds };
}

function computeActionState(human) {
  const playedCard = (human.hand || []).find((c) => c.id === state.selectedHandCardId);
  if (!playedCard) return { label: 'Elige una carta', disabled: true, help: 'Selecciona una carta de tu mano para jugarla.' };
  const selectedIds = state.selectedTableCardIds || [];
  if (selectedIds.length === 0) {
    return { label: 'Descartar carta', disabled: false, help: 'Vas a tirar la carta a la mesa (la captura es opcional).' };
  }
  const selectedCards = selectedIds.map((id) => (state.table || []).find((c) => c.id === id)).filter(Boolean);
  const sum = playedCard.value + selectedCards.reduce((s, c) => s + c.value, 0);
  if (sum !== 15) return { label: 'La suma debe ser 15', disabled: true, help: `La suma actual es ${sum}. Ajusta la selección.` };
  const willSweep = selectedCards.length === (state.table || []).length;
  const handCounts = (state.players || []).map((p) => (Array.isArray(p.hand) ? p.hand.length : (p.handCount ?? 0)));
  const totalHandCards = handCounts.reduce((acc, n) => acc + n, 0);
  const isLastPlayOfRound = (state.deckCount ?? 0) === 0 && totalHandCards === 1;
  if (willSweep && !isLastPlayOfRound) return { label: 'Hacer Escoba!', disabled: false, help: 'Capturas todas las cartas y haces escoba.', isEscoba: true };
  if (willSweep && isLastPlayOfRound) return { label: 'Capturar 15!', disabled: false, help: 'Capturas todas las cartas (última jugada: no cuenta como escoba).' };
  return { label: 'Capturar 15!', disabled: false, help: 'Captura las cartas seleccionadas.' };
}

function updateSelectionUI() {
  const human = getPlayer(myHumanId());
  if (!state || !human) return;
  const selectedHandId = state.selectedHandCardId || null;
  const selectedTable = new Set(state.selectedTableCardIds || []);

  document.querySelectorAll('#playerHand .card[data-card-id]').forEach((el) => {
    const selected = el.dataset.cardId === selectedHandId;
    el.classList.toggle('selected', selected);
    if (el.getAttribute('role') === 'button') el.setAttribute('aria-pressed', selected ? 'true' : 'false');
  });

  const canSelectTable = state.phase === 'playing' && state.turnPlayerId === human.id && !!selectedHandId;
  document.querySelectorAll('#tableCards .card[data-card-id]').forEach((el) => {
    const selected = selectedTable.has(el.dataset.cardId);
    el.classList.toggle('selected', selected);
    el.classList.toggle('selectable', canSelectTable);
    el.classList.toggle('disabled', !canSelectTable);
    el.setAttribute('tabindex', canSelectTable ? '0' : '-1');
    el.setAttribute('aria-pressed', selected ? 'true' : 'false');
    if (canSelectTable) el.removeAttribute('aria-disabled'); else el.setAttribute('aria-disabled', 'true');
  });

  const playedCard = (human.hand || []).find((c) => c.id === selectedHandId) || null;
  let sumText = '-';
  let sumClass = 'sum-value';
  if (playedCard) {
    let tableSum = 0;
    for (const id of selectedTable) {
      const c = (state.table || []).find((tc) => tc.id === id);
      if (c) tableSum += c.value;
    }
    const total = playedCard.value + tableSum;
    if (selectedTable.size === 0) { sumText = String(playedCard.value); }
    else if (total === 15) { sumText = '15 = OK'; sumClass += ' is-ok'; }
    else { sumText = String(total); if (total > 15) sumClass += ' is-over'; }
  }
  const sumEl = document.getElementById('sumValue');
  if (sumEl) { sumEl.textContent = sumText; sumEl.className = sumClass; }

  const action = computeActionState(human);
  const playBtn = document.getElementById('playBtn');
  if (playBtn) {
    playBtn.textContent = action.label;
    playBtn.disabled = !!action.disabled;
    playBtn.className = `btn ${action.isEscoba ? 'btn-primary escoba-btn' : 'btn-primary'}`;
  }
  const helpEl = document.getElementById('actionHelp');
  if (helpEl) helpEl.textContent = action.help || '';
}

function onHandCardClick(cardId) {
  if (busy || !state || state.phase !== 'playing') return;
  const human = getPlayer(myHumanId());
  if (!human || state.turnPlayerId !== human.id) return;
  if (state.selectedHandCardId === cardId) {
    state.selectedHandCardId = null;
    state.selectedTableCardIds = [];
  } else {
    state.selectedHandCardId = cardId;
    state.selectedTableCardIds = [];
  }
  updateSelectionUI();
}

function onTableCardClick(cardId) {
  if (busy || !state || state.phase !== 'playing') return;
  const human = getPlayer(myHumanId());
  if (!human || state.turnPlayerId !== human.id) return;
  if (!state.selectedHandCardId) return;
  const exists = (state.table || []).some((c) => c.id === cardId);
  if (!exists) return;
  if ((state.selectedTableCardIds || []).includes(cardId)) {
    state.selectedTableCardIds = state.selectedTableCardIds.filter((id) => id !== cardId);
  } else {
    state.selectedTableCardIds = [...(state.selectedTableCardIds || []), cardId];
  }
  updateSelectionUI();
}

function onPlayClick() {
  if (busy || !state || state.phase !== 'playing') return;
  const human = getPlayer(myHumanId());
  if (!human || state.turnPlayerId !== human.id) return;
  const playedCardId = state.selectedHandCardId;
  if (!playedCardId) return;
  const selectedTableCardIds = [...(state.selectedTableCardIds || [])];

  if (mode === 'online') {
    const ok = socket?.playCard(playedCardId, selectedTableCardIds);
    if (!ok) { showBanner('No hay conexión con la sala.', { duration: 1600 }); return; }
    state.selectedHandCardId = null;
    state.selectedTableCardIds = [];
    renderLocal();
    return;
  }

  try {
    resolveTurn({
      hand: cloneCards(human.hand),
      table: cloneCards(state.table),
      playedCardId,
      selectedTableCardIds,
      isLastPlayOfRound: willBeLastPlayOfRound(),
    });
  } catch (err) {
    showBanner(err?.message || 'Jugada no válida.', { duration: 1800 });
    return;
  }
  applyMove(HUMAN_ID, playedCardId, selectedTableCardIds);
  renderAndMaybeAutoTurn();
}

// ---------- Home / overlays ----------

function renderHomeFan() {
  const el = document.getElementById('homeFan');
  if (!el) return;
  const cards = [
    { id: '7-oros', suit: 'oros', rank: 7, value: 7 },
    { id: '10-oros', suit: 'oros', rank: 10, value: 8 },
  ];
  const classes = ['home-fan-left', 'home-fan-right'];
  el.innerHTML = cards.map((card, i) => renderCard(card, {
    extraClass: `home-fan-card ${classes[i]}`,
    selectable: false,
    disabled: false,
  })).join('');
}

function updateHomeMeta() {
  const meta = document.getElementById('homeMetaLabel');
  if (meta) meta.textContent = String(selectedTargetScore);
}

function showHomeScreen() {
  const home = document.getElementById('home-screen');
  const game = document.getElementById('game-screen');
  home?.classList.add('is-active');
  home?.classList.remove('hidden');
  home?.removeAttribute('aria-hidden');
  game?.classList.remove('is-active');
  game?.classList.add('hidden');
  game?.setAttribute('aria-hidden', 'true');
}
function showGameScreen() {
  const home = document.getElementById('home-screen');
  const game = document.getElementById('game-screen');
  home?.classList.remove('is-active');
  home?.classList.add('hidden');
  home?.setAttribute('aria-hidden', 'true');
  game?.classList.add('is-active');
  game?.classList.remove('hidden');
  game?.removeAttribute('aria-hidden');
  const subtitle = document.getElementById('modeSubtitle');
  if (subtitle) subtitle.textContent = mode === 'online' ? 'Modo online (sala ' + (state?.roomCode || '----') + ')' : 'Modo local (vs CPU)';
}

function openSettings() {
  document.getElementById('settingsTargetScore').value = String(selectedTargetScore);
  const ov = document.getElementById('settingsOverlay');
  ov.hidden = false;
  ov.classList.add('show');
  ov.setAttribute('aria-hidden', 'false');
}
function closeSettings() {
  const ov = document.getElementById('settingsOverlay');
  ov.classList.remove('show');
  ov.hidden = true;
  ov.setAttribute('aria-hidden', 'true');
}
function saveSettings() {
  const val = Number(document.getElementById('settingsTargetScore').value);
  saveTargetScore(val);
  updateHomeMeta();
  if (state && state.phase === 'lobby') state.targetScore = selectedTargetScore;
  closeSettings();
  renderLocal();
}

function openPlayOptions() {
  const botCount = String(selectedBotCount);
  const input = document.querySelector('input[name="botCount"][value="' + botCount + '"]');
  if (input) input.checked = true;
  const targetSelect = document.getElementById('localTargetScore');
  if (targetSelect) targetSelect.value = String(selectedTargetScore);
  updatePlayOptionsMeta();
  const ov = document.getElementById('playOptionsOverlay');
  ov.hidden = false;
  ov.classList.add('show');
  ov.setAttribute('aria-hidden', 'false');
}
function closePlayOptions() {
  const ov = document.getElementById('playOptionsOverlay');
  ov.classList.remove('show');
  ov.hidden = true;
  ov.setAttribute('aria-hidden', 'true');
}
function updatePlayOptionsMeta() {
  const checked = document.querySelector('input[name="botCount"]:checked');
  const n = Number(checked?.value || selectedBotCount);
  const el = document.getElementById('playOptionsMeta');
  if (el) el.textContent = (n === 3) ? '4 jugadores (tú + 3 bots)' : '2 jugadores (tú + 1 bot)';
}

function onStartLocalGame() {
  const chosen = document.querySelector('input[name="botCount"]:checked');
  const botCount = Number(chosen?.value || selectedBotCount);
  const target = Number(document.getElementById('localTargetScore')?.value || 15);
  saveBotCount(botCount);
  saveTargetScore(target);
  closePlayOptions();
  busy = false;
  hideModal();
  closeSettings();
  showOnlineOverlay(false);

  if (socket) { try { socket.leave(); } catch {} try { socket.disconnect(true); } catch {} socket = null; }
  mode = 'local';
  myOnlineId = null;
  lastOnlineEventKey = null;
  onlineConnectionStatus = 'local';

  state = initialState(selectedTargetScore, selectedBotCount);
  roundScoresCache = [];
  showGameScreen();
  startNewRound();
}

// ---------- Online ----------

function showOnlineOverlay(show) {
  const ov = document.getElementById('onlineOverlay');
  if (!ov) return;
  ov.hidden = !show;
  ov.classList.toggle('show', !!show);
  ov.setAttribute('aria-hidden', show ? 'false' : 'true');
}

function setOnlineStatus(text, kind = '') {
  const el = document.getElementById('onlineStatus');
  if (!el) return;
  el.textContent = text;
  el.className = 'online-status ' + (kind ? ('is-' + kind) : '');
}

function escapeHtmlText(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderOnlineLobby(serverState) {
  const panel = document.getElementById('onlineRoomPanel');
  const list = document.getElementById('onlinePlayersList');
  const startBtn = document.getElementById('onlineStartBtn');
  const roomCode = serverState?.roomCode || loadOnlineSession().roomCode || '----';
  const phase = serverState?.phase || 'lobby';
  const players = serverState?.players || [];
  const canStart = mode === 'online' && myOnlineId && players[0]?.id === myOnlineId && phase === 'lobby' && players.length >= 2;

  const codeEl = document.getElementById('onlineRoomCode');
  const phaseEl = document.getElementById('onlineRoomPhase');
  if (codeEl) codeEl.textContent = roomCode;
  if (phaseEl) phaseEl.textContent =
    phase === 'lobby' ? 'Esperando jugadores' :
    phase === 'playing' ? 'En partida' :
    phase === 'round_summary' ? 'Resumen de ronda' :
    phase === 'game_over' ? 'Partida terminada' : String(phase);

  if (list) {
    if (players.length === 0) {
      list.innerHTML = '<li class="muted">Todavía no hay jugadores en la sala.</li>';
    } else {
      list.innerHTML = players.map((p, idx) => {
        const tags = [];
        if (idx === 0) tags.push('anfitrión');
        if (p.id === myOnlineId) tags.push('tú');
        if (p.connected === false) tags.push('desconectado');
        return '<li><span>' + escapeHtmlText(p.name) + '</span><span class="muted">' + (tags.join(' · ') || 'conectado') + '</span></li>';
      }).join('');
    }
  }
  if (panel) panel.hidden = false;
  if (startBtn) {
    startBtn.hidden = !(mode === 'online' && phase === 'lobby');
    startBtn.disabled = !canStart;
  }
}

function getOnlineName() {
  const input = document.getElementById('onlineName');
  const fromInput = String(input?.value || '').trim().slice(0, 18);
  const name = fromInput || loadOnlineName() || 'Jugador';
  if (input && !input.value) input.value = name;
  saveOnlineName(name);
  return name;
}

function ensureSocket() {
  if (socket) return socket;
  socket = new RoomSocket({
    onWelcome: (msg) => {
      mode = 'online';
      myOnlineId = msg.playerId;
      onlineConnectionStatus = 'open';
      saveOnlineSession({ roomCode: msg.roomCode, playerToken: msg.playerToken, name: getOnlineName() });
      setOnlineStatus('Conectado a la sala ' + msg.roomCode + '.', 'ok');
      if (state && state.mode === 'online') { state.connectionStatus = onlineConnectionStatus; renderLocal(); }
    },
    onState: (serverState) => {
      onlineConnectionStatus = 'open';
      state = adaptServerState(serverState);
      mode = 'online';
      renderOnlineLobby(serverState);
      renderLocal();
      handleOnlineStateUi(serverState);
    },
    onError: (err) => {
      const message = err?.message || 'Error de conexión.';
      setOnlineStatus(message, 'error');
      if (mode === 'online') showBanner(message, { duration: 1800 });
      if (/expirada|no encontrada|Sala no encontrada/i.test(message)) {
        clearOnlineSession(true);
      }
    },
    onStatus: (status) => {
      if (status.type === 'connecting') {
        onlineConnectionStatus = 'connecting';
        setOnlineStatus('Conectando a sala ' + status.roomCode + '...');
      } else if (status.type === 'open') {
        onlineConnectionStatus = 'connecting';
        setOnlineStatus('Conexión abierta. Uniéndose a la sala...');
      } else if (status.type === 'reconnecting') {
        onlineConnectionStatus = 'reconnecting';
        const secs = Math.max(1, Math.round((status.delayMs || 1000) / 1000));
        setOnlineStatus('Conexión perdida. Reintentando en ' + secs + 's...', 'error');
      } else if (status.type === 'closed') {
        if (status.manual) {
          onlineConnectionStatus = 'local';
        } else if (mode === 'online') {
          onlineConnectionStatus = 'reconnecting';
          setOnlineStatus('Conexión cerrada. Intentando reconectar...', 'error');
        }
      } else if (status.type === 'error') {
        onlineConnectionStatus = 'reconnecting';
        setOnlineStatus('Problema de conexión. Reintentando...', 'error');
      }
      if (state && mode === 'online') {
        state.connectionStatus = onlineConnectionStatus;
        renderLocal();
      }
    },
  });
  return socket;
}

function adaptServerState(serverState) {
  const players = (serverState.players || []).map((p) => ({
    id: p.id,
    name: p.name,
    isHuman: p.id === myOnlineId,
    hand: (p.id === myOnlineId && Array.isArray(serverState.myHand)) ? cloneCards(serverState.myHand) : [],
    handCount: p.handCount ?? 0,
    capturedCards: [],
    capturedCount: p.capturedCount ?? 0,
    escobasRound: p.escobasRound ?? 0,
    scoreTotal: p.scoreTotal ?? 0,
    isDealer: !!p.isDealer,
    isHand: !!p.isHand,
    connected: !!p.connected,
    seat: p.seat ?? 0,
  }));

  const sameRoom = state?.mode === 'online' && state?.roomCode === serverState.roomCode;
  let selectedHandCardId = sameRoom ? state.selectedHandCardId : null;
  let selectedTableCardIds = sameRoom ? (state.selectedTableCardIds || []) : [];
  const myHand = (serverState.myHand && Array.isArray(serverState.myHand)) ? serverState.myHand : (players.find((p)=>p.id===myOnlineId)?.hand || []);
  if (selectedHandCardId && !myHand.some((c) => c.id === selectedHandCardId)) {
    selectedHandCardId = null;
    selectedTableCardIds = [];
  }
  const tableIds = new Set((serverState.table || []).map((c) => c.id));
  selectedTableCardIds = selectedTableCardIds.filter((id) => tableIds.has(id));
  if (serverState.turnPlayerId !== myOnlineId) {
    selectedHandCardId = null;
    selectedTableCardIds = [];
  }

  return {
    phase: serverState.phase || 'lobby',
    mode: 'online',
    roomCode: serverState.roomCode || '',
    connectionStatus: onlineConnectionStatus,
    targetScore: serverState.targetScore ?? 15,
    botCount: 0,
    round: serverState.round ?? 0,
    deck: [],
    deckCount: serverState.deckCount ?? 0,
    table: cloneCards(serverState.table || []),
    turnPlayerId: serverState.turnPlayerId || null,
    lastCapturerId: serverState.lastCapturerId || null,
    players,
    selectedHandCardId,
    selectedTableCardIds,
    myPlayerId: myOnlineId,
    roundScores: serverState.roundSummary?.scores || serverState.roundScores || null,
    roundSummary: serverState.roundSummary || null,
    winnerIds: serverState.winnerIds || [],
    canStart: !!serverState.canStart,
    hostId: serverState.hostId || null,
    lastEvent: serverState.lastEvent || null,
  };
}

function maybeShowOnlineEvent(ev) {
  if (!ev) return;
  const key = [ev.type, ev.by, ev.playedCardId || '', (ev.capturedIds || []).join(','), ev.isEscoba ? '1' : '0'].join('|');
  if (key === lastOnlineEventKey) return;
  lastOnlineEventKey = key;
  if (ev.type === 'ESCOBA') {
    showBanner('¡ESCOBA! ' + (ev.playerName || ev.byName || 'Jugador') + ' se lleva las cartas.', { escoba: true, duration: 1800 });
  } else if (ev.type === 'CAPTURA' || ev.type === 'CAPTURE') {
    showBanner((ev.playerName || ev.byName || 'Jugador') + ' captura cartas.', { duration: 1000 });
  } else if (ev.type === 'DESCARTE' || ev.type === 'DISCARD') {
    showBanner((ev.playerName || ev.byName || 'Jugador') + ' descarta.', { duration: 700 });
  } else if (ev.type === 'ESCOBA_DE_MANO') {
    const n = ev.count === 2 ? '¡DOBLE ESCOBA de mano! ' : '¡Escoba de mano! ';
    showBanner(n + 'Se lleva ' + (ev.playerName || ev.byName || 'el repartidor') + '.', { escoba: true, duration: 2000 });
  }
}

function showOnlineRoundSummary(serverState, forceGameOver = false) {
  const isGameOver = forceGameOver || serverState.phase === 'game_over';
  const scores = serverState.roundSummary?.scores || serverState.roundScores || [];
  // Sync scoreTotal display with roundSummary players if present
  if (serverState.roundSummary?.players && state?.players) {
    for (const rp of serverState.roundSummary.players) {
      const p = state.players.find((x) => x.id === rp.id);
      if (p && typeof rp.scoreTotal === 'number') p.scoreTotal = rp.scoreTotal;
    }
  }
  let winners = (serverState.winnerIds || []).map((id) => (serverState.players || []).find((p) => p.id === id)).filter(Boolean);
  if (isGameOver && winners.length === 0) {
    const target = serverState.targetScore ?? state?.targetScore ?? 15;
    const players = state?.players || serverState.players || [];
    const max = Math.max(...players.map((p) => p.scoreTotal ?? 0), 0);
    winners = players.filter((p) => (p.scoreTotal ?? 0) >= target && (p.scoreTotal ?? 0) === max);
  }
  const bodyHtml = renderRoundSummary(state, scores);
  const isHost = serverState.hostId === myOnlineId || (serverState.players?.[0]?.id === myOnlineId);
  showModal({
    eyebrow: isGameOver ? 'Partida terminada' : 'Resumen de ronda',
    title: isGameOver ? (winners.length === 1 ? ('¡' + winners[0].name + ' gana la partida!') : 'Empate en la partida') : ('Fin de la ronda ' + (serverState.round || state?.round || 1)),
    bodyHtml,
    primary: { label: isGameOver ? 'Salir de la sala' : (isHost ? 'Siguiente ronda' : 'Esperando anfitrión...'), disabled: !isGameOver && !isHost },
    secondary: { label: isGameOver ? 'Volver al inicio' : 'Salir de la sala', disabled: false },
  });
  const primaryBtn = document.getElementById('modalPrimaryBtn');
  const secondaryBtn = document.getElementById('modalSecondaryBtn');
  if (primaryBtn) primaryBtn.onclick = () => { hideModal(); if (isGameOver) { leaveOnlineRoom(); } else if (isHost) { socket?.nextRound(); } };
  if (secondaryBtn) secondaryBtn.onclick = () => { hideModal(); leaveOnlineRoom(); };
}

function handleOnlineStateUi(serverState) {
  if (!serverState) return;
  const phase = serverState.phase;
  if (phase === 'lobby') {
    showOnlineOverlay(true);
    const host = (serverState.players || [])[0];
    if (host?.id === myOnlineId) setOnlineStatus('Sala lista. Sos el anfitrión y podés iniciar la partida.', 'ok');
    else setOnlineStatus('Esperando a que el anfitrión inicie la partida...');
  } else {
    showOnlineOverlay(false);
  }

  if (serverState.lastEvent) maybeShowOnlineEvent(serverState.lastEvent);

  if (phase === 'playing' || phase === 'round_summary' || phase === 'game_over') {
    showGameScreen();
  }

  const hasRoundSummary = !!(serverState.roundSummary?.scores?.length || serverState.roundScores?.length);
  if ((phase === 'round_summary' || phase === 'game_over') && hasRoundSummary) {
    showOnlineRoundSummary(serverState, phase === 'game_over');
  } else if (phase === 'playing') {
    hideModal();
  }
}

async function createOnlineRoom() {
  try {
    const name = getOnlineName();
    const s = ensureSocket();
    setOnlineStatus('Creando sala...');
    const roomCode = await s.createRoom();
    saveOnlineSession({ roomCode, name, playerToken: '' });
    mode = 'online';
    onlineConnectionStatus = 'connecting';
    showOnlineOverlay(true);
    s.connect({ roomCode, name, playerToken: '' });
  } catch (err) {
    mode = 'local';
    onlineConnectionStatus = 'local';
    setOnlineStatus(err?.message || 'No se pudo crear la sala.', 'error');
  }
}

function joinOnlineRoom() {
  try {
    const name = getOnlineName();
    const codeInput = document.getElementById('joinRoomCode');
    const roomCode = String(codeInput?.value || '').trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(roomCode)) {
      setOnlineStatus('Ingresá un código de sala válido (4 letras).', 'error');
      return;
    }
    const s = ensureSocket();
    const prev = loadOnlineSession();
    const token = (prev.roomCode === roomCode) ? prev.playerToken : '';
    saveOnlineSession({ roomCode, name, playerToken: token });
    mode = 'online';
    onlineConnectionStatus = 'connecting';
    showOnlineOverlay(true);
    setOnlineStatus('Uniéndose a la sala ' + roomCode + '...');
    s.connect({ roomCode, name, playerToken: token });
  } catch (err) {
    mode = 'local';
    onlineConnectionStatus = 'local';
    setOnlineStatus(err?.message || 'No se pudo unir a la sala.', 'error');
  }
}

function startOnlineGame() {
  if (!socket || mode !== 'online') return;
  const target = Number(document.getElementById('onlineTargetScore')?.value || 15);
  if (!socket.startGame(target)) showBanner('No hay conexión con la sala.', { duration: 1600 });
}

function leaveOnlineRoom() {
  if (socket) { try { socket.leave(); } catch {} try { socket.disconnect(true); } catch {} }
  mode = 'local';
  myOnlineId = null;
  lastOnlineEventKey = null;
  onlineConnectionStatus = 'local';
  clearOnlineSession(true);
  showOnlineOverlay(false);
  setOnlineStatus('Sin conexión.');
  renderOnlineLobby(null);
  state = initialState(selectedTargetScore, selectedBotCount);
  renderLocal();
  showHomeScreen();
}

function tryReconnectOnlineFromSession() {
  const session = loadOnlineSession();
  if (session.roomCode && session.playerToken && session.name) {
    const nameInput = document.getElementById('onlineName');
    if (nameInput) nameInput.value = session.name;
    const codeInput = document.getElementById('joinRoomCode');
    if (codeInput) codeInput.value = session.roomCode;
    setOnlineStatus('Reconectando a ' + session.roomCode + '...');
    showOnlineOverlay(true);
    mode = 'online';
    onlineConnectionStatus = 'reconnecting';
    ensureSocket().connect({ roomCode: session.roomCode, name: session.name, playerToken: session.playerToken });
    return true;
  }
  return false;
}

function openMultiplayerLobby() {
  const session = loadOnlineSession();
  const nameInput = document.getElementById('onlineName');
  if (nameInput && !nameInput.value) nameInput.value = session.name || loadOnlineName() || '';
  const codeInput = document.getElementById('joinRoomCode');
  if (codeInput && !codeInput.value && session.roomCode) codeInput.value = session.roomCode;
  const targetSelect = document.getElementById('onlineTargetScore');
  if (targetSelect) targetSelect.value = String(selectedTargetScore);
  renderOnlineLobby(null);
  setOnlineStatus('Creá una sala o unite con un código.');
  showOnlineOverlay(true);
  document.getElementById('onlineName')?.focus();
}

function showHelp() {
  showModal({
    eyebrow: 'Ayuda',
    title: 'Cómo jugar a la Escoba de 15',
    bodyHtml: '<p>Seleccioná una carta de tu mano y luego una o más cartas de la mesa que sumen <strong>15</strong> con ella. Si no querés (o no podés) capturar, podés tirar una carta a la mesa.</p>' +
      '<p style="margin-top:8px">La captura es opcional, pero si la suma da 15 debe ser correcta. Si te llevás todas las cartas de la mesa, hacés <strong>escoba</strong> (salvo la última jugada de la ronda).</p>',
    primary: { label: 'Entendido', disabled: false },
    secondary: null,
  });
  const primaryBtn = document.getElementById('modalPrimaryBtn');
  if (primaryBtn) primaryBtn.onclick = () => hideModal();
}

function setupEvents() {
  document.getElementById('playerHand').addEventListener('click', (e) => {
    const cardEl = e.target.closest('[data-card-id]');
    if (!cardEl || cardEl.classList.contains('disabled')) return;
    onHandCardClick(cardEl.dataset.cardId);
  });
  document.getElementById('playerHand').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const cardEl = e.target.closest('[data-card-id]');
    if (!cardEl || cardEl.classList.contains('disabled')) return;
    e.preventDefault();
    onHandCardClick(cardEl.dataset.cardId);
  });

  document.getElementById('tableCards').addEventListener('click', (e) => {
    const cardEl = e.target.closest('[data-card-id]');
    if (!cardEl) return;
    onTableCardClick(cardEl.dataset.cardId);
  });
  document.getElementById('tableCards').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const cardEl = e.target.closest('[data-card-id]');
    if (!cardEl) return;
    e.preventDefault();
    onTableCardClick(cardEl.dataset.cardId);
  });

  document.getElementById('playBtn').addEventListener('click', onPlayClick);
  document.getElementById('restartBtn').addEventListener('click', onRestart);
  document.getElementById('exitBtn').addEventListener('click', onExit);
  document.getElementById('nextRoundBtn').addEventListener('click', onNextRound);

  // Modal buttons: handlers are assigned dynamically when showing modal.

  document.getElementById('btnPlay').addEventListener('click', openPlayOptions);
  document.getElementById('btnMultiplayer').addEventListener('click', openMultiplayerLobby);
  document.getElementById('btnSettings').addEventListener('click', openSettings);
  document.getElementById('btnHelp').addEventListener('click', showHelp);

  document.getElementById('settingsSaveBtn').addEventListener('click', saveSettings);
  document.getElementById('settingsCancelBtn').addEventListener('click', closeSettings);
  document.getElementById('settingsOverlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeSettings();
  });

  document.getElementById('playOptionsStartBtn').addEventListener('click', onStartLocalGame);
  document.getElementById('playOptionsCancelBtn').addEventListener('click', closePlayOptions);
  document.getElementById('playOptionsOverlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closePlayOptions();
  });
  document.querySelectorAll('input[name="botCount"]').forEach((r) => r.addEventListener('change', updatePlayOptionsMeta));

  document.getElementById('createRoomBtn').addEventListener('click', createOnlineRoom);
  document.getElementById('joinRoomBtn').addEventListener('click', joinOnlineRoom);
  document.getElementById('onlineStartBtn').addEventListener('click', startOnlineGame);
  document.getElementById('onlineLeaveBtn').addEventListener('click', () => {
    if (socket && mode === 'online') leaveOnlineRoom(); else showOnlineOverlay(false);
  });
  document.getElementById('onlineOverlay').addEventListener('click', (e) => {
    if (e.target !== e.currentTarget) return;
    if (!socket || !myOnlineId) showOnlineOverlay(false);
  });
  document.getElementById('joinRoomCode').addEventListener('input', (e) => {
    e.target.value = String(e.target.value || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  });
  document.getElementById('joinRoomCode').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); joinOnlineRoom(); }
  });
  document.getElementById('onlineName').addEventListener('input', (e) => {
    saveOnlineName(String(e.target.value || '').trim().slice(0, 18));
  });

  // Keyboard shortcut: Escape closes overlays
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSettings();
      closePlayOptions();
      if (!socket || !myOnlineId) showOnlineOverlay(false);
    }
  });
}

function boot() {
  state = initialState(selectedTargetScore, selectedBotCount);
  setupEvents();
  renderHomeFan();
  updateHomeMeta();
  syncCounts();
  renderLocal();
  showHomeScreen();
  tryReconnectOnlineFromSession();
}

boot();
