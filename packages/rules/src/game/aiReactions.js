import { resolveEtherealize, resolveSlimeBalance } from './reactionResolution.js';
import { strongestRedirectTarget as chooseAiEtherealizeRedirectTarget } from './redirectTargets.js';

export { chooseAiEtherealizeRedirectTarget };

export function shouldAiUseEtherealize({ player, lostHp = 0, lostSan = 0 } = {}) {
  if (!player || player.isDead || !((player.etherealizeStacks || 0) > 0)) return false;
  if (!(lostHp > 0) && !(lostSan > 0)) return false;
  return true;
}

export function resolveAiSlimeBalance(gs, useSlime = false, options) {
  return resolveSlimeBalance(gs, useSlime, { fallbackPhase: 'AI_TURN', ...options });
}

export function resolveAiEtherealize(gs, decision, options) {
  if (gs?.phase !== 'ETHEREALIZE_DECISION') return null;
  if (!decision) {
    const ad = gs.abilityData || {};
    const useEtherealize = shouldAiUseEtherealize({
      player: gs.players[ad.targetIdx], lostHp: ad.lostHp || 0, lostSan: ad.lostSan || 0,
    });
    decision = { useEtherealize, redirectTargetIdx: useEtherealize
      ? chooseAiEtherealizeRedirectTarget(gs.players, ad.adjacentTargets || []) : null };
  }
  return resolveEtherealize(gs, decision, { fallbackPhase: 'AI_TURN', ...options });
}

export function chooseAiReactionIntent(view) {
  const action = view.decision.actions[0];
  if (!action) return null;
  if (action.type === 'slime.answer') return { type: action.type, payload: { use: false } };
  if (action.type === 'etherealize.answer') return { type: action.type, payload: {
    use: action.choices.includes(true) && shouldAiUseEtherealize({ player: view.players[view.viewerSeat],
      lostHp: action.lostHp || 0, lostSan: action.lostSan || 0 }),
  } };
  if (action.type === 'etherealize.redirect') return { type: action.type, payload: {
    targetSeat: chooseAiEtherealizeRedirectTarget(view.players, action.targets),
  } };
  return null;
}
