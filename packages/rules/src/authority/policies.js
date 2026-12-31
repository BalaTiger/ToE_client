export { chooseTimeoutIntent } from './timeouts.js';
export { chooseAiIntent } from './roleStrategy.js';

// Reconstruct only an information set from the wire view. Unknown deck/hand
// slots contain no face, canonical id or order information. Policy helpers
// cannot reach the match record through this object.
export function observationFromView(view) {
  const unknowns = count => Array.from({ length: count }, (_item, index) => ({ id: `unknown:${index}`, _aiUnknown: true }));
  return { _intentEngine: true, _informationSetModel: true, _isMP: true, currentTurn: view.currentSeat, phase: view.phase, turn: view.turn,
    skillUsed: view.turnFlags?.skillUsed, restUsed: view.turnFlags?.restUsed, multiplyUsed: view.turnFlags?.multiplyUsed,
    huntAbandoned: view.turnFlags?.abandonedTargets || [],
    players: view.players.map(player => ({ ...player, id: player.seat,
      hand: player.hand ? structuredClone(player.hand) : [...structuredClone(player.publicTokens || []),
        ...unknowns(Math.max(0, player.handCount - (player.publicTokens?.length || 0)))], peekMemories: {} })),
    deck: unknowns(view.deckCount), inspectionDeck: unknowns(view.inspectionDeckCount),
    discard: structuredClone(view.discard), inspectionDiscard: structuredClone(view.inspectionDiscard), log: [], abilityData: {} };
}
