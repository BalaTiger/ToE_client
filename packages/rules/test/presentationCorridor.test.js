import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrivateMatch, resolveCommand } from '../src/authority/command.js';
import { migratedActions } from '../src/authority/coverage.js';
import { projectMatch } from '../src/authority/view.js';
import { createOfflineRecord, dispatchOffline } from '../src/offlineRecord.js';
import { FIXED_ZONE_CARD_VARIANTS_BY_KEY, INSPECTION_DECK, createBlackGoatYoungCard } from '../src/constants/card.js';

const order = events => events.map(event => event.kind || event.type);
const rest = ['restRolled', 'HP_GAIN', 'playerRestChanged'];
const replay = ['endlessCorridorStarted', 'cardRevealed'];
const god = { id: 'forest', type: 'god', isGod: true, name: '森之领主', godKey: 'SHU' };
function zone(key, name, id = name) {
  const definition = FIXED_ZONE_CARD_VARIANTS_BY_KEY[key].find(card => card.name === name);
  assert.ok(definition);
  return { ...definition, id, key, letter: key[0], number: Number(key[1]), isZone: true };
}

function initial(first, deck = [zone('A2', '蚂蚁虽小')]) {
  const players = ['追猎者', '邪祀者', '寻宝者'].map((role, id) => ({
    id, role, name: 'P' + id, hp: 10, san: 9, isDead: false, isResting: false,
    hand: [], godZone: [], zoneCards: [], peekMemories: {}, godEncounters: 0,
  }));
  Object.assign(players[0], { hp: 3, san: 7, hand: [first, zone('A3', '无尽通道')] });
  return createPrivateMatch({ id: 'corridor', seed: 9, now: 0, state: {
    _intentEngine: true, _isMP: true, currentTurn: 0, turn: 1, _turnKey: 1, phase: 'ACTION', players,
    deck, discard: [], log: [], abilityData: {}, inspectionDiscard: [],
    inspectionDeck: [{ ...INSPECTION_DECK.find(card => card.name === '自残'), id: 'inspection' }],
  } });
}

function act(match, type, payload = {}) {
  return resolveCommand(match, { permission: 'player', seat: 0 }, {
    version: 2, matchId: match.id, revision: match.revision, decisionId: match.decision.id,
    actionId: 'cue-' + match.revision, type, payload,
  }, { now: 1, actions: migratedActions }).match;
}

test('offline seed 24371152 publishes rest healing before the replay encounter in one command', () => {
  // Replay the original inputs independently of any future strategy tuning.
  let record = createOfflineRecord({ id: 'offline:qa', now: 0, seed: 24371152,
    roleCounts: { 寻宝者: 2, 追猎者: 2, 邪祀者: 1 } });
  const submit = (seat, type, payload = {}) => {
    record = dispatchOffline(record, seat, { type, payload }, { now: 0 });
  };
  submit(0, 'god.choose', { choice: 'worship' });
  for (const cardIndex of [1, 0, 0]) {
    submit(0, 'skill.begin');
    submit(0, 'hunt.selectTarget', { targetSeat: 1 });
    submit(1, 'hunt.reveal', { cardIndex: 2 });
    submit(0, 'hunt.attack', { cardIndex });
  }
  submit(0, 'turn.end');
  submit(1, 'draw.discard');
  const before = record;
  submit(1, 'turn.rest');
  const fresh = record.publicEvents.slice(before.publicEvents.length);
  assert.deepEqual(order(fresh), [...rest, ...replay, 'SAN_LOSS']);
  assert.deepEqual([fresh[0].d1, fresh[0].d2, fresh[1].fromHp, fresh[1].hp], [5, 6, 1, 7]);
  assert.deepEqual([fresh[4].reason, fresh[4].card.name, fresh[5].fromSan, fresh[5].san],
    ['endTurnReplay', '森之领主', 10, 9]);
  assert.equal(record.state.phase, 'GOD_CHOICE');
  assert.equal(record.random.draws, before.random.draws + 2);
  assert.equal(record.revision, before.revision + 1);
  assert.deepEqual(record.state._statEvents, []);
  assert.deepEqual(record.state._visualEvents, []);
});

