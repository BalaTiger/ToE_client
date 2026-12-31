import { cardsHuntMatch } from './coreUtils.js';
import { chooseAiAction, createAiObservationState } from './aiPolicy.js';
import {
  createDiscardSnapshot, discardAction, getSameAbyssDiscardCount, orderedDiscardActions,
  previewDiscard, submitPreviewLosses,
} from './discardPreview.js';

export { getSameAbyssDiscardCount };

export function simulateAiDiscardAction(gs, actorIdx, action) {
  if (action?.type === 'abandon' || action?.type === 'hp') {
    const state = createDiscardSnapshot(gs, actorIdx);
    const player = state.players?.[actorIdx];
    if (!player || player.isDead) return state;
    if (action.type === 'abandon') {
      player.disableSkill = true;
      state.skillUsed = true;
    } else {
      submitPreviewLosses(state, [{
        targetIdx: actorIdx, lostHp: action.lostHp ?? 4, source: '同归深渊',
      }]);
    }
    return state;
  }
  if (action?.type !== 'hunt') return previewDiscard(gs, actorIdx, action);
  // Include the prey's damage in the same batch as the discard cost.
  return previewDiscard(gs, actorIdx, action, (losses, player) => {
    losses.push({
      targetIdx: action.targetIdx,
      lostHp: action.lostHp ?? 3 + (player.damageBonus || 0),
      source: '追捕', order: losses.length,
    });
  });
}

export function chooseAiSameAbyssAction(gs, targetIdx, sourceIdx, options = {}) {
  if (!gs?.players?.[targetIdx] || gs.players[targetIdx].isDead) return null;
  const observation = createAiObservationState(gs, targetIdx);
  const required = getSameAbyssDiscardCount(gs, targetIdx, sourceIdx);
  const actions = orderedDiscardActions(observation, targetIdx, required, {
    sameAbyss: true,
    sameAbyssSourceIdx: sourceIdx,
  });
  if (!options.forceDiscard) actions.push({ type: 'hp', lostHp: 4, cardIds: [], cardIndices: [] });
  return chooseAiAction({
    state: observation, actorIdx: targetIdx, actions,
    simulate: (state, action) => simulateAiDiscardAction(state, targetIdx, action),
  });
}

export function getAiHandLimit(player) {
  return Math.max(0, (player?._nyaHandLimit ?? 4) - (player?.handLimitDecrease || 0));
}

export function chooseAiHandLimitDiscardIndex(gs, actorIdx) {
  const player = gs?.players?.[actorIdx];
  if (!player || player.isDead) return -1;
  const required = player.hand.length - getAiHandLimit(player);
  if (required <= 0) return -1;
  const observation = createAiObservationState(gs, actorIdx);
  const actions = orderedDiscardActions(observation, actorIdx, required);
  const chosen = chooseAiAction({
    state: observation, actorIdx, actions,
    simulate: (state, action) => simulateAiDiscardAction(state, actorIdx, action),
  });
  return chosen?.cardIndices?.[0] ?? -1;
}

export function chooseAiHuntDiscardIndex(gs, actorIdx, revealedCard, targetIdx, { allowAbandon = true } = {}) {
  const player = gs?.players?.[actorIdx];
  if (!player || player.isDead || !gs?.players?.[targetIdx] || gs.players[targetIdx].isDead) return -1;
  const observation = createAiObservationState(gs, actorIdx);
  const actions = player.hand.flatMap((card, index) => (
    cardsHuntMatch(card, revealedCard) ? [discardAction(player.hand, [index], {
      type: 'hunt', targetIdx, lostHp: 3 + (player.damageBonus || 0),
    })] : []
  ));
  if (allowAbandon) actions.push({ type: 'abandon', cardIds: [], cardIndices: [] });
  const chosen = chooseAiAction({
    state: observation, actorIdx, actions,
    simulate: (state, action) => simulateAiDiscardAction(state, actorIdx, action),
  });
  return chosen?.cardIndices?.[0] ?? -1;
}
