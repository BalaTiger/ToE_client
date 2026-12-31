import {
  appendConfirmedChainLoss,
  buildEtherealizeRedirectChainLoss,
  collectEtherealizeChainSettleLosses,
  getNextEtherealizeChainDecision,
} from './etherealize.js';
import {
  buildTsathogguaSlimeBalanceDecision,
  copyPlayers,
  isTsathogguaSlime,
  killPlayerState,
  tryVritraImmortal,
  makeInspectionMeta,
} from './coreUtils.js';
import { createTsathogguaSlimePopEvent, createCardEffectEvent } from './visualEvents.js';
import { applyInspectionForSanLoss, resolvePendingDamageLinkBreak, submitLossEvents } from './effectEngine.js';
import { buildStatChangeStatePatch } from './statChangeEngine.js';
import { buildStatEvents } from './statEvents.js';
import { deriveEffectDecisionState, hasEffectDecisionState } from './effectStatePatch.js';
import { applySanLossToPlayerWithInspection, checkWin } from './turnEngine.js';
import { buildTargetContinuationAbilityData } from './targetContinuation.js';

export function resolveSlimeBalance(gs, useSlime, { fallbackPhase = 'ACTION' } = {}) {
  const abilityData = gs?.abilityData || {};
  const targetIdx = abilityData.targetIdx;
  if (!gs || gs.phase !== 'TSG_SLIME_BALANCE' || targetIdx == null || !gs.players?.[targetIdx]) return null;
  let P = copyPlayers(gs.players);
  let D = [...(gs.deck || [])];
  let Disc = [...(gs.discard || [])];
  let L = [...(gs.log || [])];
  const target = P[targetIdx];

  if (useSlime) {
    const slimeIdx = (target.hand || []).findIndex(card => card?.isTsathogguaSlime);
    if (slimeIdx >= 0) {
      const [poppedCard] = target.hand.splice(slimeIdx, 1);
      const fromHp = target.hp, fromSan = target.san;
      const total = Math.max(0, Math.min(20, (abilityData.afterHp ?? target.hp) + (abilityData.afterSan ?? target.san)));
      target.hp = Math.max(0, Math.min(10, Math.ceil(total / 2)));
      target.san = Math.max(0, Math.min(10, Math.floor(total / 2)));
      if (gs._intentEngine) {
        const pop = createTsathogguaSlimePopEvent({ playerIdx: targetIdx, cards: [poppedCard] });
        gs = { ...gs, _visualEvents: [...(gs._visualEvents || []), { ...pop,
          statPresentation: { fromHp, fromSan, hp: target.hp, san: target.san },
          presentationStatBoundarySeq: gs._statEventSeq || 0,
          presentationAfterStatIds: (gs._statEvents || []).map(event => event.id).filter(Boolean),
        }] };
      }
      L.push(`【撒托古亚的赐福黏液】${target.name} 牺牲黏液，将HP/SAN平分为 ${target.hp}/${target.san}`);
    }
  } else {
    L.push(`【撒托古亚的赐福黏液】${target.name} 没有牺牲黏液`);
  }

  const beforeLinkPlayers = copyPlayers(P), beforeLinkDiscard = [...Disc], linkLogs = [];
  const linkReaction = resolvePendingDamageLinkBreak(
    P, targetIdx, Disc, linkLogs, abilityData._turnOwner ?? gs.currentTurn, D,
    buildTargetContinuationAbilityData(abilityData),
  );
  L.push(...linkLogs);
  const linkSeq = (gs._statEventSeq || 0) + 1;
  gs = { ...gs, ...buildStatChangeStatePatch(gs, {
    statEvents: buildStatEvents(beforeLinkPlayers, P, linkLogs, { reason: '绳索断裂', seq: linkSeq,
      discardBefore: beforeLinkDiscard, discardAfter: Disc }), statEventSeq: linkSeq, logs: linkLogs,
  }) };
  if (linkReaction.etherealizeDecision) {
    return {
      ...gs,
      players: P,
      deck: D,
      discard: Disc,
      log: L,
      phase: 'ETHEREALIZE_DECISION',
      abilityData: linkReaction.etherealizeDecision,
    };
  }
  if (linkReaction.applied) {
    const chainedSlimeDecision = buildTsathogguaSlimeBalanceDecision(linkReaction.beforePlayers, P, {
      ...buildTargetContinuationAbilityData(abilityData),
      _turnOwner: abilityData._turnOwner ?? gs.currentTurn,
      pendingSanInspection: abilityData.pendingSanInspection,
    });
    if (chainedSlimeDecision) {
      return {
        ...gs,
        players: P,
        deck: D,
        discard: Disc,
        log: L,
        phase: 'TSG_SLIME_BALANCE',
        abilityData: chainedSlimeDecision,
      };
    }
  }
  const queuedSlimeDecisions = abilityData.pendingSlimeBalanceDecisions || [];
  if (queuedSlimeDecisions.length) {
    const [nextSlimeDecision, ...remainingSlimeDecisions] = queuedSlimeDecisions;
    const queuedContinuation = buildTargetContinuationAbilityData(abilityData);
    delete queuedContinuation.pendingSlimeBalanceDecisions;
    return {
      ...gs,
      players: P,
      deck: D,
      discard: Disc,
      log: L,
      phase: 'TSG_SLIME_BALANCE',
      abilityData: {
        ...queuedContinuation,
        ...nextSlimeDecision,
        ...(remainingSlimeDecisions.length ? { pendingSlimeBalanceDecisions: remainingSlimeDecisions } : {}),
      },
    };
  }

  let inspectionPatch = {};
  let win = checkWin(P, gs._isMP);
  const pendingSanInspection = abilityData.pendingSanInspection;
  if (!win && pendingSanInspection && P[targetIdx] && !P[targetIdx].isDead) {
    const inspectionMeta = makeInspectionMeta({ ...gs, players: P, deck: D, discard: Disc, log: L });
    const processed = applyInspectionForSanLoss(
      pendingSanInspection.targetIndex ?? targetIdx,
      P[pendingSanInspection.targetIndex ?? targetIdx]?.san,
      pendingSanInspection.startIndex ?? (abilityData._turnOwner ?? gs.currentTurn),
      P,
      D,
      Disc,
      L,
      inspectionMeta,
    );
    P = processed.P;
    D = processed.D;
    Disc = processed.Disc;
    L = processed.log;
    inspectionPatch = processed.inspectionMeta || {};
    if (hasEffectDecisionState(inspectionPatch)) {
      const decision = deriveEffectDecisionState(inspectionPatch);
      return { ...gs, ...inspectionPatch, players: P, deck: D, discard: Disc, log: L,
        phase: decision.phase, abilityData: {
          ...buildTargetContinuationAbilityData({ ...abilityData, pendingSanInspection: null }),
          ...decision.abilityData,
        } };
    }
    win = checkWin(P, gs._isMP);
  }
  if (!win) P.forEach((player, idx) => {
    if (player && !player.isDead && player.hp <= 0) {
      if (!tryVritraImmortal(P, idx, abilityData._turnOwner ?? gs.currentTurn, D, Disc, L)) killPlayerState(P, idx, Disc, L);
    }
  });
  win ||= checkWin(P, gs._isMP);

  const turnOwner = abilityData._turnOwner ?? gs.currentTurn;
  return {
    ...gs,
    ...inspectionPatch,
    players: P,
    deck: D,
    discard: Disc,
    log: L,
    currentTurn: turnOwner,
    phase: fallbackPhase,
    abilityData: buildTargetContinuationAbilityData({ ...abilityData, pendingSanInspection: null }),
    ...(win ? { gameOver: win } : {}),
  };
}

