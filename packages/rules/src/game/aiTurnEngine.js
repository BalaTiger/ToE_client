import { ruleRandom } from '../runtime.js';
import { canRevealForHunt, ROLE_TREASURE, ROLE_HUNTER, ROLE_CULTIST } from './coreUtils.js';
import { aiShouldKeepZoneCard, chooseAiCultistBewitchPlan, getHunterChaseTargets } from './ai.js';
import { GOD_DEFS } from '../constants/card.js';
import { canGodPowerAffect, hasGodPowerImmunity } from './godPowerImmunity.js';
import { effectDecisions, otherSeatDecisions } from './aiEffectEngine.js';
import {
  applyDrawnGod, continueTurnStartAfterDamageReaction as resumeTurn,
  handleCardDraw as draw, recoverDeadGodChoiceState as recover,
  resolveGodEncounter as settleGod, startNextTurn as advance,
} from './turnEngine.js';

export * from './turnEngine.js';

function getShuOffspringTargets(ci, P) {
  return P
    .map((player, idx) => ({ player, idx }))
    .filter(({ player, idx }) => idx !== ci && player && !player.isDead && canGodPowerAffect(player));
}

function chooseOtherShuTarget(ci, P, role) {
  const targets = getShuOffspringTargets(ci, P);
  if (!targets.length) return ci;
  if (role === ROLE_HUNTER) {
    return [...targets].sort((a, b) => {
      const aPref = a.player.hp < a.player.san ? 0 : 1;
      const bPref = b.player.hp < b.player.san ? 0 : 1;
      return aPref - bPref || a.player.hp - b.player.hp || b.player.san - a.player.san || a.idx - b.idx;
    })[0].idx;
  }
  if (role === ROLE_CULTIST) {
    return [...targets].sort((a, b) => {
      const aPref = a.player.san < a.player.hp ? 0 : 1;
      const bPref = b.player.san < b.player.hp ? 0 : 1;
      return aPref - bPref || a.player.san - b.player.san || b.player.hp - a.player.hp || a.idx - b.idx;
    })[0].idx;
  }
  return targets[Math.floor(ruleRandom() * targets.length)].idx;
}

function shouldAiKeepActionForSkill(ci, P, role) {
  const actor = P?.[ci];
  if (!actor || actor.isDead) return false;
  if (role === ROLE_HUNTER) {
    return (actor.hand || []).some(canRevealForHunt) && getHunterChaseTargets(P, ci).length > 0;
  }
  if (role === ROLE_CULTIST) {
    return !!chooseAiCultistBewitchPlan(P, ci);
  }
  return false;
}

/** AI 自动选择 SHU 黑暗子嗣的目标。会避免让黑山羊幼仔占掉更高价值的追捕/蛊惑行动。 */
function _chooseAiShuTarget(ci, P) {
  const actor = P?.[ci];
  const role = actor?._nyaBorrow || actor?.role;
  if (role === ROLE_TREASURE) return chooseOtherShuTarget(ci, P, role);
  if (shouldAiKeepActionForSkill(ci, P, role)) return chooseOtherShuTarget(ci, P, role);
  if (canGodPowerAffect(actor)) return ci;
  return chooseOtherShuTarget(ci, P, role);
}

function getAiGodPowerScore(godKey, ci, players, level = 1) {
  const actor = players?.[ci];
  if (!actor || actor.isDead || !godKey || hasGodPowerImmunity(actor)) return -2;
  const role = actor._nyaBorrow || actor.role;
  const living = (players || []).filter(p => p && !p.isDead);
  const livingOthers = living.filter(p => p !== actor);
  const deadOthers = (players || []).filter((p, idx) => idx !== ci && p?.isDead);
  const lowSanOpponents = livingOthers.filter(p => p.role !== ROLE_CULTIST && p.san <= 6).length;
  const lowHpActor = actor.hp <= 4;
  const handCount = actor.hand?.length || 0;
  const roleDrawValue = role === ROLE_TREASURE ? 1.2 : role === ROLE_CULTIST ? 1.0 : 0.65;

  switch (godKey) {
    case 'NYA': {
      let score = -1.2;
      if (deadOthers.length) score += 1.3 + Math.min(1.2, deadOthers.length * 0.4);
      if (role === ROLE_TREASURE && deadOthers.some(p => p.role === ROLE_TREASURE)) score += 0.8;
      if (role === ROLE_CULTIST && deadOthers.some(p => p.role === ROLE_CULTIST)) score += 0.7;
      if (role === ROLE_HUNTER && deadOthers.some(p => p.role !== ROLE_HUNTER)) score += 0.4;
      if (!deadOthers.length && living.length >= players.length) score -= role === ROLE_HUNTER ? 0.7 : 1.4;
      score += (level - 1) * 0.35;
      return score;
    }
    case 'CTH':
      return 0.65 + roleDrawValue * level + (actor.isResting ? 0.8 : 0) + (handCount <= 2 ? 0.35 : 0);
    case 'SHU':
      return role === ROLE_CULTIST
        ? 1.6 + level * 0.85 + lowSanOpponents * 0.25
        : role === ROLE_HUNTER
          ? 0.25 + level * 0.2
          : 0.15 + level * 0.25;
    case 'ZHU':
      return 1.0 + level * 0.45 + (role === ROLE_TREASURE ? 0.35 : 0) + (role === ROLE_CULTIST ? 0.2 : 0);
    case 'APO':
      return role === ROLE_HUNTER
        ? -3.6 - level * 0.65
        : role === ROLE_CULTIST
          ? 1.4 + level * 0.7 + lowSanOpponents * 0.35
          : -0.7 + level * 0.15;
    case 'VRI':
      return 0.65 + (role === ROLE_HUNTER ? 0.75 : 0) + (role === ROLE_TREASURE ? 0.45 : 0) + (lowHpActor ? 1.25 : 0) + level * 0.25;
    case 'TSG':
      return 0.75 + roleDrawValue * level + (handCount <= 2 ? 0.25 : 0);
    default:
      return GOD_DEFS[godKey]?.levels?.some(levelDef => !/待设计/.test(levelDef?.desc || ''))
        ? 0.25 + level * 0.2
        : -0.8;
  }
}

