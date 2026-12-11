import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SUITS,
  RANKS,
  getCardValue,
  createDeck,
  shuffleDeck,
  calculateSum,
  findValidCaptures,
  isValidCapture,
  evaluateInitialTable,
  resolveTurn,
  awardRemainingTableCards,
  calculateRoundScores,
} from '../shared/rules.js';

function card(id) {
  const [rankStr, suit] = id.split('-');
  const rank = Number(rankStr);
  return { id, suit, rank, value: getCardValue(rank) };
}

function cards(ids) {
  return ids.map(card);
}

test('createDeck genera 40 cartas únicas, sin 8 ni 9, con valores correctos de figuras', () => {
  const deck = createDeck();
  assert.equal(deck.length, 40);

  const ids = new Set(deck.map((c) => c.id));
  assert.equal(ids.size, 40);

  for (const c of deck) {
    assert.ok(SUITS.includes(c.suit));
    assert.ok(RANKS.includes(c.rank));
    assert.notEqual(c.rank, 8);
    assert.notEqual(c.rank, 9);
  }

  assert.equal(card('10-oros').value, 8); // Sota
  assert.equal(card('11-copas').value, 9); // Caballo
  assert.equal(card('12-espadas').value, 10); // Rey
  assert.equal(card('1-bastos').value, 1);
  assert.equal(card('7-oros').value, 7);
});

test('shuffleDeck conserva cartas, no duplica ni pierde y no muta el original', () => {
  const deck = createDeck();
  const original = JSON.parse(JSON.stringify(deck));
  // rng determinista: devuelve 0 siempre para hacer el shuffle predecible
  let calls = 0;
  const rng = () => {
    calls += 1;
    return 0;
  };

  const shuffled = shuffleDeck(deck, rng);

  assert.equal(shuffled.length, 40);
  assert.deepEqual(deck, original); // no muta original
  assert.ok(calls > 0);

  const sortIds = (arr) => arr.map((c) => c.id).sort();
  assert.deepEqual(sortIds(shuffled), sortIds(deck));

  // Con rng constante suele cambiar el orden
  assert.notDeepEqual(shuffled.map((c) => c.id), deck.map((c) => c.id));
});

test('isValidCapture: jugada válida suma 15 (Rey + 5)', () => {
  const played = card('12-oros'); // 10
  const selected = [card('5-copas')];
  assert.equal(isValidCapture(played, selected), true);
});

test('isValidCapture: jugada inválida (14 o 16) devuelve false', () => {
  const played = card('12-oros'); // 10
  assert.equal(isValidCapture(played, [card('4-copas')]), false); // 14
  assert.equal(isValidCapture(played, [card('6-copas')]), false); // 16
});

test('resolveTurn: descarte sin captura agrega la carta a la mesa', () => {
  const hand = cards(['1-oros', '2-copas', '3-espadas']);
  const table = cards(['5-bastos', '6-oros']);
  const result = resolveTurn({
    hand,
    table,
    playedCardId: '1-oros',
    selectedTableCardIds: [],
  });

  assert.deepEqual(result.captured, []);
  assert.equal(result.isEscoba, false);
  assert.deepEqual(result.hand.map((c) => c.id), ['2-copas', '3-espadas']);
  assert.deepEqual(result.table.map((c) => c.id), ['5-bastos', '6-oros', '1-oros']);
  // inmutabilidad
  assert.deepEqual(hand.map((c) => c.id), ['1-oros', '2-copas', '3-espadas']);
  assert.deepEqual(table.map((c) => c.id), ['5-bastos', '6-oros']);
});

test('resolveTurn: captura opcional, aunque exista captura posible se puede descartar', () => {
  const hand = cards(['7-oros', '2-copas']);
  const table = cards(['10-espadas', '5-bastos']); // 7 + 10(value 8) = 15 posible
  const possible = findValidCaptures(card('7-oros'), table);
  assert.ok(possible.length > 0);

  const result = resolveTurn({
    hand,
    table,
    playedCardId: '7-oros',
    selectedTableCardIds: [],
  });
  assert.equal(result.captured.length, 0);
  assert.deepEqual(result.table.map((c) => c.id), ['10-espadas', '5-bastos', '7-oros']);
});

test('resolveTurn: jugada inválida lanza error cuando la suma no es 15', () => {
  const hand = cards(['12-oros']);
  const table = cards(['6-copas']); // 10 + 6 = 16
  assert.throws(
    () =>
      resolveTurn({
        hand,
        table,
        playedCardId: '12-oros',
        selectedTableCardIds: ['6-copas'],
      }),
    /Captura inválida/,
  );
});

test('findValidCaptures detecta múltiples combinaciones posibles', () => {
  // played 7 (value 7) needs 8: sota(10 rank, value 8) or 3+5
  const played = card('7-oros');
  const table = cards(['10-copas', '3-espadas', '5-bastos', '1-oros']);
  const captures = findValidCaptures(played, table);
  const asIdSets = captures.map((combo) => combo.map((c) => c.id).sort().join('|')).sort();
  assert.deepEqual(asIdSets, ['10-copas', '3-espadas|5-bastos'].sort());
});

