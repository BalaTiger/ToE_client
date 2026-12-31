import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeRules } from '../src/initialization.js';
import { createOfflineRecord, dispatchOffline, encodeOfflineSave, decodeOfflineSave } from '../src/offlineRecord.js';

const setup = { id: 'offline:gm', seed: 378, now: 1, selectedRole: '寻宝者', expansionKey: '地神的潜影' };
const zone = { type: 'zone', zoneKey: 'A2', zoneName: '蚂蚁虽小', target: 'player' };

test('a GM opening draw is a real offline draw with its own keep or discard decision', () => {
  for (const keep of ['auto', 'keep', 'discard']) {
    const { state, publicEvents } = createOfflineRecord({ ...setup, debugDraw: { ...zone, keep } });
    assert.equal(publicEvents.find(event => event.type === 'cardRevealed').card.name, zone.zoneName);
    assert.equal(state.phase, keep === 'auto' ? 'DRAW_REVEAL' : 'ACTION');
    if (keep === 'keep') assert.equal(state.players[0].hand.at(-1).name, zone.zoneName);
    if (keep === 'discard') assert.equal(state.discard.at(-1).name, zone.zoneName);
    assert.equal(state.debugForceCard, null);
  }
});

test('an AI reservation survives a save and is consumed once on the target turn', () => {
  let record = createOfflineRecord({ ...setup, debugDraw: { ...zone, target: 'ai1', keep: 'keep' } });
  const reservedId = record.state.debugForceCard.id;
  record = decodeOfflineSave(encodeOfflineSave(record));
  for (const type of ['draw.discard', 'turn.end']) {
    record = dispatchOffline(record, 0, { type, payload: {} }, { now: 2 });
  }
  const { state } = record;
  assert.equal(state.currentTurn, 1);
  assert.equal(state.players[1].hand.at(-1).id, reservedId);
  assert.equal(state.debugForceCard, null);
  assert.equal(state.deck.some(card => card.id === reservedId), false);
});

test('forced gods use the ordinary encounter, and the online initializer rejects GM options', () => {
  const debugDraw = { type: 'god', godKey: 'TSG', target: 'player' };
  const { state } = createOfflineRecord({ ...setup, debugDraw });
  assert.equal(state.phase, 'GOD_CHOICE');
  assert.equal(state.abilityData.godCard.godKey, 'TSG');
  assert.equal(state.players[0].san, 9);
  assert.throws(() => initializeRules({ mode: 'online', names: ['A','B'], random: () => 0.2,
    now: 0, namespace: 'online', debugDraw }), /offline only/);
});