export function chooseAiGodEncounterAction(ci, godCard, players, forcedConvert = false) {
  const actor = players?.[ci];
  const godKey = godCard?.godKey;
  if (!actor || !godKey) return 'discard';
  const role = actor._nyaBorrow || actor.role;
  const oldGodKey = actor.godName;
  const oldLevel = actor.godLevel || 0;
  const sanAfterConvert = actor.san - 1;
  const hasCultist = (players || []).some(p => p?.role === ROLE_CULTIST && !p.isDead);
  const convertSanPenalty = sanAfterConvert <= 0
    ? 99
    : sanAfterConvert <= 3
      ? 2.2
      : sanAfterConvert <= 6
        ? (hasCultist && role !== ROLE_CULTIST ? 0.9 : 0.45)
        : 0.15;

  if (oldGodKey === godKey) return oldLevel < 3 ? 'upgrade' : 'discard';
  if (forcedConvert) return 'worship';

  const newScore = getAiGodPowerScore(godKey, ci, players, 1);
  const keepHandScore = role === ROLE_CULTIST ? 1.35 + ((actor.godEncounters || 0) * 0.25) : -99;

  if (!oldGodKey) {
    const worshipScore = newScore - (actor.san <= 3 ? 0.9 : 0);
    if (keepHandScore > worshipScore && keepHandScore >= 1.2) return 'hand';
    return worshipScore >= 0.75 ? 'worship' : 'discard';
  }

  const oldScore = getAiGodPowerScore(oldGodKey, ci, players, Math.max(1, oldLevel));
  const resetPenalty = Math.max(0, oldLevel - 1) * 0.75;
  const convertScore = newScore - oldScore - resetPenalty - convertSanPenalty;
  if (keepHandScore > convertScore && keepHandScore >= 1.3) return 'hand';
  return convertScore >= 0.45 ? 'convert' : 'discard';
}

// Synchronous controller for legacy simulations. Options travel with one
// call, never on the serialized state or in a process-global policy registry.
const decisions = Object.freeze({
  effects: effectDecisions,
  shuTarget: _chooseAiShuTarget,
  godAction: chooseAiGodEncounterAction,
  keepZone({ blindZoneIdentity, drawnCard, ci, players, discard, deck, gs }) {
    return blindZoneIdentity ? ruleRandom() < 0.5
      : aiShouldKeepZoneCard(drawnCard, ci, players, false, { discard, deck, gs });
  },
  borrowRole(actor, candidates) {
    if (actor.role === ROLE_CULTIST) return candidates.find(p => p.role === ROLE_HUNTER) || candidates[0];
    return candidates[0];
  },
});
const otherSeats = Object.freeze({ effects: otherSeatDecisions });

function turnOptions({ allAi, isAiControlled, ...options } = {}) {
  const controlsSeat = (seat, gs) => allAi || (typeof isAiControlled === 'function' && isAiControlled(seat, gs));
  return { ...options, decisions, otherSeats, controlsSeat };
}

export function startNextTurn(gs, opts) {
  return advance(gs, turnOptions(opts));
}

export function recoverDeadGodChoiceState(gs) {
  return recover(gs, turnOptions());
}

export function continueTurnStartAfterDamageReaction(state) {
  return resumeTurn(state, decisions.borrowRole);
}

export function resolveGodEncounter(ci, card, players, deck, discard, gs, forced, opts) {
  return settleGod(ci, card, players, deck, discard, gs, forced, { ...decisions, ...opts });
}

export { resolveGodEncounter as resolveGodEncounterForAI };

export function aiHandleGodCard(ci, card, players, deck, discard, log, gs, skip, forced, opts) {
  return applyDrawnGod(ci, card, players, deck, discard, log, gs, skip, forced, { ...decisions, ...opts });
}

export function handleCardDraw(ci, players, deck, discard, isAI, gs) {
  return draw(ci, players, deck, discard, isAI ? decisions : otherSeats, gs);
}

export function aiDrawAndApply(ci, players, deck, discard, gs) {
  return draw(ci, players, deck, discard, decisions, gs);
}

export function playerDrawCard(players, deck, discard, ci = 0, gs) {
  return draw(ci, players, deck, discard, otherSeats, gs);
}
