import { createAiObservationState } from './aiPolicy.js';
import { isReactionPhase, deferredContinuations, rankReactions } from './reactionPreview.js';
export { previewReactions as resolveAiReactionPreview } from './reactionPreview.js';

const REACTION_VALUE_KEYS = ['targetIdx', 'lostHp', 'lostSan', 'source', 'order',
  'pendingIndex', '_turnOwner', 'beforeHp', 'beforeSan', 'afterHp', 'afterSan'];

function pickValues(source, keys) {
  return Object.fromEntries(keys.filter(key => (
    typeof source?.[key] === 'number' || typeof source?.[key] === 'string'
  )).map(key => [key, source[key]]));
}

function observedReactionData(data = {}) {
  const result = pickValues(data, REACTION_VALUE_KEYS);
  if (Array.isArray(data.adjacentTargets)) result.adjacentTargets = data.adjacentTargets.filter(Number.isInteger);
  for (const key of ['pendingLosses', 'confirmedLosses', 'deferredDirectLosses', 'pendingSlimeBalanceDecisions']) {
    if (Array.isArray(data[key])) result[key] = data[key].map(observedReactionData);
  }
  if (data.pendingSanInspection) {
    result.pendingSanInspection = pickValues(data.pendingSanInspection, ['targetIndex', 'startIndex', 'reason']);
  }
  if (data.pendingInspectionContinuation) {
    result.pendingInspectionContinuation = {
      ...pickValues(data.pendingInspectionContinuation, ['startIndex']),
      targets: (data.pendingInspectionContinuation.targets || []).filter(Number.isInteger),
    };
  }
  return result;
}

// Preserve public reaction/inspection coordinates, not arbitrary continuation
// snapshots that can contain hidden cards or the authoritative deck order.
export function createAiReactionObservation(state, observerIdx) {
  const observation = createAiObservationState(state, observerIdx);
  observation.abilityData = observedReactionData(state.abilityData);
  observation._aiDeferredContinuations = deferredContinuations(state);
  return observation;
}

export function chooseAiDamageReaction(state) {
  const observerIdx = state?.abilityData?.targetIdx;
  if (observerIdx == null || !isReactionPhase(state?.phase)) return null;
  const observation = createAiReactionObservation(state, observerIdx);
  return rankReactions(observation, observerIdx, { nodes: 64 })[0]?.action || null;
}
