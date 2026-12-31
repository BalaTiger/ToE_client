import { chooseAiSameAbyssAction } from './aiDiscardChoices.js';
import { resolveSameAbyssState as settle } from './sameAbyssResolution.js';

export { resumeSameAbyssContinuation } from './sameAbyssResolution.js';

function chooseSameAbyssPayment(state) {
  const { targetIdx, actorIdx = state.currentTurn, forceDiscard } = state.abilityData || {};
  if (state._sameAbyssContinuation || forceDiscard) return 'discard';
  return chooseAiSameAbyssAction(state, targetIdx, actorIdx)?.type === 'discard' ? 'discard' : 'damage';
}

export function resolveSameAbyssState(state, options = {}) {
  const choice = options.choice === 'hp' ? 'damage' : options.choice ?? chooseSameAbyssPayment(state);
  return settle(state, { ...options, choice });
}
