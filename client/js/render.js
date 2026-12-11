const SUIT_SYMBOLS = {
  oros: '●',
  copas: '●',
  espadas: '●',
  bastos: '●',
};

const SUIT_LABELS = {
  oros: 'Oros',
  copas: 'Copas',
  espadas: 'Espadas',
  bastos: 'Bastos',
};

const FIGURE_LABELS = {
  10: 'Sota',
  11: 'Caballo',
  12: 'Rey',
};

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function suitIcon(suit) {
  const icons = {
    oros: `<svg viewBox="0 0 24 24" class="suit-svg" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="currentColor" opacity="0.9"/><circle cx="12" cy="12" r="4" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.2"/><circle cx="12" cy="12" r="1.5" fill="rgba(255,255,255,0.55)"/></svg>`,
    copas: `<svg viewBox="0 0 24 24" class="suit-svg" aria-hidden="true"><path d="M7 4h10l-1.2 7.2A3.8 3.8 0 0 1 12 14.2a3.8 3.8 0 0 1-3.8-3L7 4Z" fill="currentColor" opacity="0.9"/><path d="M12 14.2V18M9 18h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M8.2 6h7.6" stroke="rgba(255,255,255,0.45)" stroke-width="1"/></svg>`,
    espadas: `<svg viewBox="0 0 24 24" class="suit-svg" aria-hidden="true"><path d="M12 2l3.2 5.5L12 18 8.8 7.5 12 2Z" fill="currentColor" opacity="0.9"/><path d="M8 14.5h8M12 18v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    bastos: `<svg viewBox="0 0 24 24" class="suit-svg" aria-hidden="true"><path d="M8 3.5c1.2-1 2.8-1 4 0s2.8 1 4 0v2.2c-1.2 1-2.8 1-4 0s-2.8-1-4 0V3.5Z" fill="currentColor" opacity="0.85"/><rect x="10.2" y="7" width="3.6" height="13" rx="1.8" fill="currentColor" opacity="0.9"/><path d="M9 9.5h6M9 13h6M9 16.5h6" stroke="rgba(255,255,255,0.35)" stroke-width="0.9"/></svg>`,
  };
  return icons[suit] || icons.oros;
}

function pipMarkup(card) {
  if (card.rank >= 10) {
    return `
      <div class="card-figure">
        ${suitIcon(card.suit)}
        <span class="figure-label">${escapeHtml(FIGURE_LABELS[card.rank] || String(card.rank))}</span>
      </div>`;
  }
  const count = card.rank;
  const pips = [];
  for (let i = 0; i < count; i += 1) {
    pips.push(`<span class="pip" aria-hidden="true">${suitIcon(card.suit)}</span>`);
  }
  return `<div class="card-pips count-${count}">${pips.join('')}</div>`;
}

function cardAriaLabel(card) {
  const figure = FIGURE_LABELS[card.rank];
  const rankName = figure ? `${figure} (${card.rank})` : String(card.rank);
  return `${rankName} de ${SUIT_LABELS[card.suit] || card.suit}`;
}

export function renderCard(card, options = {}) {
  const {
    selected = false,
    selectable = false,
    disabled = false,
    faceDown = false,
    small = false,
    extraClass = '',
    dataset = {},
  } = options;

  if (faceDown) {
    const cls = ['card-back', small ? 'small' : '', extraClass].filter(Boolean).join(' ');
    return `<div class="${cls}" aria-label="Carta boca abajo" role="img"></div>`;
  }

  const classes = [
    'card',
    `suit-${card.suit}`,
    `rank-${card.rank}`,
    selected ? 'selected' : '',
    selectable ? 'selectable' : '',
    disabled ? 'disabled' : '',
    extraClass,
  ].filter(Boolean).join(' ');

  const dataAttrs = [
    `data-card-id="${escapeHtml(card.id)}"`,
    `data-suit="${escapeHtml(card.suit)}"`,
    `data-rank="${escapeHtml(String(card.rank))}"`,
    ...Object.entries(dataset).map(([k, v]) => `data-${escapeHtml(k)}="${escapeHtml(String(v))}"`),
  ].join(' ');

  const label = cardAriaLabel(card);
  const tab = selectable && !disabled ? '0' : '-1';
  const role = selectable ? 'button' : 'img';
  const ariaPressed = selectable ? ` aria-pressed="${selected ? 'true' : 'false'}"` : '';
  const ariaDisabled = disabled ? ' aria-disabled="true"' : '';

  return `
    <div class="${classes}" ${dataAttrs} role="${role}" tabindex="${tab}" aria-label="${escapeHtml(label)}"${ariaPressed}${ariaDisabled}>
      <div class="card-face">
        <div class="card-corner card-corner-top">
          <span class="card-rank">${card.rank}</span>
          <span class="card-suit-small" aria-hidden="true">${suitIcon(card.suit)}</span>
        </div>
        ${pipMarkup(card)}
        <div class="card-corner card-corner-bottom" aria-hidden="true">
          <span class="card-rank">${card.rank}</span>
          <span class="card-suit-small">${suitIcon(card.suit)}</span>
        </div>
      </div>
    </div>`;
}

function renderOpponent(opponent, isActive) {
  const roleBadge = opponent.isHand
    ? '<span class="role-badge">Mano</span>'
    : (opponent.isDealer ? '<span class="role-badge dealer">Pie / Reparte</span>' : '');
  const backs = [];
  const count = Math.max(0, opponent.handCount || 0);
  for (let i = 0; i < count; i += 1) backs.push('<span class="mini-back" aria-hidden="true"></span>');
  const avatarText = (opponent.name || 'CPU').slice(0, 3).toUpperCase();
  const conn = (opponent.connected === false)
    ? '<span class="conn-dot is-offline" title="Desconectado" aria-label="Desconectado"></span>'
    : (opponent.connected === true ? '<span class="conn-dot is-online" title="Conectado" aria-label="Conectado"></span>' : '');

  return `
    <article class="opponent-card ${isActive ? 'is-active' : ''}" aria-label="Rival ${escapeHtml(opponent.name)}">
      <div class="opponent-top">
        <div class="avatar" aria-hidden="true">${escapeHtml(avatarText)}</div>
        <div>
          <p class="opponent-name">${conn}${escapeHtml(opponent.name)} ${roleBadge}</p>
          <div class="opponent-stats">
            <span>Pozo: <strong>${opponent.capturedCount ?? 0}</strong></span>
            <span>Escobas: <strong>${opponent.escobasRound ?? 0}</strong></span>
            <span>Puntos: <strong>${opponent.scoreTotal ?? 0}</strong></span>
          </div>
        </div>
      </div>
      <div class="opponent-hand-backs" aria-label="${count} cartas en mano">
        ${backs.join('') || '<span class="empty-table" style="padding:0;font-size:0.75rem">Sin cartas</span>'}
      </div>
    </article>`;
}

function computeSumDisplay(state, playedCard) {
  if (!playedCard) return { text: '-', className: '' };
  const selected = state.selectedTableCardIds || [];
  let tableSum = 0;
  for (const id of selected) {
    const c = (state.table || []).find((tc) => tc.id === id);
    if (c) tableSum += c.value;
  }
  const total = playedCard.value + tableSum;
  if (selected.length === 0) return { text: String(playedCard.value), className: '' };
  if (total === 15) return { text: '15 = OK', className: 'is-ok' };
  return { text: String(total), className: total > 15 ? 'is-over' : '' };
}

function getActionState(state, human) {
  if (state.phase !== 'playing') return { label: 'Partida en pausa', disabled: true, help: '' };
  if (state.turnPlayerId !== human.id) return { label: 'Espera tu turno', disabled: true, help: 'El rival esta jugando...' };
  const playedCard = (human.hand || []).find((c) => c.id === state.selectedHandCardId);
  if (!playedCard) return { label: 'Elige una carta', disabled: true, help: 'Selecciona una carta de tu mano para jugarla.' };
  const selectedIds = state.selectedTableCardIds || [];
  if (selectedIds.length === 0) {
    return { label: 'Descartar carta', disabled: false, help: 'Vas a tirar la carta a la mesa (la captura es opcional).' };
  }
  const selectedCards = selectedIds.map((id) => (state.table || []).find((c) => c.id === id)).filter(Boolean);
  const sum = playedCard.value + selectedCards.reduce((s, c) => s + c.value, 0);
  if (sum !== 15) return { label: 'La suma debe ser 15', disabled: true, help: `La suma actual es ${sum}. Ajusta la seleccion.` };
  const willSweep = selectedCards.length === (state.table || []).length;
  const handCounts = (state.players || []).map((p) => (Array.isArray(p.hand) ? p.hand.length : (p.handCount ?? 0)));
  const totalHandCards = handCounts.reduce((acc, n) => acc + n, 0);
  const isLastPlayOfRound = (state.deckCount ?? 0) === 0 && totalHandCards === 1;
  if (willSweep && !isLastPlayOfRound) return { label: 'Hacer Escoba!', disabled: false, help: 'Capturas todas las cartas y haces escoba.', isEscoba: true };
  if (willSweep && isLastPlayOfRound) return { label: 'Capturar 15!', disabled: false, help: 'Capturas todas las cartas (ultima jugada: no cuenta como escoba).' };
  return { label: 'Capturar 15!', disabled: false, help: 'Captura las cartas seleccionadas.' };
}

function renderConnectionStatus(state) {
  const el = document.getElementById('connectionStatus');
  if (!el) return;
  const dot = el.querySelector('.conn-dot');
  const text = el.querySelector('.conn-text');
  let label = 'Local';
  let cls = 'is-local';
  if (state && state.mode === 'online') {
    const cs = state.connectionStatus || 'connecting';
    if (cs === 'open') { label = 'En linea'; cls = 'is-online'; }
    else if (cs === 'reconnecting' || cs === 'connecting') { label = cs === 'reconnecting' ? 'Reconectando...' : 'Conectando...'; cls = 'is-reconnecting'; }
    else { label = 'Desconectado'; cls = 'is-offline'; }
  }
  el.className = 'conn-status ' + cls;
  if (text) text.textContent = label;
  if (dot) dot.className = 'conn-dot ' + cls;
}

export function render(state) {
  const human = (state.players || []).find((p) => p.isHuman) || state.players?.[0];
  const opponents = (state.players || []).filter((p) => !p.isHuman);

  document.getElementById('roundNumber').textContent = String(state.round ?? 1);
  document.getElementById('targetScore').textContent = String(state.targetScore ?? 15);
  document.getElementById('deckCount').textContent = String(state.deckCount ?? 0);
  const scoreLine = (state.players || []).map((p) => `${p.name} ${p.scoreTotal ?? 0}`).join(' - ');
  document.getElementById('scoreLine').textContent = scoreLine || '-';
  if (state.roomCode) document.getElementById('roomCode').textContent = String(state.roomCode);
  renderConnectionStatus(state);

  const oppArea = document.getElementById('opponentsArea');
  oppArea.innerHTML = opponents.map((o) => renderOpponent(o, state.turnPlayerId === o.id)).join('');

  const tableEl = document.getElementById('tableCards');
  const tableCards = state.table || [];
  if (tableCards.length === 0) {
    tableEl.innerHTML = '<p class="empty-table">Mesa vacia</p>';
  } else {
    tableEl.innerHTML = tableCards.map((c) => renderCard(c, {
      selected: (state.selectedTableCardIds || []).includes(c.id),
      selectable: state.phase === 'playing' && state.turnPlayerId === human?.id && !!state.selectedHandCardId,
      disabled: state.phase !== 'playing' || state.turnPlayerId !== human?.id || !state.selectedHandCardId,
      extraClass: c._justPlayed ? 'just-played' : '',
    })).join('');
  }

  const turnEl = document.getElementById('turnIndicator');
  const turnPlayer = (state.players || []).find((p) => p.id === state.turnPlayerId);
  if (state.phase === 'round_summary') {
    turnEl.textContent = 'Ronda terminada';
    turnEl.className = 'turn-indicator';
  } else if (state.phase === 'game_over') {
    turnEl.textContent = 'Partida terminada';
    turnEl.className = 'turn-indicator';
  } else if (turnPlayer) {
    turnEl.textContent = turnPlayer.isHuman ? 'Tu turno' : `Turno de ${turnPlayer.name}`;
    turnEl.className = `turn-indicator ${turnPlayer.isHuman ? 'is-player' : ''}`;
  } else {
    turnEl.textContent = '-';
    turnEl.className = 'turn-indicator';
  }

  const playedCard = (human?.hand || []).find((c) => c.id === state.selectedHandCardId) || null;
  const sum = computeSumDisplay(state, playedCard);
  const sumEl = document.getElementById('sumValue');
  sumEl.textContent = sum.text;
  sumEl.className = `sum-value ${sum.className}`.trim();

  document.getElementById('playerCapturedCount').textContent = String(human?.capturedCount ?? 0);
  document.getElementById('playerEscobas').textContent = String(human?.escobasRound ?? 0);
  const roleBadge = document.getElementById('playerRoleBadge');
  roleBadge.textContent = human?.isHand ? 'Mano' : 'Pie / Reparte';
  roleBadge.className = `role-badge ${human?.isHand ? '' : 'dealer'}`;

  const handEl = document.getElementById('playerHand');
  const hand = human?.hand || [];
  if (hand.length === 0) {
    handEl.innerHTML = '<p class="empty-table">Sin cartas en mano</p>';
  } else {
    handEl.innerHTML = hand.map((c) => renderCard(c, {
      selected: state.selectedHandCardId === c.id,
      selectable: state.phase === 'playing' && state.turnPlayerId === human?.id,
      disabled: state.phase !== 'playing' || state.turnPlayerId !== human?.id,
    })).join('');
  }

  const action = getActionState(state, human || { id: '__none__', hand: [] });
  const playBtn = document.getElementById('playBtn');
  playBtn.textContent = action.label;
  playBtn.disabled = !!action.disabled;
  playBtn.className = `btn ${action.isEscoba ? 'btn-primary escoba-btn' : 'btn-primary'}`;
  document.getElementById('actionHelp').textContent = action.help || '';

  const nextRoundBtn = document.getElementById('nextRoundBtn');
  nextRoundBtn.hidden = state.phase !== 'round_summary';

  const restartBtn = document.getElementById('restartBtn');
  if (restartBtn) restartBtn.hidden = state.mode === 'online';
}

let bannerTimer = null;
export function showBanner(text, { escoba = false, duration = 1700 } = {}) {
  const el = document.getElementById('banner');
  if (!el) return;
  el.textContent = text;
  el.className = `banner show ${escoba ? 'escoba' : ''}`.trim();
  el.style.animation = 'none';
  void el.offsetHeight;
  el.style.animation = '';
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.className = 'banner'; }, duration);
}

export function showModal({ eyebrow = '', title = '', bodyHtml = '', primary = null, secondary = null } = {}) {
  const overlay = document.getElementById('modalOverlay');
  document.getElementById('modalEyebrow').textContent = eyebrow;
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHtml;
  const primaryBtn = document.getElementById('modalPrimaryBtn');
  const secondaryBtn = document.getElementById('modalSecondaryBtn');
  if (primaryBtn) {
    primaryBtn.textContent = primary?.label || 'Continuar';
    primaryBtn.disabled = !!primary?.disabled;
    primaryBtn.hidden = !primary;
  }
  if (secondaryBtn) {
    secondaryBtn.textContent = secondary?.label || 'Salir';
    secondaryBtn.disabled = !!secondary?.disabled;
    secondaryBtn.hidden = !secondary;
  }
  overlay.hidden = false;
  overlay.classList.add('show');
  overlay.setAttribute('aria-hidden', 'false');
}

export function hideModal() {
  const overlay = document.getElementById('modalOverlay');
  overlay.classList.remove('show');
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
}

export function showLobby() {
  // no-op for local; kept for API compatibility
}

function normalizeRoundScoreRow(s) {
  return {
    playerId: s.playerId || s.id,
    escobas: s.escobas ?? 0,
    cartasPoint: s.cartas ?? s.cardsPoint ?? 0,
    orosPoint: s.oros ?? s.orosPoint ?? 0,
    sieteDeOroPoint: s.sieteDeOro ?? s.sevenOrosPoint ?? 0,
    setentaPoint: s.setenta ?? s.setentaPoint ?? 0,
    cardCount: s.cardCount ?? s.capturedCount ?? 0,
    orosCount: s.orosCount ?? 0,
    roundTotal: s.total ?? s.roundTotal ?? 0,
  };
}

export function renderRoundSummary(state, roundScores) {
  const players = state.players || [];
  const rows = (roundScores || []).map((raw) => {
    const s = normalizeRoundScoreRow(raw);
    const p = players.find((pl) => pl.id === s.playerId);
    return { name: p?.name || s.playerId, ...s, totalAccum: p?.scoreTotal ?? 0 };
  });
  const header = `
    <table class="score-table" aria-label="Resumen de la ronda">
      <thead><tr><th>Jugador</th><th>Escobas</th><th>Cartas</th><th>Oros</th><th>7 Oros</th><th>Setenta</th><th>Ronda</th><th>Total</th></tr></thead>
      <tbody>`;
  const body = rows.map((s) => `
      <tr>
        <td>${escapeHtml(s.name)}</td>
        <td>${s.escobas ?? 0}</td>
        <td>${s.cartasPoint ? '1' : '0'} <span class="muted">(${s.cardCount ?? 0})</span></td>
        <td>${s.orosPoint ? '1' : '0'} <span class="muted">(${s.orosCount ?? 0})</span></td>
        <td>${s.sieteDeOroPoint ? '1' : '0'}</td>
        <td>${s.setentaPoint ? '1' : '0'}</td>
        <td><strong>${s.roundTotal ?? 0}</strong></td>
        <td><strong>${s.totalAccum ?? 0}</strong></td>
      </tr>`).join('');
  let footer = '</tbody></table>';
  footer += `<p style="margin-top:10px;color:#5a5040;font-size:0.84rem;">Las cartas sobrantes de la mesa se asignan al ultimo jugador que capturo (si hubo capturas).</p>`;
  return header + body + footer;
}

export function getWinners(players, targetScore = 15) {
  const over = players.filter((p) => (p.scoreTotal ?? 0) >= targetScore);
  if (over.length === 0) return [];
  const max = Math.max(...over.map((p) => p.scoreTotal ?? 0));
  return over.filter((p) => (p.scoreTotal ?? 0) === max);
}
