import { ruleRandom } from '../runtime.js';
import { getZhuTopGuard } from '../game/zhuPower.js';
import { canRevealForHunt } from '../game/coreUtils.js';
import { legalGodChoices } from './gods.js';
import { drawer, pendingDodge } from './draw.js';
import { requiredDiscardCount as needed } from './turn.js';
import { strongestRedirectTarget } from '../game/redirectTargets.js';

export function reactionTimeoutIntent(state) {
  if (state.phase === 'TSG_SLIME_BALANCE') return { seat: state.abilityData.targetIdx, type: 'slime.answer', payload: { use: false } };
  if (state.phase === 'ETHEREALIZE_DECISION') return { seat: state.abilityData.targetIdx, type: 'etherealize.answer', payload: { use: false } };
  if (state.phase === 'ETHEREALIZE_SELECT_TARGET') return { seat: state.abilityData.targetIdx, type: 'etherealize.redirect', payload: {
    targetSeat: strongestRedirectTarget(state.players, state.abilityData.adjacentTargets),
  } };
  return null;
}

export function drawTimeoutIntent(state) {
  if (state.phase === 'DRAW_REVEAL' && state.drawReveal?.card) return { seat: drawer(state),
    type: state.drawReveal.forcedKeep ? 'draw.keep' : 'draw.discard', payload: {} };
  const seat = state._treasureDodge?.targets.find(index => pendingDodge(state, index));
  return seat === undefined ? null : { seat, type: 'treasureDodge.reply', payload: { use: false } };
}

export function turnTimeoutIntent(state) {
  const seat = state.currentTurn;
  if (state.phase === 'ACTION') return { seat, type: 'turn.end', payload: {} };
  if (state.phase !== 'DISCARD_PHASE') return null;
  const count = needed(state, seat), length = state.players[seat].hand.length;
  return { seat, type: 'turn.discard', payload: { cardIndices: Array.from({ length: count }, (_value, index) => length - 1 - index) } };
}

