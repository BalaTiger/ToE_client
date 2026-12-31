import { rankPreviewOutcomes as rankAiActions } from './outcomePreview.js';

export {
  createPreviewObservation as createAiObservationState,
  scorePreviewOutcome as evaluateAiState,
  compareOutcomeScores as compareAiScores,
} from './outcomePreview.js';
export { rankAiActions };

export function chooseAiAction(options) {
  return rankAiActions(options)[0]?.action ?? null;
}
