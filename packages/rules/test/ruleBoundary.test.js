import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readdirSync } from 'node:fs';
import { isAdapter } from './helpers/ruleImports.js';

register('./helpers/ruleImports.js', import.meta.url);

test('every shared rule loads without a policy, a controller or a simulator', async () => {
  const root = new URL('../src/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).map(file => file.replaceAll('\\', '/'));
  // Also walk modules outside the current registry, e.g. presentation and
  // legacy flow helpers. Timeouts can import rules, but cannot import AI.
  for (const file of files) {
    if (!file.endsWith('.js') || isAdapter(file)) continue;
    await import(new URL(file, root));
  }
  await import('../src/authority/roleStrategy.js');
});

test('missing choices cannot trigger an implicit bot decision in rule entry points', async () => {
  const { resolveSameAbyssState } = await import('../src/game/sameAbyssResolution.js');
  const { resolvePublicChoiceState } = await import('../src/game/publicChoiceResolution.js');
  const { resolveGodEncounter } = await import('../src/game/turnEngine.js');
  const { createOfflineRecord } = await import('../src/offlineRecord.js');
  const { state } = createOfflineRecord({ id: 'offline:boundary', seed: 16, now: 0 });
  const card = state.players[0].hand[0];
  const before = structuredClone(state);
  assert.throws(() => resolveSameAbyssState({ ...state, phase: 'SAME_ABYSS_SELECT',
    abilityData: { actorIdx: 0, targetIdx: 1 } }), /Same Abyss choice/);
  assert.throws(() => resolvePublicChoiceState({ ...state, phase: 'FIRST_COME_PICK_SELECT',
    abilityData: { pickOrder: [0], revealedCards: [card] } }), /public card choice/);
  assert.throws(() => resolveGodEncounter(0, { godKey: 'SHU', isGod: true }, state.players,
    state.deck, state.discard, state, false), /god encounter choice/);
  assert.deepEqual(state, before);
});
