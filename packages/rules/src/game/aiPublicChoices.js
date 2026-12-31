import { chooseAiAction, createAiObservationState } from './aiPolicy.js';
import { applyPublicCardGain as simulateAiPublicCardGain, getTortoiseSelectableKeys, matchesTortoiseKey } from './publicCardRules.js';

export { simulateAiPublicCardGain, getTortoiseSelectableKeys, matchesTortoiseKey };

export function chooseAiPublicCardIndex({
  state,
  actorIdx,
  cards = [],
  simulateGain,
}) {
  if (!state?.players?.[actorIdx] || !cards.length) return -1;
  const observation = createAiObservationState(state, actorIdx);
  const action = chooseAiAction({
    state: observation,
    actorIdx,
    actions: cards.map((card, cardIndex) => ({ card, cardIndex })),
    simulate: (snapshot, candidate) => simulateGain
      ? simulateGain(snapshot, candidate)
      : simulateAiPublicCardGain(snapshot, actorIdx, candidate.card),
    allowTreasureDeclaration: true,
  });
  return action?.cardIndex ?? -1;
}

export function chooseAiTortoiseKey({
  state,
  actorIdx,
  revealedCards = [],
  selectableKeys = getTortoiseSelectableKeys(state?.players?.[actorIdx]?.hand),
}) {
  if (!state?.players?.[actorIdx]) return null;
  const actions = [...new Set(selectableKeys.map(String))]
    .filter(key => /^[A-Z]$|^\d$/.test(key))
    .map(key => ({ key }));
  return chooseAiAction({
    state: createAiObservationState(state, actorIdx),
    actorIdx,
    actions,
    simulate: (snapshot, { key }) => {
      const matched = revealedCards.filter(card => matchesTortoiseKey(card, key));
      const remaining = revealedCards.filter(card => !matchesTortoiseKey(card, key));
      snapshot.discard = [...(snapshot.discard || []), ...remaining];
      return simulateAiPublicCardGain(snapshot, actorIdx, matched);
    },
    allowTreasureDeclaration: true,
  })?.key ?? null;
}