export function chooseTimeoutIntent(state) {
  if (state.phase === 'TREASURE_DODGE_DECISION' && state._sphinxPending) return {
    seat: state._sphinxPending.seat, type: 'sphinx.dodge', payload: { use: false } };
  if (state.phase === 'SPHINX_GUESS') {
    const guard = getZhuTopGuard(state);
    return guard ? { seat: guard.ownerIdx, type: 'zhu.hideSphinx', payload: { hide: false } }
      : { seat: state.abilityData.playerIndex ?? state.currentTurn, type: 'sphinx.guess', payload: { isZone: true } };
  }
  const simple = reactionTimeoutIntent(state) || drawTimeoutIntent(state) || turnTimeoutIntent(state);
  if (simple) return simple;
  const ad = state.abilityData;
  if (['SWAP_SELECT_TARGET', 'SWAP_STEAL_CARD', 'SWAP_SELECT_TARGET_CARD', 'SWAP_GIVE_CARD',
    'HUNT_SELECT_TARGET', 'BEWITCH_SELECT_CARD', 'BEWITCH_SELECT_TARGET', 'MULTIPLY_SELECT_TARGET'].includes(state.phase)) {
    return { seat: state.currentTurn, type: 'skill.cancel', payload: {} };
  }
  if (state.phase === 'HUNT_WAIT_REVEAL') {
    const indices = state.players[ad.huntTi].hand.flatMap((card, index) => canRevealForHunt(card) ? [index] : []);
    return { seat: ad.huntTi, type: 'hunt.reveal', payload: { cardIndex: indices[Math.floor(ruleRandom() * indices.length)] } };
  }
  if (state.phase === 'HUNT_CONFIRM') return { seat: state.currentTurn, type: 'hunt.attack', payload: { cardIndex: null } };
  if (state.phase === 'HUNT_SELECT_CARD_FROM_PUBLIC') return { seat: state.currentTurn, type: 'hunt.loot',
    payload: { cardIndices: Array.from({ length: state._huntLoot.count }, (_value, index) => index) } };
  if (state.phase === 'GRAVE_DIG_SELECT') return { seat: ad.playerIndex ?? state.currentTurn, type: 'grave.choose', payload: { cardIndex: 0 } };
  if (state.phase === 'IGNITE_TORCH_DISCARD') return { seat: ad.playerIndex ?? state.currentTurn, type: 'torch.discard', payload: { cardIndex: 0 } };
  if (state.phase === 'ALBINO_CREATURE_SELECT_CARD') return { seat: ad.playerIndex ?? state.currentTurn, type: 'albino.reveal',
    payload: { cardIndex: state.players[ad.playerIndex ?? state.currentTurn].hand.findIndex(card => ad.fireCardIds.includes(card.id)) } };
  if (state.phase === 'NYA_BORROW') return { seat: state.currentTurn, type: 'nya.borrow', payload: { targetSeat: null } };
  if (state.phase === 'BURY_ALIVE_SELECT') {
    const seat = ad.targets.find(target => !ad.buryAliveChoices?.[target]);
    return seat === undefined ? null : { seat, type: 'bury.commit',
      payload: { cardIndex: Math.floor(ruleRandom() * state.players[seat].hand.length) } };
  }
  if (state.phase === 'ZHU_HIDE_AI_DRAW') return { seat: ad.zhuDecision?.ownerIdx ?? ad.zhuGuard?.ownerIdx,
    type: 'zhu.hide', payload: { hide: false } };
  if (state.phase === 'CAVE_DUEL_SELECT_CARD') {
    const duel = state._sealedDuel, seat = [duel.source, duel.target].find(index => !Object.hasOwn(duel.choices, index));
    return seat === undefined ? null : { seat, type: 'caveDuel.commit', payload: { cardIndex: 0 } };
  }
  if (state.phase === 'GOD_CHOICE') return { seat: ad.drawerIdx ?? state.currentTurn, type: 'god.choose',
    payload: { choice: ad.forcedConvert && legalGodChoices(state, ad.drawerIdx ?? state.currentTurn).includes('accept') ? 'accept' : 'discard' } };
  if (state.phase === 'FIRST_COME_PICK_SELECT') return { seat: ad.pickOrder[ad.pickIndex || 0], type: 'publicPick.choose', payload: { cardIndex: 0 } };
  if (state.phase === 'TORTOISE_ORACLE_SELECT') return { seat: ad.playerIndex ?? state.currentTurn, type: 'tortoise.choose', payload: { key: ad.selectableKeys[0] } };
  if (state.phase === 'DECIPHER_STONE_CARVING') return { seat: ad.playerIndex ?? state.currentTurn, type: 'stone.arrange',
    payload: { handIndex: 0, topIndices: ad.revealedCards.slice(1).map((_card, index) => index + 1).reverse(), bottomIndices: [] } };
  if (state.phase === 'SAME_ABYSS_SELECT') return { seat: ad.targetIdx, type: 'sameAbyss.choose', payload: { choice: 'discard' } };
  for (const [phase, kind, type] of [['CAVE_DUEL_SELECT_TARGET', 'caveDuel', 'caveDuel.selectTarget'], ['PEEK_HAND_SELECT_TARGET', 'peekHand', 'peek.selectTarget']]) {
    if (state.phase === phase) return { seat: ad[`${kind}Source`] ?? state.currentTurn, type,
      payload: { targetSeat: ad[`${kind}Targets`].find(index => !state.players[index].isDead && state.players[index].hand.length) } };
  }
  if (state.phase === 'SHU_SELECT_TARGET') return { seat: ad.shuChooserIdx ?? state.currentTurn, type: 'shu.selectTarget',
    payload: { targetSeat: state.players.findIndex(player => !player.isDead && !player.godPowerImmuneThisTurn) } };
  for (const [phase, kind, type] of [['ZONE_SWAP_SELECT_TARGET', 'zoneSwap', 'zoneSwap.selectTarget'],
    ['DAMAGE_LINK_SELECT_TARGET', 'damageLink', 'damageLink.selectTarget'], ['ROSE_THORN_SELECT_TARGET', 'roseThorn', 'roseThorn.selectTarget']]) {
    if (state.phase === phase) {
      const seat = ad[`${kind}Source`] ?? state.currentTurn;
      const targetSeat = (ad[`${kind}Targets`] || state.players.map((_player, index) => index))
        .find(index => index !== seat && !state.players[index].isDead);
      return { seat, type, payload: { targetSeat } };
    }
  }
  return null;
}
