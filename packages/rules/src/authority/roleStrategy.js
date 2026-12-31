import { LETTERS, NUMS } from '../constants/card.js';
import { ROLE_TREASURE, ROLE_HUNTER, ROLE_CULTIST, isVanishingDerivedCard } from '../game/coreUtils.js';

// Frozen self-play settings. The original seat supplies the profile even when
// NYA changes the current objective or a global effect replaces the skill.
const profiles = {
  [ROLE_TREASURE]: { tripleBonus: 1, useGodAbove: 4, slimeBonus: 2, restHp: 2 },
  [ROLE_HUNTER]: { restHp: 2 },
  [ROLE_CULTIST]: { minBewitch: 7, restHp: 6 },
};

// Estimates for ranking moves, including expected costs of random effects.
// Damage, eligibility and wins are always resolved by the action registry.
const hpCost = {
  selfDamageHP: 1, selfDamageRestHP: 3, selfDamageHPCond: 2, selfDamageHPSAN: 1,
  allDamageBoth: 1, adjDamageHP: 3, allDamageHP: 4, allDamageHPRandomExtra: 2.5,
  selfDamageDiscardHP: 3, selfDamageSkipDraw: 1, sameAbyssChoice: 2, albinoCreature: 1.5,
  snakePoisonTrap: 1.2, sphinxGuess: 0.75,
};
const sanCost = {
  selfDamageHPSAN: 1, selfHealHPSelfDamageSAN: 1, adjDamageSAN: 2, allDamageBoth: 1,
  allDamageSAN: 1, albinoCreature: 1.5,
};
const areaDamage = { allDamageHP: 4, allDamageBoth: 1, allDamageHPRandomExtra: 2.5, adjDamageHP: 2, snakePoisonTrap: 1.4 };
const godValue = { TSG: 6, CTH: 4, SHU: 3, VRI: 2, ZHU: 1, NYA: 0.3, APO: -2 };
const drawValue = {
  decipherStoneCarving: 4, sphinxGuess: 1.7, etherealize: 3, throwStone: 1.2, graveDigGod: 1,
  selfHealHPSAN: 3, selfHealHP: 1, selfHealSAN: 1, selfHealAdjDamageHP: 3, selfHealAdjHealHP: 1.5,
  sacHealSelfSANCultist: 0.6, adjRest: -2, selfDamageRestHP: -2, endTurnReplayHand: -1,
  blindFish: 0.6, moldyFood: -0.8, igniteTorch: -0.7, buryAlive: -1, damageLink: -1, caveDuel: 0.3,
};

const intent = (type, payload = {}) => ({ type, payload });
const without = (hand, index) => hand.filter((_, i) => i !== index);
const numbered = card => !!card?.letter && !!card.number && !card.isGod && !isVanishingDerivedCard(card);

function bestOf(options, score) {
  let best, highest = -Infinity;
  for (const option of options) {
    const value = score(option);
    if (value > highest) {
      best = option;
      highest = value;
    }
  }
  return best;
}

function missing(hand) {
  const letters = new Set(), numbers = new Set();
  let blanks = 0;
  for (const card of hand) {
    if (card.type === 'blankZone') blanks++;
    else if (numbered(card)) {
      letters.add(card.letter);
      numbers.add(card.number);
    }
  }
  const a = Math.max(0, LETTERS.length - letters.size - blanks);
  const b = Math.max(0, NUMS.length - numbers.size - blanks);
  return { draws: Math.max(a, b), total: a + b };
}

function handScore(hand, role, profile) {
  const penalty = hand.reduce((sum, card) => sum + (card.isBlackGoatYoung ? 1.7
    : card.type === 'endTurnReplayHand' ? 0.8 : card.isGod ? 0.12 : 0), 0);
  if (role === ROLE_CULTIST) {
    return hand.reduce((sum, card) => sum + (card.isGod ? 8
      : (sanCost[card.type] || 0) * 2 + (areaDamage[card.type] || 0) * 0.5
        + (['selfDamageDiscardHP', 'selfDamageRestHP'].includes(card.type) ? 2 : 0)), 0) - penalty;
  }
  const { draws, total } = missing(hand);
  if (role === ROLE_HUNTER) return hand.filter(numbered).length * 3.2 - total - penalty;
  if (!draws) return 500;
  // With both axes at 3/4, prefer a triple that survives giving one card back.
  const triple = draws === 1 && total === 2 && hand.length === 4 && profile.tripleBonus
    && hand.some((_, i) => missing(without(hand, i)).total === 2);
  return -draws * 5 - total * 3 - penalty + (triple ? profile.tripleBonus : 0);
}

