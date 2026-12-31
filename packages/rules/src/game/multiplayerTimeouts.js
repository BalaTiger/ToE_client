import { applyFx } from './effectEngine.js';
import { cardLogText, copyPlayers } from './coreUtils.js';
import { playerDrawCard } from './turnEngine.js';
import { applyZoneCardIncome } from './zoneCardIncome.js';
import { deriveEffectDecisionState } from './effectStatePatch.js';
import {
  ZHU_REVEAL_SOURCE,
  buildZhuRevealAbilityData,
  requestZhuReveal,
} from './zhuPower.js';

export function resolveMpTimeoutToAction(gs, decisions = null) {
  const phase = gs?.phase;
  if (phase === 'ACTION' || phase === 'DISCARD_PHASE') return gs;

  if (phase === 'DRAW_REVEAL') {
    const dr = gs.drawReveal;
    if (!dr?.card) return { ...gs, phase: 'ACTION', drawReveal: null };
    if (dr.needsDecision) {
      if (dr.forcedKeep) {
        let P = copyPlayers(gs.players);
        let D = [...gs.deck];
        let Disc = [...gs.discard];
        const drawerIdx = dr.drawerIdx ?? 0;
        const res = applyFx(dr.card, drawerIdx, null, P, D, Disc, gs, false, [], decisions);
        P = res.P;
        D = res.D;
        Disc = res.Disc;
        const statePatch = applyZoneCardIncome({
          players: P, discard: Disc, card: dr.card, drawerIdx,
          statePatch: res.statePatch || {},
        });
        const decision = deriveEffectDecisionState(statePatch, { turnOwner: gs.currentTurn });
        return {
          ...gs,
          players: P,
          deck: D,
          discard: Disc,
          log: [
            ...gs.log,
            `(超时) ${dr.drawerName || '该玩家'}被迫收入 ${cardLogText(dr.card, { alwaysShowName: true })}`,
            ...res.msgs,
          ],
          drawReveal: null,
          ...statePatch,
          phase: decision.phase,
          abilityData: decision.abilityData,
        };
      }
      return {
        ...gs,
        discard: [...gs.discard, dr.card],
        log: [...gs.log, `(超时) ${dr.drawerName || '该玩家'}弃置了 ${cardLogText(dr.card, { alwaysShowName: true })}`],
        phase: 'ACTION',
        drawReveal: null,
        abilityData: {},
      };
    }
    return { ...gs, phase: 'ACTION', drawReveal: null };
  }

  if (phase === 'GOD_CHOICE') {
    const godCard = gs.abilityData?.godCard;
    if (!godCard) return { ...gs, phase: 'ACTION', abilityData: {} };
    return {
      ...gs,
      discard: [...gs.discard, { ...godCard }],
      log: [...gs.log, '(超时) 放弃了邪神的馈赠'],
      phase: 'ACTION',
      abilityData: {},
    };
  }

  if (phase === 'NYA_BORROW') {
    let P = copyPlayers(gs.players);
    let D = [...gs.deck];
    let Disc = [...gs.discard];
    const zhuRequest = requestZhuReveal({ ...gs, players: P, deck: D, currentTurn: 0 }, {
      deck: D,
      drawerIdx: 0,
      source: ZHU_REVEAL_SOURCE.TURN_DRAW,
    });
    if (zhuRequest) {
      return {
        ...gs,
        players: P,
        deck: D,
        discard: Disc,
        log: [...gs.log, '(超时) 跳过借身'],
        zhuLight: zhuRequest.zhuLight,
        phase: 'ZHU_HIDE_AI_DRAW',
        drawReveal: null,
        selectedCard: null,
        abilityData: buildZhuRevealAbilityData(zhuRequest),
      };
    }
    const res = playerDrawCard(P, D, Disc, 0, gs, { effects: decisions });
    P = res.P;
    D = res.D;
    Disc = res.Disc;
    const L = [...gs.log, '(超时) 跳过借身'];
    if (res.needGodChoice) {
      Disc.push({ ...res.drawnCard });
      return { ...gs, players: P, deck: D, discard: Disc, log: [...L, '(超时) 放弃了邪神的馈赠'], phase: 'ACTION', abilityData: {} };
    }
    if (res.needsDecision) {
      return {
        ...gs,
        players: P,
        deck: D,
        discard: [...Disc, res.drawnCard],
        log: [...L, `(超时) 弃置了 ${cardLogText(res.drawnCard, { alwaysShowName: true })}`],
        phase: 'ACTION',
        drawReveal: null,
        abilityData: {},
      };
    }
    const decision = deriveEffectDecisionState(res.statePatch, { turnOwner: gs.currentTurn });
    return {
      ...gs,
      players: P,
      deck: D,
      discard: Disc,
      log: [...L, ...res.effectMsgs],
      ...(res.statePatch || {}),
      phase: decision.phase,
      drawReveal: res.drawnCard ? { card: res.drawnCard, msgs: res.effectMsgs, needsDecision: false } : null,
      abilityData: decision.abilityData,
    };
  }

  return gs;
}