function applyConfirmedLoss(gs, loss, state) {
  let { P, D, Disc, L, inspectionMeta } = state;
  const turnOwner = gs.abilityData?._turnOwner ?? gs.currentTurn;
  if ((loss.lostHp || 0) > 0) {
    const message = `${P[loss.targetIdx]?.name} 失去 ${loss.lostHp} HP`;
    const damage = submitLossEvents({ players: P, deck: D, discard: Disc, log: L,
      currentTurn: turnOwner, events: [{ ...loss, lostSan: 0 }], skipEtherealize: true, deferPostDamageDecisions: true,
      statEventSeq: (inspectionMeta._statEventSeq || 0) + 1, statEventLogs: [message],
    });
    L.push(message);
    inspectionMeta = { ...inspectionMeta, ...buildStatChangeStatePatch(inspectionMeta, damage) };
  }
  if ((loss.lostSan || 0) > 0 && P[loss.targetIdx] && !P[loss.targetIdx].isDead) {
    const processed = applySanLossToPlayerWithInspection(
      loss.targetIdx,
      loss.lostSan,
      turnOwner,
      P,
      D,
      Disc,
      L,
      inspectionMeta,
      loss.source || '伤害结算',
      { skipEtherealize: true },
    );
    P = processed.P;
    D = processed.D;
    Disc = processed.Disc;
    L = processed.L;
    inspectionMeta = processed.inspectionMeta;
  }
  return { P, D, Disc, L, inspectionMeta };
}