function swapScore(player, hand, score) {
  if (player.hand) {
    const before = score(hand);
    return Math.max(-10, ...player.hand.map(card => score([...hand, card]) - before)) + 2;
  }
  const tokens = player.publicTokens?.length || 0;
  return -tokens * 6 / Math.max(player.handCount, 1)
    + (player.role === ROLE_TREASURE ? -2 : player.role === ROLE_HUNTER ? 1 : 0)
    + (player.handCount < 3 ? 1 : 0);
}

function giveScore(card, remaining, recipient, score) {
  const rivalWins = recipient.hand && (!recipient.role || recipient.role === ROLE_TREASURE)
    && !missing([...recipient.hand, card]).draws;
  const godBonus = recipient.role === ROLE_TREASURE ? 0.8 : recipient.role === ROLE_HUNTER ? 0.5
    : recipient.role === ROLE_CULTIST ? -1.2 : 0;
  return score(remaining) - (rivalWins ? 90 : 0) + (card.isGod ? godBonus : 0);
}

// Rebuild the trained per-turn memory from this seat's public journal.
// No mutable state survives a match, a failed command, or a save/reload.
function huntReveals(view) {
  const events = view.events || [];
  const reveals = [];
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.type === 'turnStarted') break;
    if (event.type === 'cardRevealed' && event.reason === 'hunt' && event.card) reveals.push(event);
  }
  return reveals;
}

// Estimate future hits only. Actual attacks always use the offered cardIndices.
const overlaps = (card, shown) => shown.isGod || (numbered(card)
  && (card.letter === shown.letter || card.number === shown.number));

function huntScore(player, me, last) {
  if (player.role === ROLE_HUNTER) return -500;
  const hitsNeeded = Math.ceil(player.hp / (3 + (me.damageBonus || 0)));
  const countHits = shown => me.hand.filter(card => overlaps(card, shown)).length;
  let hits = last?.seat === player.seat ? countHits(last.card) : -1;
  if (player.hand) {
    const reveals = player.hand.filter(card => numbered(card) || card.isGod);
    if (reveals.length) hits = Math.min(...reveals.map(countHits));
  }
  return (player.role === ROLE_CULTIST ? 6 : player.role === ROLE_TREASURE ? 5 : 0)
    + (4 - hitsNeeded) * 3 + (hitsNeeded === 1 ? 6 : 0) + (hits >= hitsNeeded ? 8 : 0)
    + (hits === 0 ? (player.hand ? -100 : -5) : hits > 0 ? 2 : 0)
    - (player.etherealizeStacks ? 8 : 0) - (player.damageLinks?.some(link => link.partner === me.seat) ? 4 : 0)
    + (me.hand.filter(numbered).length >= hitsNeeded ? 1 : 0)
    + (player.handCount >= 3 ? 0.7 : 0) + (player.san <= 3 ? 4 : 0);
}

function huntTarget(view, me, seats) {
  const last = huntReveals(view)[0];
  const candidates = seats.map(seat => view.players[seat]).filter(p => p.role !== ROLE_HUNTER);
  const target = bestOf(candidates, p => huntScore(p, me, last));
  if (!target || huntScore(target, me, last) <= -50) return null;
  return target;
}

function revealForHunt(view, me, indices) {
  const hunter = view.players[view.currentSeat];
  const prior = huntReveals(view).filter(event => event.seat === me.seat);
  return bestOf(indices, i => {
    const card = me.hand[i];
    if (!numbered(card)) return -25;
    const knownHits = hunter.hand?.filter(other => overlaps(other, card)).length || 0;
    return -knownHits * 10 + prior.filter(event => overlaps(event.card, card)).length
      + me.hand.filter(other => overlaps(other, card)).length * 0.11;
  });
}

