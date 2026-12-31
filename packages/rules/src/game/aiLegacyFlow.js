import { resolveEndTurn as endTurn } from './endTurnFlow.js';
import { resolveMpTimeoutToAction as timeout } from './multiplayerTimeouts.js';
import { resolveTreasureDodge as dodge } from './treasureDodgeResolution.js';
import { startNextTurn } from './aiTurnEngine.js';
import { otherSeatDecisions } from './aiEffectEngine.js';

// Old UI entry points may advance a computer-controlled seat synchronously.
// The intent engine uses the underlying rules without these callbacks.
export function resolveEndTurn(state, options) {
  return endTurn(state, { ...options, advanceTurn: options?.advanceTurn ?? startNextTurn });
}

export function resolveMpTimeoutToAction(state) {
  return timeout(state, otherSeatDecisions);
}

export function resolveTreasureDodge(state, reveal, options) {
  return dodge(state, reveal, { ...options, decisions: otherSeatDecisions });
}