test('resolveTurn: captura válida remueve de mano/mesa y devuelve capturadas', () => {
  const hand = cards(['7-oros', '1-copas']);
  const table = cards(['10-espadas', '2-bastos']);
  const result = resolveTurn({
    hand,
    table,
    playedCardId: '7-oros',
    selectedTableCardIds: ['10-espadas'], // 7 + 8 = 15
  });
  assert.deepEqual(result.hand.map((c) => c.id), ['1-copas']);
  assert.deepEqual(result.table.map((c) => c.id), ['2-bastos']);
  assert.deepEqual(result.captured.map((c) => c.id).sort(), ['7-oros', '10-espadas'].sort());
  assert.equal(result.isEscoba, false);
});

test('escoba: vaciar la mesa durante la ronda marca isEscoba true', () => {
  const hand = cards(['7-oros', '1-copas']);
  const table = cards(['10-espadas']);
  const result = resolveTurn({
    hand,
    table,
    playedCardId: '7-oros',
    selectedTableCardIds: ['10-espadas'],
    isLastPlayOfRound: false,
  });
  assert.equal(result.isEscoba, true);
  assert.deepEqual(result.table, []);
});

test('escoba: vaciar la mesa en la última jugada de la ronda no cuenta como escoba', () => {
  const hand = cards(['7-oros']);
  const table = cards(['10-espadas']);
  const result = resolveTurn({
    hand,
    table,
    playedCardId: '7-oros',
    selectedTableCardIds: ['10-espadas'],
    isLastPlayOfRound: true,
  });
  assert.equal(result.isEscoba, false);
  assert.deepEqual(result.table, []);
  assert.equal(result.captured.length, 2);
});

test('evaluateInitialTable: 4 cartas que suman 15 => 1 escoba de mano', () => {
  // 1 + 4 + 4 + 6 = 15
  const table = cards(['1-oros', '4-copas', '4-espadas', '6-bastos']);
  const r = evaluateInitialTable(table);
  assert.equal(r.escobas, 1);
  assert.equal(r.remainingTable.length, 0);
  assert.deepEqual(r.capturedCards.map((c) => c.id).sort(), table.map((c) => c.id).sort());
  assert.equal(r.groups.length, 1);
});

test('evaluateInitialTable: 4 cartas particionables en dos grupos de 15 => 2 escobas', () => {
  // 7 + sota(8) = 15 y 7 + sota(8) = 15
  const table = cards(['7-oros', '10-copas', '7-espadas', '10-bastos']);
  const r = evaluateInitialTable(table);
  assert.equal(r.escobas, 2);
  assert.equal(r.remainingTable.length, 0);
  assert.equal(r.groups.length, 2);
  const sums = r.groups.map((g) => calculateSum(g)).sort();
  assert.deepEqual(sums, [15, 15]);
});

test('evaluateInitialTable: suma 30 pero no particionable en dos 15 => 0 escobas', () => {
  // 12(10) + 12(10) + 11(9) + 1(1) = 30, pero no se parte en dos grupos de 15
  const table = cards(['12-oros', '12-copas', '11-espadas', '1-bastos']);
  assert.equal(calculateSum(table), 30);
  const r = evaluateInitialTable(table);
  assert.equal(r.escobas, 0);
  assert.deepEqual(r.remainingTable.map((c) => c.id).sort(), table.map((c) => c.id).sort());
  assert.deepEqual(r.capturedCards, []);
});

test('evaluateInitialTable: caso normal sin escoba de mano', () => {
  const table = cards(['1-oros', '2-copas', '3-espadas', '4-bastos']); // suma 10
  const r = evaluateInitialTable(table);
  assert.equal(r.escobas, 0);
  assert.deepEqual(r.remainingTable.map((c) => c.id).sort(), table.map((c) => c.id).sort());
});

test('awardRemainingTableCards asigna sobrantes al último capturador y no muta', () => {
  const table = cards(['1-oros', '2-copas']);
  const players = [
    { id: 'a', capturedCards: cards(['7-oros']), escobas: 1 },
    { id: 'b', capturedCards: cards(['3-espadas']), escobas: 0 },
  ];
  const original = JSON.parse(JSON.stringify({ table, players }));
  const r = awardRemainingTableCards({ table, lastCapturerId: 'b', players });

  assert.deepEqual(r.table, []);
  assert.equal(r.awardedTo, 'b');
  assert.deepEqual(r.awardedCards.map((c) => c.id).sort(), ['1-oros', '2-copas']);
  assert.deepEqual(r.players.find((p) => p.id === 'b').capturedCards.map((c) => c.id), ['3-espadas', '1-oros', '2-copas']);
  assert.deepEqual(r.players.find((p) => p.id === 'a').capturedCards.map((c) => c.id), ['7-oros']);
  // inmutabilidad
  assert.deepEqual({ table, players }, original);
});

test('awardRemainingTableCards no hace nada si la mesa está vacía', () => {
  const r = awardRemainingTableCards({
    table: [],
    lastCapturerId: 'a',
    players: [{ id: 'a', capturedCards: [], escobas: 0 }],
  });
  assert.deepEqual(r.awardedCards, []);
  assert.equal(r.awardedTo, null);
});