function bewitchScore(card, target, me, players) {
  const encounter = target.role === ROLE_CULTIST && target.roleRevealed ? 0 : 1 + (target.godEncounters || 0);
  const convert = target.godName && target.godName !== card.godKey ? 1 : 0;
  const san = card.isGod ? encounter + convert : sanCost[card.type] || 0;
  const hp = hpCost[card.type] || 0;
  const stealsFaith = card.isGod && players.some(p => p.seat !== target.seat && !p.isDead
    && p.godName === card.godKey && p.san <= 1);
  if (stealsFaith || (san >= target.san && target.hp > hp)) return 200 + san;
  if (card.isGod && !san) return -8;
  if (san) {
    return san * 3 + (10 - target.san + (target.godEncounters || 0)) * 1.7
      + (card.isGod ? 4 : 0) + (target.role === ROLE_HUNTER ? 1 : 0)
      - (target.hp <= hp ? 14 : 0) - (target.etherealizeStacks ? 3 : 0) + (card.godKey === 'APO' ? 1 : 0);
  }
  const harm = hp + (card.type === 'adjRest' ? 2 : 0) + (card.type === 'selfDamageRestHP' ? 3 : 0)
    + (card.type === 'swapAllHands' && target.role === ROLE_TREASURE ? 1 : 0);
  if (!harm) return -5;
  return harm + (target.role === ROLE_HUNTER ? 2 : 0) - (target.role === ROLE_TREASURE ? 1 : 0)
    - (target.hp <= 3 && target.san <= 4 ? 5 : 0) - (areaDamage[card.type] >= me.hp ? 5 : 0);
}

function bestBewitch(me, players, indices, seats) {
  let best = null;
  for (const cardIndex of indices) {
    for (const targetSeat of seats) {
      const score = bewitchScore(me.hand[cardIndex], players[targetSeat], me, players);
      if (!best || score > best.score) best = { cardIndex, targetSeat, score };
    }
  }
  return best;
}

function faithScore(card, { me, others, role, profile }) {
  const same = card.godKey === me.godName;
  const convert = !same && !!me.godName;
  const owner = others.find(p => p.godName === card.godKey);
  if ((convert && me.san <= 1) || owner?.san <= 1) return role === ROLE_CULTIST ? 99 : -99;
  if (role === ROLE_CULTIST && card.godKey === 'APO') return 3;
  const value = godValue[card.godKey] || 0;
  if (same) return value + 1;
  if (card.godKey === 'APO') return -3;
  if (role !== ROLE_CULTIST && convert && me.san <= 3) return -5;
  return value + (owner ? 1 : 0) - (convert ? (godValue[me.godName] || 0) * 0.6 + 2 : 0)
    + (card.godKey === 'TSG' ? profile.slimeBonus || 0 : 0);
}

function chooseAction(context, offered) {
  const { view, me, role, profile, others } = context;
  const use = offered('god.useHand'), skill = offered('skill.begin'), rest = offered('turn.rest');
  if (use?.cardIndices.length) {
    const value = i => faithScore(me.hand[i], context);
    const cardIndex = bestOf(use.cardIndices, value);
    const threshold = profile.useGodAbove ?? (role === ROLE_CULTIST ? 10 : 0.1);
    if (value(cardIndex) > threshold) return intent(use.type, { cardIndex });
  }
  if (skill?.targetSeats.length) {
    let useSkill, urgent;
    if (skill.role === ROLE_HUNTER) {
      const target = huntTarget(view, me, skill.targetSeats);
      const hasAmmo = me.hand.some(numbered);
      urgent = target && me.hand.length && (hasAmmo || target.hand?.every(card => card.isGod))
        && target.hp <= 3 + (me.damageBonus || 0);
      useSkill = target && (hasAmmo || urgent);
    } else if (skill.role === ROLE_CULTIST) {
      const plan = bestBewitch(me, view.players, me.hand.keys(), skill.targetSeats);
      useSkill = plan && plan.score >= (profile.minBewitch ?? 1);
      urgent = plan && plan.score > 10;
    } else {
      useSkill = me.hand.length > 0;
      urgent = me.hand.length >= 4 && missing(me.hand).draws <= 1;
    }
    const danger = others.some(p => p.role === ROLE_HUNTER || !p.role);
    if (rest && !urgent && (me.isResting || (me.hp <= profile.restHp && (danger || me.hp <= 2)))) {
      return intent(rest.type);
    }
    if (useSkill) return intent(skill.type);
  }
  if (rest && me.hp <= 5) return intent(rest.type);
  if (offered('multiply.begin') && others.length) return intent('multiply.begin');
  return offered('turn.end') ? intent('turn.end') : null;
}