test('multiplayer rest, corridor, SAN inspection and damage project exactly once for each viewer', () => {
  const start = initial(god);
  const next = act(start, 'turn.rest');
  for (const seat of [0, 1, 2, null]) {
    const principal = seat === null ? { permission: 'observer' } : { permission: 'player', seat };
    const projected = projectMatch(next, principal, { actions: migratedActions, handleForCard: (_, id) => 'opaque-' + id });
    assert.deepEqual(order(projected.events), [...rest, ...replay, 'SAN_LOSS', 'inspectionRevealed', 'HP_LOSS']);
    assert.equal(projected.phase, 'GOD_CHOICE');
    assert.doesNotMatch(JSON.stringify(projected.events), /presentationAfter|presentationBefore|statEventIds/);
  }
  assert.deepEqual([next.state.players[0].hp, next.state.players[0].san, next.random.draws], [7, 6, 2]);
  assert.deepEqual(next.state.deck, start.state.deck);
  assert.deepEqual(next.state.players[0].hand, start.state.players[0].hand);
});

test('hand-limit balance damage stays visible before corridor even without a generic visual wrapper', () => {
  const start = initial(god);
  start.state.phase = 'DISCARD_PHASE';
  Object.assign(start.state.players[0], { hp: 9, san: 10 });
  start.state.players[0].hand.push(zone('A2', '蚂蚁虽小', 'left'), zone('D4', '扭伤'), zone('B1', '生命天平'));
  const next = act(start, 'turn.discard', { cardIndices: [4] });
  assert.deepEqual(order(next.publicEvents), ['handLimit', 'HP_LOSS', ...replay, 'SAN_LOSS', 'cardCountChanged']);
  assert.equal(next.state.players[0].hp, 6);
  assert.equal(next.random.draws, 0);
});

test('a CTH forced draw finishes including its income before the corridor shows the updated hand', () => {
  const start = initial(god, [zone('D4', '扭伤')]);
  Object.assign(start.state.players[0], { isResting: true, godName: 'CTH', godLevel: 1, hp: 9, san: 10 });
  const next = act(start, 'turn.end');
  assert.deepEqual(order(next.publicEvents), ['cthulhuDream', 'cardRevealed', 'HP_LOSS', 'cardIncomeCommitted',
    ...replay, 'SAN_LOSS', 'cardCountChanged']);
  const receipt = next.publicEvents[3];
  assert.ok(next.publicEvents[4].cards.some(card => card.id === receipt.card.id));
  assert.equal(next.random.draws, 0);
});

test('pre-draw black goat damage stays before a god reveal and its separate SAN cost', () => {
  const start = initial(zone('D4', '扭伤'), [god]);
  start.state.players[1].hand = [createBlackGoatYoungCard()];
  const next = act(start, 'turn.rest');
  const types = order(next.publicEvents);
  assert.deepEqual(types.slice(types.indexOf('turnStarted')),
    ['turnStarted', 'blackGoatPulse', 'HP_LOSS', 'SAN_LOSS', 'cardRevealed', 'SAN_LOSS']);
  assert.equal(next.state.players[1].san, 7);
});

test('a forced discard on the next turn cannot run ahead of the corridor or its own draw', () => {
  const start = initial(zone('B2', '地动山摇', 'held'), [zone('B2', '地动山摇', 'deck')]);
  const next = act(start, 'turn.rest');
  const events = next.publicEvents;
  const draws = events.flatMap((event, i) => event.type === 'cardRevealed' && event.reason !== 'keep' ? [i] : []);
  const discards = events.flatMap((event, i) => event.kind === 'earthquake' ? [i] : []);
  const turn = events.findIndex(event => event.type === 'turnStarted');
  assert.deepEqual(draws.map(i => events[i].card.id), ['held', 'deck']);
  assert.equal(discards.length, 2);
  assert.ok(draws[0] < discards[0] && discards[0] < turn && turn < draws[1] && draws[1] < discards[1]);
});

test('consecutive falls keep each random discard and HP loss with the correct reveal', () => {
  const start = initial(zone('A1', '坠落', 'held'), [zone('A1', '坠落', 'deck')]);
  start.state.players[1].hand = [zone('A2', '蚂蚁虽小', 'other')];
  const events = act(start, 'turn.rest').publicEvents;
  const turn = events.findIndex(event => event.type === 'turnStarted');
  assert.ok(turn > 0);
  for (const [seat, segment] of [events.slice(0, turn), events.slice(turn)].entries()) {
    const reveal = segment.findIndex(event => event.type === 'cardRevealed' && event.reason !== 'keep');
    assert.ok(reveal >= 0);
    assert.equal(segment[reveal].card.id, seat === 0 ? 'held' : 'deck');
    const effects = segment.filter(event => ['forcedRandomDiscard', 'HP_LOSS'].includes(event.kind));
    assert.deepEqual(effects.map(event => event.kind).sort(), ['HP_LOSS', 'forcedRandomDiscard']);
    for (const effect of effects) {
      assert.ok(segment.indexOf(effect) > reveal);
      assert.equal(effect.discards?.[0].seat ?? effect.seat, seat);
    }
  }
});
