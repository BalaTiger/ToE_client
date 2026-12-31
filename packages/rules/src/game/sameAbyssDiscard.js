import { createPreviewObservation, rankPreviewOutcomes } from './outcomePreview.js';
import { getSameAbyssDiscardCount, orderedDiscardActions, previewDiscard } from './discardPreview.js';

export { getSameAbyssDiscardCount };

// The command only commits to discarding. Resolve exactly one card from the
// current hand, then recompute after its effects (or a resumed reaction).
// Never include the alternative HP payment in this mandatory ordering.
export function nextSameAbyssDiscardIndex(state, targetIdx, sourceIdx) {
  const observation = createPreviewObservation(state, targetIdx);
  const count = getSameAbyssDiscardCount(state, targetIdx, sourceIdx);
  const actions = orderedDiscardActions(observation, targetIdx, count, {
    sameAbyss: true, sameAbyssSourceIdx: sourceIdx,
  });
  const [first] = rankPreviewOutcomes({
    state: observation, actorIdx: targetIdx, actions,
    simulate: (snapshot, action) => previewDiscard(snapshot, targetIdx, action),
  });
  return first?.action.cardIndices[0];
}