function keepDraw(card, { me, role, others, score }) {
  if (!card) return true; // Blind draw: no attempt to infer a hidden face.
  // This token normally resolves automatically. An optional replay can offer
  // it as a draw even though it has no ordinary keep effect.
  if (card.type === 'geomagneticRestore') return false;
  const { type } = card, hand = me.hand;
  const hp = hpCost[type] || 0, san = sanCost[type] || 0;
  let value = drawValue[type] || 0;
  if (role === ROLE_TREASURE) {
    value += score([...hand, card]) - score(hand) + (hand.length < 4 ? 3 : 0) + 0.45;
    if (type === 'swapAllHands' && missing(hand).draws === 1 && hand.length >= 4) value = -3;
    if (type === 'endTurnReplayHand' && value < 3) value -= 3;
  } else if (role === ROLE_HUNTER) {
    value += (hand.filter(numbered).length < 4 ? 3.5 : 0.8) + (areaDamage[type] || 0) * 1.2;
    if (type === 'swapAllHands') value += Math.max(...others.map(p => p.handCount), 0) - hand.length;
  } else {
    value += san * 4 + (areaDamage[type] || 0) * 0.5 + 0.25;
    if (type === 'graveDigGod') value += 5;
  }
  value -= hp * (me.hp <= 5 ? 1.6 : 1) * (role === ROLE_TREASURE ? 0.55 : 1)
    + san * (role === ROLE_CULTIST ? 0 : me.san <= 4 ? 3 : 1);
  if (hp >= me.hp && !(role === ROLE_TREASURE && value > 100)) return false;
  if (role !== ROLE_CULTIST && san >= me.san) return false;
  if (role !== ROLE_CULTIST && ['allDamageSAN', 'allDamageBoth', 'adjDamageSAN'].includes(type)
    && others.some(p => p.san <= san)) return false;
  return value >= 0;
}

function discardIndices(action, hand, score) {
  let pool = action.cardIndices;
  const discarded = [];
  while (discarded.length < action.count && pool.length) {
    const index = bestOf(pool, i => score(pool.filter(j => j !== i).map(j => hand[j])));
    discarded.push(index);
    pool = pool.filter(j => j !== index);
  }
  return discarded;
}

function otherTargetScore(type, player, { me, role, score }) {
  if (type === 'zoneSwap.selectTarget') return player.hand ? score(player.hand) + 15 : player.handCount;
  if (player.seat === me.seat) return -500;
  let threat;
  if (role === ROLE_HUNTER) threat = player.role === ROLE_HUNTER ? -50
    : player.role === ROLE_TREASURE ? 4 : player.role === ROLE_CULTIST ? 5 : 0;
  else if (role === ROLE_CULTIST) threat = player.role === ROLE_CULTIST ? -4 : player.role === ROLE_HUNTER ? 2 : 0;
  else threat = player.role === ROLE_HUNTER ? 3 : player.role === ROLE_TREASURE ? 1 : 0;
  return threat - (role === ROLE_CULTIST ? player.san * 2 : player.hp)
    - (type === 'caveDuel.selectTarget' ? player.handCount : 0);
}

