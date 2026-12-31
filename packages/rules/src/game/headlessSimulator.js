import { aiStep } from './aiTurn.js';
import { withRuleContext } from '../runtime.js';
import { resolveSameAbyssState, resumeSameAbyssContinuation } from './aiSameAbyss.js';
import { resolveAiPublicChoiceState } from './aiPublicChoiceResolution.js';
import { resolveAiGodChoiceState } from './aiDecisionState.js';
import { copyPlayers, isTsathogguaSlime, makeInspectionMeta } from './coreUtils.js';
import { VISUAL_EVENT } from './visualEvents.js';
import { processInspectionTargets } from './effectEngine.js';
import { deriveEffectDecisionState, hasEffectDecisionState } from './effectStatePatch.js';
import { settlePendingZoneIncome } from './zoneCardIncome.js';
import { initGame } from './setup.js';
import { aiDrawAndApply, checkWin, startNextTurn } from './aiTurnEngine.js';
import {
  ZHU_REVEAL_SOURCE,
  buildZhuRevealAbilityData,
  getZhuRevealDecision,
  getZhuTopGuard,
  removeZhuLightCard,
  requestZhuReveal,
} from './zhuPower.js';
import { buildTargetContinuationAbilityData, buildTargetContinuationState } from './targetContinuation.js';
import { hasGodPowerImmunity } from './godPowerImmunity.js';
import { buildTurnStartDrawReplayQueue } from './turnAnimState.js';
import {
  buildScopedAiActionReplayState,
  getAiActionSphinxResultEvent,
  scopeAiActionReplayMetadata,
} from './aiTurnPresentation.js';
import { resolveAiSlimeBalance as resolveHeadlessSlimeBalance, resolveAiEtherealize as resolveHeadlessEtherealize } from './aiReactions.js';

export { resolveHeadlessSlimeBalance, resolveHeadlessEtherealize };

export const HEADLESS_TURN_OPTIONS = Object.freeze({ allAi: true });

