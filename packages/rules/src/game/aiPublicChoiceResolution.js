import { chooseAiPublicCardIndex, chooseAiTortoiseKey } from './aiPublicChoices.js';
import { getTortoiseSelectableKeys } from './publicCardRules.js';
import { chooseAiStoneCardIndex } from './aiStoneChoice.js';
import { getBestCaveDuelCardIndex, resolveCaveDuelState } from './aiCaveDuel.js';
import { finishPublicChoice, resolvePublicChoiceState as settle } from './publicChoiceResolution.js';
import { checkWin } from './victory.js';

export function resolvePublicChoiceState(state, choice, options) {
  return choice ? settle(state, choice, options) : resolveAiPublicChoiceState(state, options);
}

export function resolveAiPublicChoiceState(state, options) {
  const ad = state.abilityData || {};
  const cards = ad.revealedCards || [];
  const actorIdx = ad.playerIndex ?? state.currentTurn;
  if (state.phase === 'FIRST_COME_PICK_SELECT') {
    const picker = ad.pickOrder?.[ad.pickIndex || 0];
    const cardIndex = picker == null || !cards.length ? null
      : chooseAiPublicCardIndex({ state, actorIdx: picker, cards });
    return settle(state, { cardIndex }, options);
  }
  if (state.phase === 'TORTOISE_ORACLE_SELECT') {
    const selectableKeys = ad.selectableKeys ?? getTortoiseSelectableKeys(state.players[actorIdx]?.hand);
    const key = chooseAiTortoiseKey({ state, actorIdx, revealedCards: cards, selectableKeys });
    if (key == null) return finishPublicChoice(structuredClone(state), ad);
    return settle({ ...state, abilityData: { ...ad, selectableKeys } }, { key }, options);
  }
  if (state.phase === 'DECIPHER_STONE_CARVING') {
    const handIndex = cards.length ? chooseAiStoneCardIndex({ state, actorIdx, cards }) : null;
    const topIndices = cards.flatMap((_, i) => i === handIndex ? [] : [i]).reverse();
    return settle(state, { handIndex, topIndices, bottomIndices: [] }, options);
  }
  if (['CAVE_DUEL_SELECT_CARD', 'CAVE_DUEL_WAIT_REVEAL'].includes(state.phase)) {
    return simulateDuel(structuredClone(state));
  }
  return null;
}

// Live games submit each sealed choice independently through caveDuel.commit.
function simulateDuel(next) {
  const ad = next.abilityData || {};
  for (const [side, actorIdx, opponentIdx] of [
    ['source', ad.caveDuelSource, ad.caveDuelTarget],
    ['target', ad.caveDuelTarget, ad.caveDuelSource],
  ]) {
    if (ad[`${side}Card`]) continue;
    const hand = next.players[actorIdx]?.hand || [];
    const index = getBestCaveDuelCardIndex(hand, { state: next, actorIdx, opponentIdx });
    if (index < 0) return finishPublicChoice(next, ad);
    ad[`${side}CardIndex`] = index;
    ad[`${side}Card`] = hand[index];
  }
  const result = resolveCaveDuelState(next.players, ad.caveDuelSource, ad.caveDuelTarget,
    ad.sourceCardIndex, ad.targetCardIndex, ad.sourceCard, ad.targetCard, next).nextGs;
  if (next._headless && result.phase === 'ACTION') result.phase = 'AI_TURN';
  const win = checkWin(result.players, result._isMP);
  return win ? { ...result, gameOver: win } : result;
}
