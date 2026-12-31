export function strongestRedirectTarget(players = [], candidateIndices = []) {
  const candidates = candidateIndices
    .filter(i => players?.[i] && !players[i].isDead)
    .map(i => ({ idx: i, player: players[i] }));
  if (!candidates.length) return null;
  candidates.sort((a, b) => (
    ((b.player.hp || 0) + (b.player.san || 0)) -
    ((a.player.hp || 0) + (a.player.san || 0))
  ) || ((b.player.hp || 0) - (a.player.hp || 0)) || (a.idx - b.idx));
  return candidates[0].idx;
}
