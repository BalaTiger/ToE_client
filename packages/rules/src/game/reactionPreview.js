import { scorePreviewOutcome, compareOutcomeScores, rankPreviewOutcomes } from './outcomePreview.js';
import { resolveEtherealize, resolveSlimeBalance } from './reactionResolution.js';

const REACTION_PHASES = new Set(['ETHEREALIZE_DECISION', 'TSG_SLIME_BALANCE']);
export const isReactionPhase = phase => REACTION_PHASES.has(phase);

export function deferredContinuations(state) {
  const data = state?.abilityData || {};
  const result = [...(state?._aiDeferredContinuations || [])];
  if (data.continueTurnStartDraw || data.fromTsathogguaSlime || data._tsgExtraDrawReady) result.push('turnStartDraw');
  if ((data.cthDrawsRemaining || 0) > 0) result.push('cthRestDraw');
  if (data.fromEndTurnReplay) result.push('endTurnReplay');
  if (data.pendingGodChoice) result.push('godChoice');
  if (data._pendingTurnStartPoison || data._pendingTurnStartLinkHeals?.length || data._pendingTurnStartEventIds?.length) result.push('turnStartEvents');
  if (data.pendingTsathogguaSlime || data.pendingTsathogguaSlimes?.length) result.push('slimeContinuation');
  if (state?._decisionContinuations?.length) result.push('decisionContinuation');
  if (state?.proliferatingZQueue?.length) result.push('proliferatingZDraw');
  for (const queued of data.pendingSlimeBalanceDecisions || []) {
    result.push(...deferredContinuations({ abilityData: queued }));
  }
  return [...new Set(result)];
}
function reactionActions(state) {
  const ad = state.abilityData || {};
  if (state.phase === 'TSG_SLIME_BALANCE') return [{ useSlime: false }, { useSlime: true }];
  if (state.phase !== 'ETHEREALIZE_DECISION') return [];
  const actions = [{ useEtherealize: false }];
  if ((state.players[ad.targetIdx]?.etherealizeStacks || 0) > 0) {
    for (const idx of ad.adjacentTargets || []) {
      if (state.players[idx] && !state.players[idx].isDead) actions.push({ useEtherealize: true, redirectTargetIdx: idx });
    }
  }
  return actions;
}

function applyReaction(state, action) {
  const beforeInspection = state._inspectionSeq || 0;
  const beforeLogCount = state.log?.length || 0;
  const clean = { ...state, _aiPreviewIncomplete: false, _aiPendingResolution: null, _aiUnresolvedRisk: 0,
    _aiDeferredContinuations: deferredContinuations(state) };
  const next = state.phase === 'ETHEREALIZE_DECISION'
    ? resolveEtherealize(clean, action, { fallbackPhase: 'AI_TURN' })
    : resolveSlimeBalance(clean, action.useSlime, { fallbackPhase: 'AI_TURN' });
  if (!next) return { ...state, _aiPreviewIncomplete: true };
  const unknownImmortalReveal = (state._aiUnknownDeck || state.deckCount > (state.deck?.length || 0)) && (
    next.players?.some(player => player?._vritraImmortalReveal)
    || next._visualEvents?.some(event => event?.type === 'vritraImmortalReveal')
    || next._statEvents?.some(event => event?.vritraImmortalReveal)
    || next.log?.slice(beforeLogCount).some(message => message.includes('【不灭之躯】'))
  );
  if ((next._inspectionSeq || 0) !== beforeInspection || unknownImmortalReveal) {
    next._aiPreviewIncomplete = true;
    next._aiUnresolvedRisk = 1;
    // Hidden-deck immortality and sampled inspections are not proof of a
    // terminal outcome, including gameOver emitted by the live resolver.
    next.gameOver = null;
  }
  if (!REACTION_PHASES.has(next.phase) && !next.gameOver && (
    next.abilityData?.pendingSanInspection || next.abilityData?.pendingInspectionContinuation
    || next._aiDeferredContinuations?.length
  )) {
    next._aiPreviewIncomplete = true;
    next._aiPendingResolution = 'reactionContinuation';
    next._aiUnresolvedRisk = Math.max(1, next._aiUnresolvedRisk || 0);
  }
  return next;
}

export function rankReactions(state, observerIdx, budget) {
  const owner = state.abilityData?.targetIdx;
  if (owner == null || !state.players[owner]) return [];
  const knownRole = !!state.players[owner].role;
  const ranked = rankPreviewOutcomes({
    state, actorIdx: knownRole ? owner : observerIdx,
    actions: reactionActions(state),
    simulate: (snapshot, action) => {
      if (--budget.nodes < 0) return { ...snapshot, _aiPreviewIncomplete: true, _aiUnresolvedRisk: 1 };
      const next = applyReaction(snapshot, action);
      if (!REACTION_PHASES.has(next.phase) || next._aiPreviewIncomplete) return next;
      return rankReactions(next, observerIdx, budget)[0]?.outcome
        || { ...next, _aiPreviewIncomplete: true, _aiUnresolvedRisk: 1 };
    },
  });
  // Unknown allegiances cannot be read from authoritative player objects.
  // A robust preview considers their least favorable legal response.
  if (!knownRole) ranked.sort((a, b) => compareOutcomeScores(
    scorePreviewOutcome(a.outcome, observerIdx), scorePreviewOutcome(b.outcome, observerIdx),
  ));
  return ranked;
}

export function previewReactions(state, observerIdx, { maxNodes = 64 } = {}) {
  if (!REACTION_PHASES.has(state?.phase)) return state;
  return rankReactions(state, observerIdx, { nodes: maxNodes })[0]?.outcome
    || { ...state, _aiPreviewIncomplete: true, _aiUnresolvedRisk: 1 };
}