export function createSeededRandom(seed = 1) {
  let value = Number(seed) >>> 0;
  return () => {
    value = (value + 0x6D2B79F5) >>> 0;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function withRandomSource(random, callback) {
  return withRuleContext({ random }, callback);
}

export function createHeadlessGame({
  roleCounts = null,
  expansionKey = '地神的潜影',
} = {}) {
  const state = initGame(
    null,
    null,
    null,
    'auto',
    null,
    null,
    null,
    null,
    startNextTurn,
    expansionKey,
    {
      roleCounts,
      turnOptions: HEADLESS_TURN_OPTIONS,
    },
  );
  // All five seats are AI-controlled peers. Multiplayer-style win evaluation
  // avoids treating seat 0's death as the single-player-only "LOSE" result.
  return { ...state, _isMP: true, _headless: true };
}

export function continueHeadlessTurnStartDraw(gs) {
  if (!gs?.abilityData?.continueTurnStartDraw) return null;
  let P = copyPlayers(gs.players);
  let D = [...gs.deck];
  let Disc = [...gs.discard];
  let L = [...gs.log];
  const abilityData = gs.abilityData || {};
  const drawerIdx = Number.isInteger(abilityData._turnOwner) ? abilityData._turnOwner : gs.currentTurn;
  const extraDrawReady = !!abilityData._tsgExtraDrawReady;
  if (!extraDrawReady) {
    const drawer = P[drawerIdx];
    const slimeIdx = drawer
      && !drawer.isDead
      && drawer.godName === 'TSG'
      && (drawer.godLevel || 0) > 0
      && !hasGodPowerImmunity(drawer)
      ? (drawer.hand || []).findIndex(isTsathogguaSlime)
      : -1;
    if (slimeIdx >= 0) {
      drawer.hand.splice(slimeIdx, 1);
      return {
        ...gs,
        players: P,
        log: L,
        phase: 'AI_TURN',
        abilityData: {
          ...abilityData,
          _turnOwner: drawerIdx,
          fromTsathogguaSlime: true,
          continueTurnStartDraw: true,
          _tsgExtraDrawReady: true,
          pendingTsathogguaSlime: undefined,
          pendingTsathogguaSlimes: undefined,
        },
      };
    }
  }

  const continuingSlime = extraDrawReady;
  const zhuRequest = requestZhuReveal({ ...gs, players: P, deck: D, currentTurn: drawerIdx }, {
    deck: D,
    drawerIdx,
    source: continuingSlime ? ZHU_REVEAL_SOURCE.TSG_SLIME : ZHU_REVEAL_SOURCE.TURN_DRAW,
    continuation: continuingSlime
      ? { continueTurnStartDraw: true, extraDrawReady: true, turnOwner: drawerIdx }
      : null,
  });
  if (zhuRequest) {
    return {
      ...gs,
      players: P,
      deck: D,
      discard: Disc,
      log: L,
      currentTurn: drawerIdx,
      zhuLight: zhuRequest.zhuLight,
      phase: 'ZHU_HIDE_AI_DRAW',
      abilityData: buildZhuRevealAbilityData(zhuRequest, continuingSlime ? {
        fromTsathogguaSlime: true,
        continueTurnStartDraw: true,
        _tsgExtraDrawReady: true,
        _turnOwner: drawerIdx,
      } : {}),
    };
  }
  const res = aiDrawAndApply(drawerIdx, P, D, Disc, {
    ...gs,
    currentTurn: drawerIdx,
    deferAiGodChoice: true,
  });
  P = res.P;
  D = res.D;
  Disc = res.Disc;
  if (res.effectMsgs?.length) L.push(...res.effectMsgs);
  const continuationAbility = continuingSlime ? {
    fromTsathogguaSlime: true,
    continueTurnStartDraw: true,
    _turnOwner: drawerIdx,
  } : {};
  const base = {
    ...gs,
    ...(res.statePatch || {}),
    players: P,
    deck: D,
    discard: Disc,
    log: L,
    currentTurn: drawerIdx,
    _aiDrawnCard: res.drawnCard ?? null,
    _drawnCard: res.drawnCard ?? null,
    _discardedDrawnCard: !!res.discardedDrawnCard,
  };
  const pendingAiGodChoice = res.pendingAiGodChoice || res.statePatch?._pendingAiGodChoice || null;
  if (pendingAiGodChoice) {
    return {
      ...base,
      phase: 'AI_GOD_CHOICE',
      abilityData: { ...pendingAiGodChoice, ...continuationAbility },
    };
  }
  const win = hasEffectDecisionState(res.statePatch) ? null : checkWin(P, gs._isMP);
  if (win) return { ...base, phase: 'AI_TURN', abilityData: {}, gameOver: win };
  const decisionState = deriveEffectDecisionState(res.statePatch, { fallbackPhase: 'AI_TURN' });
  return {
    ...base,
    phase: decisionState.phase,
    abilityData: { ...decisionState.abilityData, ...continuationAbility },
  };
}

export function resolveHeadlessZhuDraw(gs) {
  if (!gs || gs.phase !== 'ZHU_HIDE_AI_DRAW') return null;
  const guard = gs.abilityData?.zhuGuard || getZhuTopGuard(gs, gs.deck);
  const card = guard?.card || gs.deck?.[0];
  if (!card) return null;
  const zhuDecision = getZhuRevealDecision(gs);
  const drawerIdx = zhuDecision?.drawerIdx ?? gs.abilityData?.drawerIdx ?? gs.currentTurn ?? 0;
  const nextZhuLight = removeZhuLightCard(gs.zhuLight, card);
  let P = copyPlayers(gs.players);
  let D = [...gs.deck];
  let Disc = [...gs.discard];
  const res = aiDrawAndApply(drawerIdx, P, D, Disc, {
    ...gs,
    zhuLight: nextZhuLight,
    _zhuBypassTopGuard: true,
    deferAiGodChoice: true,
  });
  P = res.P;
  D = res.D;
  Disc = res.Disc;
  const L = [...gs.log, ...(res.effectMsgs || [])];
  const pendingAiGodChoice = res.pendingAiGodChoice || res.statePatch?._pendingAiGodChoice || null;
  const decisionState = deriveEffectDecisionState(res.statePatch, { fallbackPhase: 'AI_TURN' });
  const continuation = zhuDecision?.continuation || {};
  const continuationAbility = zhuDecision?.source === ZHU_REVEAL_SOURCE.TSG_SLIME
    ? {
      fromTsathogguaSlime: true,
      continueTurnStartDraw: continuation.continueTurnStartDraw !== false,
      _turnOwner: continuation.turnOwner ?? drawerIdx,
    }
    : (zhuDecision?.source === ZHU_REVEAL_SOURCE.CTH_REST
      ? { fromRest: true, cthDrawsRemaining: Math.max(0, (continuation.remaining || 0) - 1) }
      : (zhuDecision?.source === ZHU_REVEAL_SOURCE.PROLIFERATING_Z
        ? { fromProliferatingZ: true }
        : {}));
  const win = hasEffectDecisionState(res.statePatch) ? null : checkWin(P, gs._isMP);
  return {
    ...gs,
    ...(res.statePatch || {}),
    players: P,
    deck: D,
    discard: Disc,
    log: L,
    zhuLight: nextZhuLight,
    phase: pendingAiGodChoice ? 'AI_GOD_CHOICE' : decisionState.phase,
    abilityData: { ...(pendingAiGodChoice || decisionState.abilityData), ...continuationAbility },
    drawReveal: null,
    selectedCard: null,
    _aiDrawnCard: res.drawnCard ?? null,
    _drawnCard: res.drawnCard ?? null,
    _discardedDrawnCard: !!res.discardedDrawnCard,
    ...(win ? { gameOver: win } : {}),
  };
}

export function resolveHeadlessSameAbyss(gs) {
  if (!gs || gs.phase !== 'SAME_ABYSS_SELECT') return null;
  return resolveSameAbyssState(gs);
}

export function advanceHeadlessGame(gs) {
  if (!gs) return { state: gs, status: 'terminal' };
  if (!gs.gameOver && ['ACTION', 'AI_TURN'].includes(gs.phase)
    && (gs.abilityData?.pendingSanInspection || gs.abilityData?.pendingInspectionContinuation)) {
    const abilityData = { ...gs.abilityData };
    const pending = abilityData.pendingSanInspection || abilityData.pendingInspectionContinuation;
    const targets = abilityData.pendingSanInspection ? [pending.targetIndex] : pending.targets;
    if (abilityData.pendingSanInspection) delete abilityData.pendingSanInspection;
    else delete abilityData.pendingInspectionContinuation;
    const result = processInspectionTargets(
      (targets || []).filter(index => gs.players[index] && !gs.players[index].isDead
        && gs.players[index].san > 0 && gs.players[index].san <= 6),
      pending.startIndex ?? gs.currentTurn, copyPlayers(gs.players), [...gs.deck], [...gs.discard], gs.log,
      makeInspectionMeta(gs),
    );
    const decision = deriveEffectDecisionState(result.inspectionMeta, { baseAbilityData: abilityData, fallbackPhase: 'AI_TURN' });
    return { state: { ...gs, ...result.inspectionMeta, players: result.P, deck: result.D, discard: result.Disc,
      log: result.log, phase: decision.phase, abilityData: decision.abilityData }, status: 'advanced' };
  }
  gs = resumeSameAbyssContinuation(gs);
  if (!gs.gameOver && ['ACTION', 'AI_TURN'].includes(gs.phase)
    && (gs._decisionContinuations?.length || gs.abilityData?.pendingGodChoice)) {
    return { state: buildTargetContinuationState({ baseState: gs, clearTurnAnim: false }), status: 'advanced' };
  }
  if (gs.abilityData?.pendingZoneIncome && (gs.gameOver || ['ACTION', 'AI_TURN'].includes(gs.phase))) {
    const players = copyPlayers(gs.players);
    const discard = [...gs.discard];
    settlePendingZoneIncome(players, discard, gs.abilityData.pendingZoneIncome);
    const abilityData = { ...gs.abilityData };
    delete abilityData.pendingZoneIncome;
    const state = { ...gs, players, discard, abilityData, gameOver: gs.gameOver || checkWin(players, gs._isMP) };
    return { state, status: state.gameOver ? 'terminal' : 'advanced' };
  }
  if (gs.gameOver) return { state: gs, status: 'terminal' };
  if (gs.phase === 'GOD_CHOICE') {
    gs = { ...gs, phase: 'AI_GOD_CHOICE', abilityData: {
      ...gs.abilityData, playerIndex: gs.abilityData?.playerIndex ?? gs.abilityData?.drawerIdx ?? gs.currentTurn,
    } };
  }
  if (['FIRST_COME_PICK_SELECT', 'TORTOISE_ORACLE_SELECT', 'DECIPHER_STONE_CARVING', 'CAVE_DUEL_SELECT_CARD', 'CAVE_DUEL_WAIT_REVEAL'].includes(gs.phase)) {
    return { state: resolveAiPublicChoiceState(gs), status: 'advanced' };
  }
  if (gs.abilityData?.continueTurnStartDraw && gs.phase === 'AI_TURN') {
    return { state: continueHeadlessTurnStartDraw(gs), status: 'advanced' };
  }
  if (gs.phase === 'AI_TURN') {
    return { state: aiStep(gs, HEADLESS_TURN_OPTIONS), status: 'advanced' };
  }
  if (gs.phase === 'AI_GOD_CHOICE') {
    const state = resolveAiGodChoiceState(gs);
    return state
      ? { state, status: 'advanced' }
      : { state: gs, status: 'unresolved', phase: gs.phase };
  }
  if (['DAMAGE_LINK_SELECT_TARGET', 'CAVE_DUEL_SELECT_TARGET', 'PEEK_HAND_SELECT_TARGET', 'ROSE_THORN_SELECT_TARGET'].includes(gs.phase)) {
    return { state: aiStep(gs, HEADLESS_TURN_OPTIONS), status: 'advanced' };
  }
  if (gs.phase === 'TSG_SLIME_BALANCE') {
    return { state: resolveHeadlessSlimeBalance(gs, false), status: 'advanced' };
  }
  if (gs.phase === 'ZHU_HIDE_AI_DRAW') {
    return { state: resolveHeadlessZhuDraw(gs), status: 'advanced' };
  }
  if (gs.phase === 'ETHEREALIZE_DECISION') {
    return { state: resolveHeadlessEtherealize(gs), status: 'advanced' };
  }
  if (gs.phase === 'SAME_ABYSS_SELECT') {
    return { state: resolveHeadlessSameAbyss(gs), status: 'advanced' };
  }
  if (gs.phase === 'ZONE_SWAP_SELECT_TARGET') {
    return {
      state: {
        ...gs,
        currentTurn: gs.abilityData?._turnOwner ?? gs.currentTurn,
        phase: 'AI_TURN',
        abilityData: buildTargetContinuationAbilityData(gs.abilityData),
      },
      status: 'advanced',
    };
  }
  return { state: gs, status: 'unresolved', phase: gs.phase };
}

function getHeadlessProgressKey(state) {
  return JSON.stringify({
    turn: state?.turn,
    currentTurn: state?.currentTurn,
    phase: state?.phase,
    gameOver: state?.gameOver,
    abilityData: state?.abilityData,
    skillUsed: state?.skillUsed,
    restUsed: state?.restUsed,
    multiplyUsed: state?.multiplyUsed,
    huntAbandoned: state?.huntAbandoned,
    deck: state?.deck?.length,
    discard: state?.discard?.length,
    log: state?.log?.length,
    players: state?.players?.map(player => ({
      hp: player.hp,
      san: player.san,
      dead: player.isDead,
      resting: player.isResting,
      hand: player.hand?.map(card => card?.id),
      god: player.godName,
      godLevel: player.godLevel,
      etherealizeStacks: player.etherealizeStacks,
    })),
  });
}

function describeHeadlessTransition(before, after) {
  const ignored = new Set([
    'players', 'deck', 'discard', 'log', '_visualEvents', '_statEvents',
    '_playersBeforeNextDraw', '_playersBeforeSkillAction', '_playersBeforeEndTurnReplay',
    '_playersBeforeThisDraw', '_preTurnPlayers',
  ]);
  const topLevelChanges = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])]
    .filter(key => !ignored.has(key) && JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]));
  const playerChanges = (after?.players || []).map((player, index) => {
    const previous = before?.players?.[index] || {};
    const keys = [...new Set([...Object.keys(previous), ...Object.keys(player || {})])]
      .filter(key => JSON.stringify(previous[key]) !== JSON.stringify(player?.[key]));
    return keys.length ? { index, keys } : null;
  }).filter(Boolean);
  return { topLevelChanges, playerChanges };
}

