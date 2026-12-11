export const SUITS = ['oros', 'copas', 'espadas', 'bastos'];
export const RANKS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];

export function getCardValue(rank) {
  if (rank === 10) return 8;
  if (rank === 11) return 9;
  if (rank === 12) return 10;
  return rank;
}

export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${rank}-${suit}`,
        suit,
        rank,
        value: getCardValue(rank),
      });
    }
  }
  return deck;
}

export function shuffleDeck(deck, rng = Math.random) {
  const copy = deck.map((card) => ({ ...card }));
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function calculateSum(cards) {
  return cards.reduce((sum, card) => sum + card.value, 0);
}

function cloneCard(card) {
  return { ...card };
}

function cloneCards(cards) {
  return cards.map(cloneCard);
}

function cardIds(cards) {
  return cards.map((card) => card.id);
}

function ensureUniqueIds(ids, label) {
  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) {
      throw new Error(`${label} contiene cartas duplicadas: ${id}`);
    }
    seen.add(id);
  }
}

function getCardsByIds(source, ids, sourceLabel) {
  const byId = new Map(source.map((card) => [card.id, card]));
  return ids.map((id) => {
    const card = byId.get(id);
    if (!card) {
      throw new Error(`Carta no encontrada en ${sourceLabel}: ${id}`);
    }
    return cloneCard(card);
  });
}

export function findValidCaptures(playedCard, tableCards) {
  const results = [];
  const table = cloneCards(tableCards);
  const target = 15 - playedCard.value;

  function walk(start, chosen, sum) {
    if (sum === target && chosen.length > 0) {
      results.push(chosen.map(cloneCard));
      return;
    }
    if (sum >= target) return;
    for (let i = start; i < table.length; i += 1) {
      const card = table[i];
      chosen.push(card);
      walk(i + 1, chosen, sum + card.value);
      chosen.pop();
    }
  }

  walk(0, [], 0);
  return results;
}

export function isValidCapture(playedCard, selectedTableCards) {
  if (!Array.isArray(selectedTableCards) || selectedTableCards.length === 0) {
    return false;
  }
  return playedCard.value + calculateSum(selectedTableCards) === 15;
}

function canPartitionIntoTwoFifteens(cards) {
  if (cards.length !== 4) return { ok: false, groups: [] };
  const total = calculateSum(cards);
  if (total !== 30) return { ok: false, groups: [] };

  const indices = [0, 1, 2, 3];
  const subsets = [];
  for (let mask = 1; mask < (1 << 4) - 1; mask += 1) {
    const chosen = [];
    let sum = 0;
    for (let i = 0; i < 4; i += 1) {
      if (mask & (1 << i)) {
        chosen.push(indices[i]);
        sum += cards[i].value;
      }
    }
    if (sum === 15) subsets.push(chosen);
  }

  for (const chosen of subsets) {
    const chosenSet = new Set(chosen);
    const rest = indices.filter((i) => !chosenSet.has(i));
    if (rest.length === 0) continue;
    const restSum = rest.reduce((s, i) => s + cards[i].value, 0);
    if (restSum === 15) {
      return {
        ok: true,
        groups: [chosen.map((i) => cloneCard(cards[i])), rest.map((i) => cloneCard(cards[i]))],
      };
    }
  }

  return { ok: false, groups: [] };
}

export function evaluateInitialTable(tableCards) {
  if (!Array.isArray(tableCards) || tableCards.length !== 4) {
    throw new Error('evaluateInitialTable requiere exactamente 4 cartas de mesa');
  }
  ensureUniqueIds(cardIds(tableCards), 'La mesa inicial');

  const table = cloneCards(tableCards);
  const total = calculateSum(table);

  const partition = canPartitionIntoTwoFifteens(table);
  if (partition.ok) {
    return {
      escobas: 2,
      capturedCards: cloneCards(table),
      remainingTable: [],
      groups: partition.groups,
    };
  }

  if (total === 15) {
    return {
      escobas: 1,
      capturedCards: cloneCards(table),
      remainingTable: [],
      groups: [cloneCards(table)],
    };
  }

  return {
    escobas: 0,
    capturedCards: [],
    remainingTable: cloneCards(table),
    groups: [],
  };
}

export function resolveTurn({
  hand,
  table,
  playedCardId,
  selectedTableCardIds,
  isLastPlayOfRound = false,
}) {
  if (!Array.isArray(hand)) throw new Error('hand debe ser un arreglo');
  if (!Array.isArray(table)) throw new Error('table debe ser un arreglo');
  if (typeof playedCardId !== 'string') throw new Error('playedCardId debe ser un string');
  if (!Array.isArray(selectedTableCardIds)) {
    throw new Error('selectedTableCardIds debe ser un arreglo');
  }

  ensureUniqueIds(cardIds(hand), 'La mano');
  ensureUniqueIds(cardIds(table), 'La mesa');
  ensureUniqueIds(selectedTableCardIds, 'La selección');

  const playedCard = hand.find((card) => card.id === playedCardId);
  if (!playedCard) {
    throw new Error(`La carta jugada no está en la mano: ${playedCardId}`);
  }

  const selectedCards = getCardsByIds(table, selectedTableCardIds, 'la mesa');
  const selectedIdSet = new Set(selectedTableCardIds);

  const nextHand = hand.filter((card) => card.id !== playedCardId).map(cloneCard);

  if (selectedCards.length === 0) {
    return {
      hand: nextHand,
      table: [...cloneCards(table), cloneCard(playedCard)],
      captured: [],
      isEscoba: false,
      playedCard: cloneCard(playedCard),
    };
  }

  const sum = playedCard.value + calculateSum(selectedCards);
  if (sum !== 15) {
    throw new Error(
      `Captura inválida: ${playedCard.id} (${playedCard.value}) + seleccion (${calculateSum(selectedCards)}) = ${sum}, se esperaba 15`,
    );
  }

  const nextTable = table.filter((card) => !selectedIdSet.has(card.id)).map(cloneCard);
  const captured = [cloneCard(playedCard), ...cloneCards(selectedCards)];
  const isEscoba = nextTable.length === 0 && !isLastPlayOfRound;

  return {
    hand: nextHand,
    table: nextTable,
    captured,
    isEscoba,
    playedCard: cloneCard(playedCard),
  };
}

export function awardRemainingTableCards({ table, lastCapturerId, players }) {
  if (!Array.isArray(table)) throw new Error('table debe ser un arreglo');
  if (!Array.isArray(players)) throw new Error('players debe ser un arreglo');

  const remaining = cloneCards(table);
  if (remaining.length === 0) {
    return {
      table: [],
      players: players.map((p) => ({ ...p, capturedCards: cloneCards(p.capturedCards || []) })),
      awardedTo: null,
      awardedCards: [],
    };
  }

  if (typeof lastCapturerId !== 'string' || lastCapturerId.length === 0) {
    throw new Error('lastCapturerId es requerido cuando quedan cartas en la mesa');
  }

  const winnerExists = players.some((p) => p.id === lastCapturerId);
  if (!winnerExists) {
    throw new Error(`lastCapturerId no corresponde a un jugador: ${lastCapturerId}`);
  }

  const nextPlayers = players.map((p) => {
    const base = {
      ...p,
      capturedCards: cloneCards(p.capturedCards || []),
    };
    if (p.id === lastCapturerId) {
      base.capturedCards = [...base.capturedCards, ...cloneCards(remaining)];
    }
    return base;
  });

  return {
    table: [],
    players: nextPlayers,
    awardedTo: lastCapturerId,
    awardedCards: remaining,
  };
}

function countByRank(cards, rank) {
  return cards.reduce((count, card) => count + (card.rank === rank ? 1 : 0), 0);
}

function uniqueMaxIds(entries, scoreFn) {
  let max = -Infinity;
  for (const entry of entries) {
    const score = scoreFn(entry);
    if (score > max) max = score;
  }
  const leaders = entries.filter((entry) => scoreFn(entry) === max);
  if (leaders.length !== 1) return null;
  return leaders[0].id;
}

function cardsMajorityWinnerId(normalized) {
  // Reglas oficiales (README): 2 jugadores >20; 3 jugadores >13; 4 jugadores >10.
  // Si no hay mayoría estricta sobre el umbral (empate/no alcanza), no se otorga punto.
  const thresholds = { 2: 20, 3: 13, 4: 10 };
  const threshold = thresholds[normalized.length] ?? Math.floor(40 / normalized.length);
  const winner = uniqueMaxIds(normalized, (p) => p.capturedCards.length);
  if (!winner) return null;
  const winnerCount = normalized.find((p) => p.id === winner).capturedCards.length;
  return winnerCount > threshold ? winner : null;
}

function orosMajorityWinnerId(normalized) {
  // Regla oficial: mayoría de oros (>5). Con 10 oros, solo hay punto si alguien tiene 6+ y es único máximo.
  const winner = uniqueMaxIds(normalized, (p) => p.capturedCards.filter((c) => c.suit === 'oros').length);
  if (!winner) return null;
  const winnerCount = normalized.find((p) => p.id === winner).capturedCards.filter((c) => c.suit === 'oros').length;
  return winnerCount > 5 ? winner : null;
}

export function calculateRoundScores(players) {
  if (!Array.isArray(players)) throw new Error('players debe ser un arreglo');

  const normalized = players.map((player) => {
    if (!player || typeof player.id !== 'string') {
      throw new Error('Cada jugador debe tener un id string');
    }
    const capturedCards = cloneCards(player.capturedCards || []);
    const escobas = Number.isFinite(player.escobas) ? player.escobas : 0;
    if (escobas < 0) throw new Error(`Escobas inválidas para ${player.id}`);
    return {
      id: player.id,
      capturedCards,
      escobas,
    };
  });

  const details = new Map();
  for (const p of normalized) {
    details.set(p.id, {
      playerId: p.id,
      escobas: p.escobas,
      cartas: 0,
      oros: 0,
      sieteDeOro: 0,
      setenta: 0,
      total: 0,
      cardCount: p.capturedCards.length,
      orosCount: p.capturedCards.filter((c) => c.suit === 'oros').length,
    });
  }

  for (const p of normalized) {
    const d = details.get(p.id);
    d.escobas = p.escobas;
  }

  const cardsWinner = cardsMajorityWinnerId(normalized);
  if (cardsWinner) details.get(cardsWinner).cartas = 1;

  const orosWinner = orosMajorityWinnerId(normalized);
  if (orosWinner) details.get(orosWinner).oros = 1;

  for (const p of normalized) {
    if (p.capturedCards.some((c) => c.id === '7-oros')) {
      details.get(p.id).sieteDeOro = 1;
      break;
    }
  }

  let contenders = normalized.map((p) => p.id);
  for (const rank of [7, 6, 5, 4, 3, 2, 1]) {
    if (contenders.length <= 1) break;
    let max = -Infinity;
    for (const id of contenders) {
      const p = normalized.find((n) => n.id === id);
      const count = countByRank(p.capturedCards, rank);
      if (count > max) max = count;
    }
    contenders = contenders.filter((id) => {
      const p = normalized.find((n) => n.id === id);
      return countByRank(p.capturedCards, rank) === max;
    });
  }
  if (contenders.length === 1) {
    details.get(contenders[0]).setenta = 1;
  }

  for (const d of details.values()) {
    d.total = d.escobas + d.cartas + d.oros + d.sieteDeOro + d.setenta;
  }

  return Array.from(details.values()).map((d) => ({ ...d }));
}
