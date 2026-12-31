import { ruleRandom } from '../runtime.js';
import { applyFx as settleEffect } from './effectEngine.js';
import { chooseAiStoneCardIndex } from './aiStoneChoice.js';
import { chooseAiTortoiseKey } from './aiPublicChoices.js';
import { resolveSameAbyssState } from './aiSameAbyss.js';

export * from './effectEngine.js';

// These callbacks are only supplied by the legacy synchronous controller.
// A local human draw could also prompt another seat to pay Same Abyss.
export const otherSeatDecisions = Object.freeze({
  sameAbyss: target => target === 0 ? null : resolveSameAbyssState,
});

export const effectDecisions = Object.freeze({
  sameAbyss: () => resolveSameAbyssState,
  stone(options) {
    const chosenIndex = chooseAiStoneCardIndex(options);
    const remaining = options.cards.filter(card => card.id !== options.cards[chosenIndex].id);
    const mid = Math.ceil(remaining.length / 2);
    return { chosenIndex, topCards: remaining.slice(0, mid), bottomCards: remaining.slice(mid) };
  },
  tortoise: chooseAiTortoiseKey,
  torchDiscard: hand => 0 | ruleRandom() * hand.length,
  graveDig: candidates => candidates.at(-1),
  buryAlive: () => 0,
  sphinx: () => ruleRandom() < 0.5,
  revealFire: cards => cards[Math.floor(ruleRandom() * cards.length)],
});

export function applyFx(card, ci, ti, ps, deck, disc, gs, avoidNegative, avoidFor, isAI = false) {
  return settleEffect(card, ci, ti, ps, deck, disc, gs, avoidNegative, avoidFor,
    isAI ? effectDecisions : otherSeatDecisions);
}