export function validateHeadlessPresentationTransition(before, after) {
  const beforeVisualEventIds = new Set(
    (Array.isArray(before?._visualEvents) ? before._visualEvents : [])
      .map(event => event?.id)
      .filter(Boolean),
  );
  const stagedEvents = (Array.isArray(after?._visualEvents) ? after._visualEvents : [])
    // A staged transaction remains on state while that AI performs its action.
    // Validate ownership only at the transition that introduced it; requiring
    // it to compile again on every later state would itself demand a replay.
    .filter(event => !!event?.turnStartStage && (!event?.id || !beforeVisualEventIds.has(event.id)));
  if (!stagedEvents.length) return [];
  const stagedStatSeqs = new Set(stagedEvents
    .flatMap(event => Array.isArray(event?.statEvents) ? event.statEvents : [])
    .map(event => event?.seq)
    .filter(seq => seq != null));
  const actionMetadata = scopeAiActionReplayMetadata(after);
  const nextTurnLine = after?._turnStartLogs?.[0];
  const nextTurnLogIndex = nextTurnLine && Array.isArray(after?.log)
    ? after.log.lastIndexOf(nextTurnLine)
    : -1;
  const actionLog = nextTurnLogIndex >= 0 ? after.log.slice(0, nextTurnLogIndex) : after?.log;
  const actionInspectionEvents = (Array.isArray(after?._visualEvents) ? after._visualEvents : [])
    .filter(event => event?.type === VISUAL_EVENT.INSPECTION)
    .filter(event => !((event?.beforeLog || []).some(line => line === nextTurnLine)));
  const scopedActionState = buildScopedAiActionReplayState({
    state: after,
    players: after?._playersBeforeNextDraw || after?.players,
    discard: after?._discardBeforeNextDraw || after?.discard,
    log: actionLog,
    inspectionEvents: actionInspectionEvents,
    metadata: actionMetadata,
  });
  const crossTurnActionIssues = (scopedActionState._statEvents || [])
    .filter(event => event?.seq != null && stagedStatSeqs.has(event.seq))
    .map(event => ({
      code: 'ACTION_REPLAY_OWNS_NEXT_TURN_STAT',
      statEvent: { seq: event.seq, type: event.type, target: event.target, logHint: event.logHint },
    }));
  const replay = buildTurnStartDrawReplayQueue({ oldGs: before, newGs: after });
  const visualEvents = Array.isArray(after?._visualEvents) ? after._visualEvents : [];
  const eventsById = new Map(visualEvents
    .filter(event => event?.id)
    .map(event => [event.id, event]));
  const segmentIssues = [];
  const validateSegment = (queue, expectedTurnStart, segment) => {
    (queue || []).forEach((step, stepIndex) => {
      const owner = step?.visualEventId ? eventsById.get(step.visualEventId) : null;
      if (!owner || !!owner.turnStartStage === expectedTurnStart) return;
      segmentIssues.push({
        code: 'VISUAL_EVENT_CROSSES_REPLAY_SEGMENT',
        segment,
        stepIndex,
        stepType: step?.type || 'UNKNOWN',
        visualEventId: step.visualEventId,
        ownerStage: owner.turnStartStage || 'action',
      });
    });
  };
  validateSegment(replay.queue, true, 'turnStart');
  const stagedSphinxEvents = stagedEvents.filter(event => event?.type === 'sphinxResult');
  const actionSphinxEvent = getAiActionSphinxResultEvent(after);
  stagedSphinxEvents.forEach(event => {
    const compiledCount = replay.queue.filter(step => step?.visualEventId === event.id).length;
    if (!compiledCount) {
      segmentIssues.push({
        code: 'TURN_START_SPHINX_NOT_COMPILED',
        visualEventId: event.id || null,
      });
    }
    if (actionSphinxEvent?.id === event.id) {
      segmentIssues.push({
        code: 'ACTION_REPLAY_OWNS_NEXT_TURN_SPHINX',
        visualEventId: event.id || null,
      });
    }
  });
  const statIdentity = event => event?.id || [event?.seq ?? '', event?.type ?? '', event?.target ?? ''].join(':');
  const ownedStatIds = expectedTurnStart => new Set(visualEvents
    .filter(event => !!event?.turnStartStage === expectedTurnStart)
    .flatMap(event => Array.isArray(event?.statEvents) ? event.statEvents : [])
    .map(statIdentity));
  const actionStatIds = ownedStatIds(false);
  const turnStartStatIds = ownedStatIds(true);
  for (const statEventId of actionStatIds) {
    if (!turnStartStatIds.has(statEventId)) continue;
    segmentIssues.push({ code: 'STAT_EVENT_HAS_MULTIPLE_REPLAY_OWNERS', statEventId });
  }
  const statEventKey = event => [
    event?.seq ?? '',
    event?.type ?? '',
    event?.target ?? '',
    event?.logHint ?? '',
  ].join(':');
  const stagedStatEventKeys = new Set(stagedEvents
    .flatMap(event => Array.isArray(event?.statEvents) ? event.statEvents : [])
    .map(statEventKey));
  const log = Array.isArray(after?.log) ? after.log : [];
  const turnStartLine = after?._turnStartLogs?.[0];
  const turnStartIndex = turnStartLine ? log.lastIndexOf(turnStartLine) : -1;
  const currentTurnLogSet = new Set(turnStartIndex >= 0 ? log.slice(turnStartIndex) : []);
  return [
    ...crossTurnActionIssues,
    ...segmentIssues,
    ...replay.queue.flatMap((step, stepIndex) => (
      Array.isArray(step?.statEvents) ? step.statEvents : []
    )
      .filter(event => (
        !stagedStatEventKeys.has(statEventKey(event))
        && (!event?.logHint || !currentTurnLogSet.has(event.logHint))
      ))
      .map(event => ({
        stepIndex,
        stepType: step?.type || 'UNKNOWN',
        visualEventId: step?.visualEventId || null,
        statEvent: {
          seq: event?.seq,
          type: event?.type,
          target: event?.target,
          logHint: event?.logHint,
        },
        queueTypes: replay.queue.map(queueStep => queueStep?.type || 'UNKNOWN'),
      }))),
  ];
}

