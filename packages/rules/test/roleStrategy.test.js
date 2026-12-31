import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseAiIntent, chooseTimeoutIntent } from '../src/authority/policies.js';
import { migratedActions } from '../src/authority/coverage.js';
import { projectMatch } from '../src/authority/view.js';
import { createOfflineRecord, stepOfflineAi, encodeOfflineSave, decodeOfflineSave } from '../src/offline.js';

const zone = key => ({ id: key, key, letter: key[0], number: Number(key[1]), isZone: true, type: 'selfHealHP', val: 1 });
const god = key => ({ id: key, key, godKey: key, isGod: true, type: 'god', name: key });
function fixture(role, hand) {
  const record = createOfflineRecord({ id: 'offline:strategy', seed: 16, now: 0 });
  Object.assign(record.state, { currentTurn: 1, phase: 'ACTION', abilityData: {}, gameOver: null, drawReveal: null,
    skillUsed: false, restUsed: false, multiplyUsed: false, globalOnlySwapOwner: null });
  record.publicEvents = [];
  record.state.players.forEach((p, i) => Object.assign(p, { role: ['追猎者', role, '邪祀者', '寻宝者', '追猎者'][i],
    hand: i === 1 ? hand : [{ ...zone('C2'), id: 'other-' + i }], roleRevealed: true, revealHand: false,
    hp: 10, san: 10, isDead: false, isResting: false, godName: null, godLevel: 0, godZone: [] }));
  return record;
}
function view(record, seat = 1) {
  return projectMatch(record, { permission: 'player', seat }, {
    actions: migratedActions, handleForCard: (viewer, id) => 'opaque:' + viewer + ':' + id,
  });
}
const step = record => stepOfflineAi(record, 1, { now: 0 });

test('offline swap selects a visible missing number and gives up a duplicate, including after reload', () => {
  let record = fixture('寻宝者', ['A1', 'B2', 'C3', 'D1'].map(zone));
  Object.assign(record.state.players[4], { revealHand: true, hand: [zone('A2'), zone('D4')] });
  record = step(step(record));
  assert.equal(record.state.abilityData.swapTi, 4);
  record = step(record);
  assert.equal(record.state.players[1].hand.at(-1).key, 'D4');
  const restored = decodeOfflineSave(encodeOfflineSave(record));
  assert.deepEqual(chooseAiIntent(view(restored)), { type: 'swap.give', payload: { cardIndex: 3 } });
  const won = step(restored).state;
  assert.equal(won.gameOver.winnerIdx, 1);
  assert.equal(won.players[4].hand.at(-1).key, 'D1');
});

test('discard and swap evaluate the remaining hand, including blank wildcards', () => {
  const record = fixture('寻宝者', ['A1', 'B2', 'C3', 'D3', 'A3'].map(zone));
  record.state.phase = 'SWAP_GIVE_CARD';
  record.state.abilityData = { swapTi: 0 };
  assert.equal(chooseAiIntent(view(record)).payload.cardIndex, 4);
  record.state.phase = 'DISCARD_PHASE';
  record.state.players[1].hand = [god('NYA'), zone('A1'), zone('B2'), zone('C3'), { id: 'blank', type: 'blankZone' }];
  assert.deepEqual(chooseAiIntent(view(record)).payload.cardIndices, [0]);
});

test('a hunter pursues a kill before resting, skips known allies and only spends offered matches', () => {
  let record = fixture('追猎者', [zone('A1'), zone('B2'), god('APO')]);
  record.state.players[1].hp = 2;
  record.state.players[2].hp = 3;
  record = step(step(record));
  assert.equal(record.state.phase, 'HUNT_WAIT_REVEAL');
  assert.equal(record.state.abilityData.huntTi, 2);
  record = stepOfflineAi(record, 2, { now: 0 });
  assert.deepEqual(chooseAiIntent(view(record)).payload, { cardIndex: 1 });
  record.state.players[1].hand = [zone('A1')];
  assert.deepEqual(chooseAiIntent(view(record)).payload, { cardIndex: null });
});

test('only hunt reveals since the latest turn banner influence repeat defense and target selection', () => {
  const record = fixture('寻宝者', [zone('A1'), zone('B2'), god('VRI')]);
  Object.assign(record.state, { phase: 'HUNT_WAIT_REVEAL', currentTurn: 0, abilityData: { huntTi: 1 } });
  const defender = view(record);
  const seen = { type: 'cardRevealed', reason: 'hunt', seat: 1, card: zone('B2') };
  defender.events = [seen];
  assert.equal(chooseAiIntent(defender).payload.cardIndex, 1);
  defender.events.push({ type: 'turnStarted', seat: 0, turn: 2 }, { ...seen, reason: 'draw' });
  assert.equal(chooseAiIntent(defender).payload.cardIndex, 0);
  const hunter = fixture('追猎者', [zone('A1')]);
  hunter.state.phase = 'HUNT_SELECT_TARGET';
  const attack = view(hunter);
  assert.equal(chooseAiIntent(attack).payload.targetSeat, 2);
  attack.events = [{ ...seen, seat: 2 }];
  assert.equal(chooseAiIntent(attack).payload.targetSeat, 3);
  assert.equal(chooseAiIntent(view(hunter)).payload.targetSeat, 2);
});