export function resolveEtherealize(gs, decision, { fallbackPhase = 'ACTION' } = {}) {
  if (!gs || gs.phase !== 'ETHEREALIZE_DECISION') return null;
  let P = copyPlayers(gs.players);
  let abilityData = { ...(gs.abilityData || {}) };
  const sourceIdx = abilityData.targetIdx;
  const source = P[sourceIdx];
  const useEtherealize = !!decision.useEtherealize;
  let finalTargetIdx = sourceIdx;
  let recursionLoss = null;
  if (useEtherealize) {
    const redirectTargetIdx = decision.redirectTargetIdx;
    if (redirectTargetIdx != null) {
      const stacksBefore = source.etherealizeStacks || 0;
      source.etherealizeStacks = Math.max(0, (source.etherealizeStacks || 0) - 1);
      if (gs._intentEngine && source.etherealizeStacks < stacksBefore) {
        const consume = createCardEffectEvent({ effectKey: 'etherealizeConsumed', actorIdx: sourceIdx,
          payload: { targetSeat: redirectTargetIdx, lostHp: abilityData.lostHp || 0, lostSan: abilityData.lostSan || 0,
            stacksBefore, stacksAfter: source.etherealizeStacks } });
        gs = { ...gs, _visualEvents: [...(gs._visualEvents || []), { ...consume,
          presentationStatBoundarySeq: gs._statEventSeq || 0,
        }] };
      }
      finalTargetIdx = redirectTargetIdx;
      recursionLoss = buildEtherealizeRedirectChainLoss({
        players: P,
        sourceIdx,
        redirectTargetIdx,
        lostHp: abilityData.lostHp || 0,
        lostSan: abilityData.lostSan || 0,
        currentTurn: gs.currentTurn,
        order: abilityData.order,
      });
    }
  }
  abilityData = recursionLoss
    ? {
      ...abilityData,
      pendingLosses: [...(abilityData.pendingLosses || []), recursionLoss],
    }
    : appendConfirmedChainLoss(abilityData, {
      targetIdx: finalTargetIdx,
      lostHp: abilityData.lostHp || 0,
      lostSan: abilityData.lostSan || 0,
      source: useEtherealize ? '半物质化' : (abilityData.source || '伤害'),
      order: abilityData.order,
    });

  const nextDecision = getNextEtherealizeChainDecision(
    abilityData,
    P,
    abilityData.pendingIndex ?? 0,
  );
  if (nextDecision) {
    return { ...gs, players: P, phase: 'ETHEREALIZE_DECISION', abilityData: nextDecision };
  }

  const beforeSettlePlayers = copyPlayers(P);
  let state = {
    P,
    D: [...gs.deck],
    Disc: [...gs.discard],
    L: [...gs.log],
    inspectionMeta: makeInspectionMeta(gs),
  };
  collectEtherealizeChainSettleLosses(abilityData)
    .forEach(loss => { state = applyConfirmedLoss(gs, loss, state); });
  const turnOwner = abilityData._turnOwner ?? gs.currentTurn;
  const pendingLinkTarget = state.P.findIndex(player => (
    player?._pendingDamageLinkBreak && !(player.hand || []).some(isTsathogguaSlime)
  ));
  if (pendingLinkTarget >= 0) {
    const beforeLinkPlayers = copyPlayers(state.P), beforeLinkDiscard = [...state.Disc], linkLogs = [];
    const linkReaction = resolvePendingDamageLinkBreak(
      state.P,
      pendingLinkTarget,
      state.Disc,
      linkLogs,
      turnOwner,
      state.D,
      buildTargetContinuationAbilityData(abilityData),
    );
    state.L.push(...linkLogs);
    const linkSeq = (state.inspectionMeta._statEventSeq || 0) + 1;
    state.inspectionMeta = { ...state.inspectionMeta, ...buildStatChangeStatePatch(state.inspectionMeta, {
      statEvents: buildStatEvents(beforeLinkPlayers, state.P, linkLogs, { reason: '绳索断裂', seq: linkSeq,
        discardBefore: beforeLinkDiscard, discardAfter: state.Disc }), statEventSeq: linkSeq, logs: linkLogs,
    }) };
    if (linkReaction.etherealizeDecision) {
      return {
        ...gs,
        ...state.inspectionMeta,
        players: state.P,
        deck: state.D,
        discard: state.Disc,
        log: state.L,
        phase: 'ETHEREALIZE_DECISION',
        abilityData: linkReaction.etherealizeDecision,
      };
    }
  }
  const slimeDecision = buildTsathogguaSlimeBalanceDecision(beforeSettlePlayers, state.P, {
    ...buildTargetContinuationAbilityData(abilityData),
    _turnOwner: turnOwner,
  });
  const inspectionDecision = hasEffectDecisionState(state.inspectionMeta)
    ? deriveEffectDecisionState(state.inspectionMeta) : null;
  const win = slimeDecision || inspectionDecision ? null : checkWin(state.P, gs._isMP);
  return {
    ...gs,
    ...(state.inspectionMeta || {}),
    players: state.P,
    deck: state.D,
    discard: state.Disc,
    log: state.L,
    currentTurn: turnOwner,
    phase: inspectionDecision?.phase || (slimeDecision ? 'TSG_SLIME_BALANCE' : fallbackPhase),
    abilityData: inspectionDecision
      ? { ...buildTargetContinuationAbilityData(abilityData), ...inspectionDecision.abilityData }
      : slimeDecision
      ? { ...buildTargetContinuationAbilityData(abilityData), ...slimeDecision }
      : buildTargetContinuationAbilityData(abilityData),
    ...(win ? { gameOver: win } : {}),
  };
}
