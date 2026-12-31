import { migratedActions } from './authority/coverage.js';
import { chooseAiIntent } from './authority/policies.js';
import { projectMatch } from './authority/view.js';
import { executeRuleResolution } from './execution.js';
import { advanceRuleTime } from './authority/time.js';
import { assertOffline, dispatchOffline } from './offlineRecord.js';

export { OFFLINE_SAVE_KEY, createOfflineRecord, dispatchOffline, encodeOfflineSave, decodeOfflineSave,
  storeOfflineSave, loadOfflineSave } from './offlineRecord.js';

export function stepOfflineAi(record, seat, { now, policy = chooseAiIntent } = {}) {
  assertOffline(record);
  record = advanceRuleTime(record, now);
  if (!Number.isInteger(seat) || seat <= 0 || !record.state.players[seat] || record.state.players[seat].isDead) {
    throw new TypeError('Not an offline AI seat');
  }
  const draft = structuredClone(record);
  const view = projectMatch(draft, { permission: 'player', seat }, { actions: migratedActions,
    handleForCard: (viewer, cardId) => `local:${viewer}:${cardId}` });
  const intent = executeRuleResolution({ cursor: draft.random, now, namespace: `${record.id}:policy:${draft.revision}` },
    () => policy(structuredClone(view)));
  if (!intent) throw new Error('Offline AI action has not been migrated');
  return dispatchOffline(draft, seat, intent, { now });
}