export function runHeadlessGame({
  seed = 1,
  roleCounts = null,
  expansionKey = '地神的潜影',
  maxSteps = 10000,
} = {}) {
  return withRandomSource(createSeededRandom(seed), () => {
    let state = createHeadlessGame({ roleCounts, expansionKey });
    const phaseCounts = {};
    let sameTurnSteps = 0;
    const recentTransitions = [];
    for (let step = 0; step < maxSteps; step++) {
      phaseCounts[state.phase] = (phaseCounts[state.phase] || 0) + 1;
      if (state.gameOver) {
        return {
          status: 'complete',
          winner: state.gameOver.winner,
          steps: step,
          turns: state.turn || 0,
          state,
          phaseCounts,
        };
      }
      const result = advanceHeadlessGame(state);
      if (result.status === 'unresolved') {
        return {
          status: 'unresolved',
          unresolvedPhase: result.phase,
          steps: step,
          turns: state.turn || 0,
          state,
          phaseCounts,
        };
      }
      const presentationIssues = validateHeadlessPresentationTransition(state, result.state);
      if (presentationIssues.length) {
        return {
          status: 'presentation-invalid',
          presentationIssues,
          steps: step,
          turns: result.state?.turn || state.turn || 0,
          state: result.state,
          phaseCounts,
        };
      }
      if (getHeadlessProgressKey(result.state) === getHeadlessProgressKey(state)) {
        return {
          status: 'stalled',
          stalledPhase: state.phase,
          steps: step,
          turns: state.turn || 0,
          state,
          phaseCounts,
        };
      }
      recentTransitions.push(describeHeadlessTransition(state, result.state));
      if (recentTransitions.length > 10) recentTransitions.shift();
      sameTurnSteps = result.state?.turn === state?.turn ? sameTurnSteps + 1 : 0;
      if (sameTurnSteps > 200) {
        return {
          status: 'runaway',
          stalledPhase: result.state?.phase,
          steps: step,
          turns: result.state?.turn || 0,
          state: result.state,
          phaseCounts,
          recentTransitions,
        };
      }
      state = result.state;
    }
    return {
      status: 'timeout',
      steps: maxSteps,
      turns: state.turn || 0,
      state,
      phaseCounts,
    };
  });
}

export function simulateHeadlessGames({
  games = 100,
  seed = 1,
  roleCounts = null,
  expansionKey = '地神的潜影',
  maxSteps = 10000,
} = {}) {
  const results = [];
  const winners = {};
  const statuses = {};
  const unresolvedPhases = {};
  for (let gameIndex = 0; gameIndex < games; gameIndex++) {
    const result = runHeadlessGame({
      seed: seed + gameIndex,
      roleCounts,
      expansionKey,
      maxSteps,
    });
    results.push(result);
    statuses[result.status] = (statuses[result.status] || 0) + 1;
    if (result.winner) winners[result.winner] = (winners[result.winner] || 0) + 1;
    if (result.unresolvedPhase) {
      unresolvedPhases[result.unresolvedPhase] = (unresolvedPhases[result.unresolvedPhase] || 0) + 1;
    }
    if (result.stalledPhase) {
      unresolvedPhases[`STALLED:${result.stalledPhase}`] = (unresolvedPhases[`STALLED:${result.stalledPhase}`] || 0) + 1;
    }
  }
  return { games, seed, roleCounts, expansionKey, winners, statuses, unresolvedPhases, results };
}