test('calculateRoundScores: escobas, cartas, oros, 7 de oros y setenta', () => {
  const players = [
    {
      id: 'p1',
      escobas: 2,
      // 21 cartas, 6 oros incluyendo 7 de oros, tres 7s
      capturedCards: [
        ...cards(['7-oros', '1-oros', '2-oros', '3-oros', '4-oros', '5-oros']),
        ...cards(['7-copas', '7-espadas']),
        ...cards(['1-copas', '2-copas', '3-copas', '4-copas', '5-copas', '6-copas']),
        ...cards(['1-espadas', '2-espadas', '3-espadas', '4-espadas', '5-espadas', '6-espadas', '10-espadas']),
      ],
    },
    {
      id: 'p2',
      escobas: 0,
      // 19 cartas, 4 oros, un 7
      capturedCards: [
        ...cards(['6-oros', '10-oros', '11-oros', '12-oros']),
        ...cards(['7-bastos']),
        ...cards(['1-bastos', '2-bastos', '3-bastos', '4-bastos', '5-bastos', '6-bastos', '10-bastos', '11-bastos', '12-bastos', '10-copas', '11-copas', '12-copas', '11-espadas', '12-espadas']),
      ],
    },
  ];

  const scores = calculateRoundScores(players);
  const p1 = scores.find((s) => s.playerId === 'p1');
  const p2 = scores.find((s) => s.playerId === 'p2');

  assert.equal(p1.escobas, 2);
  assert.equal(p1.cartas, 1);
  assert.equal(p1.oros, 1);
  assert.equal(p1.sieteDeOro, 1);
  assert.equal(p1.setenta, 1);
  assert.equal(p1.total, 6);

  assert.equal(p2.escobas, 0);
  assert.equal(p2.cartas, 0);
  assert.equal(p2.oros, 0);
  assert.equal(p2.sieteDeOro, 0);
  assert.equal(p2.setenta, 0);
  assert.equal(p2.total, 0);
});

test('calculateRoundScores: empate en cartas y oros no otorga puntos', () => {
  const players = [
    { id: 'p1', escobas: 0, capturedCards: cards(['1-oros', '2-copas', '3-espadas', '4-bastos']) },
    { id: 'p2', escobas: 0, capturedCards: cards(['5-oros', '6-copas', '7-espadas', '10-bastos']) },
  ];
  const scores = calculateRoundScores(players);
  const p1 = scores.find((s) => s.playerId === 'p1');
  const p2 = scores.find((s) => s.playerId === 'p2');
  assert.equal(p1.cartas, 0);
  assert.equal(p2.cartas, 0);
  assert.equal(p1.oros, 0);
  assert.equal(p2.oros, 0);
});

test('calculateRoundScores: setenta desempata por 6, luego 5, etc.', () => {
  // Empatan en 7s (uno cada uno), empatan en 6s (cero), desempata por 5s
  const players = [
    { id: 'p1', escobas: 0, capturedCards: cards(['7-oros', '5-copas', '1-espadas']) },
    { id: 'p2', escobas: 0, capturedCards: cards(['7-copas', '4-copas', '1-bastos']) },
  ];
  const scores = calculateRoundScores(players);
  assert.equal(scores.find((s) => s.playerId === 'p1').setenta, 1);
  assert.equal(scores.find((s) => s.playerId === 'p2').setenta, 0);
});

test('calculateRoundScores: empate total en setenta (7..1) no otorga punto', () => {
  const players = [
    { id: 'p1', escobas: 0, capturedCards: cards(['7-oros', '6-copas', '5-espadas', '4-bastos', '3-oros', '2-copas', '1-espadas']) },
    { id: 'p2', escobas: 0, capturedCards: cards(['7-copas', '6-espadas', '5-bastos', '4-oros', '3-copas', '2-espadas', '1-bastos']) },
  ];
  const scores = calculateRoundScores(players);
  assert.equal(scores.find((s) => s.playerId === 'p1').setenta, 0);
  assert.equal(scores.find((s) => s.playerId === 'p2').setenta, 0);
});

test('resolveTurn lanza error si la carta jugada no está en la mano', () => {
  assert.throws(
    () => resolveTurn({ hand: cards(['1-oros']), table: [], playedCardId: '2-oros', selectedTableCardIds: [] }),
    /no está en la mano/,
  );
});

test('resolveTurn lanza error si se selecciona carta de mesa inexistente o duplicada', () => {
  assert.throws(
    () => resolveTurn({ hand: cards(['7-oros']), table: cards(['10-copas']), playedCardId: '7-oros', selectedTableCardIds: ['10-espadas'] }),
    /no encontrada en la mesa/,
  );
  assert.throws(
    () => resolveTurn({ hand: cards(['7-oros']), table: cards(['3-copas', '5-espadas']), playedCardId: '7-oros', selectedTableCardIds: ['3-copas', '3-copas'] }),
    /duplicadas/,
  );
});