test('cultist can win by converting at one SAN, before the low-HP rest check', () => {
  const record = fixture('邪祀者', [god('TSG'), zone('B1')]);
  Object.assign(record.state.players[1], { hp: 6, san: 1, godName: 'VRI', godLevel: 1, godZone: [god('VRI')] });
  assert.deepEqual(chooseAiIntent(view(record)), { type: 'god.useHand', payload: { cardIndex: 0 } });
  assert.equal(step(record).state.gameOver.winner, '邪祀者');
});

test('cultist keeps a god for bewitch and targets encounter plus conversion SAN loss', () => {
  let record = fixture('邪祀者', [zone('A1')]);
  Object.assign(record.state, { phase: 'GOD_CHOICE', abilityData: { godCard: god('TSG'), drawerIdx: 1 } });
  Object.assign(record.state.players[3], { godEncounters: 2, san: 4, godName: 'VRI', godLevel: 1, godZone: [god('VRI')] });
  assert.equal(chooseAiIntent(view(record)).payload.choice, 'keepHand');
  record = step(step(step(record)));
  assert.equal(record.state.phase, 'BEWITCH_SELECT_TARGET');
  assert.deepEqual(chooseAiIntent(view(record)).payload, { targetSeat: 3 });
});

test('private changes cannot influence the bot, and a timeout still ends the action', () => {
  const record = fixture('追猎者', [zone('A1')]);
  record.state.phase = 'HUNT_SELECT_TARGET';
  record.state.players[2].roleRevealed = false;
  const before = view(record), copy = structuredClone(before);
  const intent = chooseAiIntent(before);
  assert.deepEqual(before, copy);
  record.state.players[2].role = '追猎者';
  record.state.players[2].hand = [god('APO')];
  record.state.deck.reverse();
  assert.deepEqual(chooseAiIntent(view(record)), intent);
  assert.equal(chooseAiIntent(view(record, 0)), null);
  assert.equal(chooseAiIntent(view(record, null)), null);
  record.state.phase = 'ACTION';
  assert.equal(chooseAiIntent(view(record)).type, 'skill.begin');
  assert.equal(chooseTimeoutIntent(record.state).type, 'turn.end');
});

test('less common prompts respect offered card indices, keys, seats and cancellation', () => {
  const v = view(fixture('寻宝者', [zone('A1'), zone('B2'), zone('C3'), zone('D1')]));
  function choose(phase, action, extra = {}) {
    return chooseAiIntent({ ...v, phase, decision: { actions: [action] }, ...extra });
  }
  assert.deepEqual(choose('FIRST_COME_PICK_SELECT', { type: 'publicPick.choose', cardIndices: [0, 1] },
    { publicReveals: [zone('A2'), zone('D4')] }).payload, { cardIndex: 1 });
  assert.equal(choose('TORTOISE_ORACLE_SELECT', { type: 'tortoise.choose', keys: ['C'] }).payload.key, 'C');
  assert.equal(choose('ALBINO_CREATURE_SELECT_CARD', { type: 'albino.reveal', cardIndices: [2] }).payload.cardIndex, 2);
  assert.equal(choose('ACTION', { type: 'multiply.begin' }).type, 'multiply.begin');
  for (const type of ['peek.selectTarget', 'multiply.selectTarget', 'roseThorn.selectTarget']) {
    assert.deepEqual(choose('TARGET', { type, targetSeats: [3] }), { type, payload: { targetSeat: 3 } });
  }
  assert.equal(choose('SWAP_SELECT_TARGET', { type: 'skill.cancel' }).type, 'skill.cancel');
});

test('an optional restore draw avoids the unsupported keep effect without overriding forced or blind draws', () => {
  const record = fixture('寻宝者', [zone('A1')]);
  record.state.phase = 'DRAW_REVEAL';
  record.state.drawReveal = { drawerIdx: 1, needsDecision: true, card: {
    id: 'restore', type: 'geomagneticRestore', isGeomagneticRestore: true, key: 'GMR', number: 0, letter: 'R',
  } };
  assert.equal(chooseAiIntent(view(record)).type, 'draw.discard');
  assert.equal(step(record).state.phase, 'ACTION');
  record.state.drawReveal.forcedKeep = true;
  assert.equal(chooseAiIntent(view(record)).type, 'draw.keep');
  record.state.drawReveal.forcedKeep = false;
  record.state.drawReveal.blindZoneIdentity = true;
  assert.equal(chooseAiIntent(view(record)).type, 'draw.keep');
});