// Both hosts supply projectMatch(viewer). No access to the canonical record,
// hidden seats, RNG, save data or training scripts is needed here.
export function chooseAiIntent(view) {
  const { viewerSeat, players, decision: { actions } } = view;
  if (viewerSeat == null || !actions.length) return null;
  const me = players[viewerSeat], hand = me.hand;
  const role = me._nyaBorrow || me.role;
  const profile = profiles[me.role];
  const others = players.filter(p => p.seat !== viewerSeat && !p.isDead);
  const score = cards => handScore(cards, role, profile);
  const context = { view, me, role, profile, others, score };
  const offered = type => actions.find(action => action.type === type);
  if (view.phase === 'ACTION') return chooseAction(context, offered);
  if (view.phase === 'DRAW_REVEAL') {
    const keep = offered('draw.keep') && (!offered('draw.discard') || keepDraw(view.draw?.card, context));
    return intent(keep ? 'draw.keep' : 'draw.discard');
  }

  const action = actions.find(a => a.type !== 'skill.cancel') || actions[0];
  const { type, cardIndices: indices, targetSeats: seats, choices } = action;
  const cancel = () => offered('skill.cancel') ? intent('skill.cancel') : null;
  const card = cardIndex => cardIndex === undefined ? cancel() : intent(type, { cardIndex });
  const target = targetSeat => targetSeat === undefined ? cancel() : intent(type, { targetSeat });
  const use = enabled => intent(type, { use: !!enabled });
  switch (type) {
    case 'skill.cancel':
    case 'swap.takeBlind':
      return intent(type);
    case 'swap.selectTarget':
      return target(bestOf(seats, i => swapScore(players[i], hand, score)));
    case 'swap.takeVisible': {
      const visible = players[view.swapTargetSeat]?.hand;
      return visible ? card(bestOf(indices, i => score([...hand, visible[i]]))) : cancel();
    }
    case 'swap.give':
      return card(bestOf(indices, i => giveScore(hand[i], without(hand, i), players[view.swapTargetSeat], score)));
    case 'hunt.selectTarget':
      return target(huntTarget(view, me, seats)?.seat);
    case 'hunt.reveal':
      return card(revealForHunt(view, me, indices));
    case 'hunt.attack':
      return card(bestOf(indices, i => score(without(hand, i)) + (hand[i].isGod ? 1 : 0)) ?? null);
    case 'hunt.loot': {
      const loot = players[view.hunt.targetSeat].hand;
      const value = i => score([...hand, loot[i]]);
      return intent(type, { cardIndices: [...indices].sort((i, j) => value(j) - value(i)).slice(0, action.count) });
    }
    case 'bewitch.chooseCard':
      return card(bestBewitch(me, players, indices, others.map(p => p.seat))?.cardIndex);
    case 'bewitch.selectTarget':
      if (!hand[view.bewitchCardIndex]) return cancel();
      return target(bestBewitch(me, players, [view.bewitchCardIndex], seats)?.targetSeat);
    case 'god.choose': {
      const value = faithScore(view.godEncounter.card, context);
      const choice = choices.includes('accept') ? 'accept'
        : choices.includes('keepHand') && value < 9 ? 'keepHand'
        : value > 0 && choices.find(x => x === 'upgrade' || x === 'worship');
      return intent(type, { choice: choice || 'discard' });
    }
    case 'turn.discard':
      return intent(type, { cardIndices: discardIndices(action, hand, score) });
    case 'treasureDodge.reply':
    case 'sphinx.dodge':
      return use(true);
    case 'slime.answer': {
      const { afterHp, afterSan } = action;
      return use(choices.includes(true) && (role === ROLE_CULTIST ? afterHp + 3 < afterSan
        : Math.min(afterHp, afterSan) <= 4 && Math.abs(afterHp - afterSan) >= 3));
    }
    case 'etherealize.answer':
      return use(choices.includes(true) && !(role === ROLE_CULTIST && action.lostSan && !action.lostHp));
    case 'sphinx.guess':
      return intent(type, { isZone: !view.litDeck?.find(x => x.deckIndex === 0)?.card?.isGod });
    case 'zhu.hide':
    case 'zhu.hideSphinx': {
      const top = view.litDeck?.find(x => x.deckIndex === 0)?.card;
      return intent(type, { hide: !!top?.isGod && role !== ROLE_CULTIST
        && (view.currentSeat === viewerSeat || players[view.currentSeat].san < 4) });
    }
    case 'nya.borrow':
      return target(role === ROLE_TREASURE && me.hp <= 4 && missing(hand).draws >= 2
        ? seats.find(i => players[i].role === ROLE_HUNTER) ?? null : null);
    case 'sameAbyss.choose':
      return intent(type, { choice: choices.includes('damage') && me.hp >= 8 && hand.length >= 4 ? 'damage' : 'discard' });
    case 'stone.arrange':
    case 'publicPick.choose':
    case 'grave.choose': {
      const revealed = view.privateReveals || view.publicReveals;
      const index = bestOf(indices, i => score([...hand, revealed[i]])
        + (revealed[i].isGod && role !== ROLE_CULTIST ? (godValue[revealed[i].godKey] || 0) * 0.2 - 1 : 0));
      if (type !== 'stone.arrange') return card(index);
      const rest = indices.filter(i => i !== index);
      const topIndices = rest.filter(i => (revealed[i].isGod && role === ROLE_CULTIST) || revealed[i].forced);
      return intent(type, { handIndex: index, topIndices, bottomIndices: rest.filter(i => !topIndices.includes(i)) });
    }
    case 'tortoise.choose':
      return intent(type, { key: action.keys[0] });
    case 'caveDuel.commit':
      return card(bestOf(indices, i => (hand[i].number || 1.8) * 10 + score(without(hand, i)) * 0.1));
    case 'albino.reveal':
      return card(indices[0]);
    case 'torch.discard':
    case 'bury.commit':
      return card(bestOf(indices, i => score(without(hand, i))));
    default:
      if (!seats && !action.targets) return null;
      return target(bestOf(seats || action.targets, i => otherTargetScore(type, players[i], context)));
  }
}
