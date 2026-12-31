import { matchesTortoiseKey, applyPublicCardGain } from './publicCardRules.js';
import { cardLogText, makeInspectionMeta } from './coreUtils.js';
import { deriveEffectDecisionState } from './effectStatePatch.js';
import { applySanLossToPlayerWithInspection } from './turnEngine.js';
import { checkWin } from './victory.js';
import { buildTargetContinuationAbilityData, buildTargetContinuationState } from './targetContinuation.js';

export function finishPublicChoice(state, abilityData, extraPatch = {}) {
  const turnOwner = abilityData._turnOwner ?? state.currentTurn;
  const next = buildTargetContinuationState({
    baseState: state, turnOwner, abilityData, extraPatch,
  });
  if (state._headless && next.phase === 'ACTION') next.phase = 'AI_TURN';
  const win = checkWin(next.players, next._isMP);
  return win ? { ...next, gameOver: win } : next;
}

export function resolvePublicChoiceState(state, choice, { onPublicIncomeCommitted, onStoneCardsArranged } = {}) {
  const next = structuredClone(state);
  const ad = next.abilityData || {};
  const revealed = ad.revealedCards || [];
  if (next.phase === 'FIRST_COME_PICK_SELECT') {
    const pickIndex = ad.pickIndex || 0;
    const actorIdx = ad.pickOrder?.[pickIndex];
    if (actorIdx == null || !revealed.length) return finishPublicChoice(next, ad);
    const chosenIndex = choice?.cardIndex;
    if (!Number.isInteger(chosenIndex) || chosenIndex < 0 || chosenIndex >= revealed.length) throw new RangeError('Invalid public card choice');
    const [card] = revealed.splice(chosenIndex, 1);
    applyPublicCardGain(next, actorIdx, card);
    onPublicIncomeCommitted?.({ drawerIdx: actorIdx, cards: [card], dest: 'hand' }, next);
    next.log.push(`【先到先得】${next.players[actorIdx].name} 选择了 ${cardLogText(card, { alwaysShowName: true })}`);
    const win = checkWin(next.players, next._isMP);
    if (win) return { ...next, gameOver: win };
    if (pickIndex + 1 >= ad.pickOrder.length || !revealed.length) return finishPublicChoice(next, ad);
    return { ...next, abilityData: { ...ad, revealedCards: revealed, pickIndex: pickIndex + 1 } };
  }
  if (next.phase === 'TORTOISE_ORACLE_SELECT') {
    const actorIdx = ad.playerIndex ?? next.currentTurn;
    const key = choice?.key;
    if (!(ad.selectableKeys || []).includes(key)) throw new RangeError('Invalid tortoise key');
    if (key == null) return finishPublicChoice(next, ad);
    const matched = revealed.filter(card => matchesTortoiseKey(card, key));
    applyPublicCardGain(next, actorIdx, matched);
    if (matched.length) onPublicIncomeCommitted?.({ drawerIdx: actorIdx, cards: matched, dest: 'hand' }, next);
    const unselected = revealed.filter(card => !matchesTortoiseKey(card, key));
    next.discard.push(...unselected);
    if (unselected.length) onPublicIncomeCommitted?.({ drawerIdx: actorIdx, cards: unselected, dest: 'discard' }, next);
    next.log.push(`【灵龟卜祝】${next.players[actorIdx].name} 选择编号 ${key}，收入 ${matched.length} 张牌`);
    return finishPublicChoice(next, ad);
  }
  if (next.phase === 'DECIPHER_STONE_CARVING') {
    const actorIdx = ad.playerIndex ?? next.currentTurn;
    if (!revealed.length) return finishPublicChoice(next, ad);
    if (!choice) throw new TypeError('Expected a stone arrangement');
    const chosenIndex = choice.handIndex;
    const originalRevealed = [...revealed];
    const [card] = revealed.splice(chosenIndex, 1);
    applyPublicCardGain(next, actorIdx, card);
    const receivedHandCount = next.players[actorIdx].hand.length;
    next.log.push(`【解读石刻】${next.players[actorIdx].name} 选择将 ${cardLogText(card, { alwaysShowName: true })} 收入手牌`);
    let inspectionPatch = {};
    if (card.isGod) {
      next.log.push(`【解读石刻】${next.players[actorIdx].name} 因选择邪神牌失去 1 SAN`);
      const result = applySanLossToPlayerWithInspection(
        actorIdx, 1, next.currentTurn ?? actorIdx,
        next.players, next.deck, next.discard, next.log, makeInspectionMeta(next), '解读石刻',
      );
      next.players = result.P; next.deck = result.D; next.discard = result.Disc; next.log = result.L;
      inspectionPatch = result.inspectionMeta;
    }
    const top = choice.topIndices.map(index => originalRevealed[index]).reverse();
    const bottom = choice.bottomIndices.map(index => originalRevealed[index]).reverse();
    next.deck.unshift(...top); next.deck.push(...bottom);
    // This receipt belongs to the selecting recipient. It is emitted only
    // after both canonical moves commit, before continuation can clear them.
    onStoneCardsArranged?.({ seat: actorIdx, keptCard: card, handCount: receivedHandCount,
      topCards: [...top], bottomCards: [...bottom], returnedCount: top.length + bottom.length }, next);
    if (top.length) next.log.push(`【解读石刻】${top.length} 张牌放回牌堆顶`);
    if (bottom.length) next.log.push(`【解读石刻】${bottom.length} 张牌放到牌堆底`);
    const decision = deriveEffectDecisionState(inspectionPatch, {
      baseAbilityData: buildTargetContinuationAbilityData(ad),
      fallbackPhase: next._headless ? 'AI_TURN' : 'ACTION', turnOwner: ad._turnOwner ?? next.currentTurn,
    });
    // A cost reaction must finish before a queued outer decision is resumed.
    // Calling buildTargetContinuationState here would consume that frame early.
    if (decision.hasDecision) {
      return { ...next, ...inspectionPatch, phase: decision.phase, abilityData: decision.abilityData,
        drawReveal: null, selectedCard: null };
    }
    return { ...finishPublicChoice(next, ad, inspectionPatch), drawReveal: null, selectedCard: null };
  }
  if (['CAVE_DUEL_SELECT_CARD', 'CAVE_DUEL_WAIT_REVEAL'].includes(next.phase)) {
    throw new Error('Use the sealed duel action reducer');
  }
  return null;
}
