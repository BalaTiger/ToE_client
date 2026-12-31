import { getCardDisplayKey, getGodDisplaySubtitle } from '../../constants/card';

function getBewitchEffectDesc(card) {
  if (!card) return '';
  if (card.isGod) {
    return '目标遭遇邪神，第 N 次遭遇失去 N 点 SAN，并可能被迫信仰该神。';
  }
  return '目标收入此牌并立即结算。牌面中的“你”和相邻角色以目标为准。';
}

export function TargetSelectOverlay({ drawReveal, phase, bewitchCard }) {
  const hint = {
    DRAW_SELECT_TARGET: '选择承受牌效的角色',
    SWAP_SELECT_TARGET: '掉包 · 选择一名目标角色',
    HUNT_SELECT_TARGET: '追捕 · 选择一名目标角色',
    BEWITCH_SELECT_TARGET: '蛊惑 · 选择收牌的角色',
    ZONE_SWAP_SELECT_TARGET: '选择交换全部手牌的目标',
    PEEK_HAND_SELECT_TARGET: '选择一名角色，偷看其一张手牌',
    CAVE_DUEL_SELECT_TARGET: '穴居人战争 · 选择一名有手牌的角色',
    DAMAGE_LINK_SELECT_TARGET: '两人一绳 · 选择一名角色建立链条',
    ROSE_THORN_SELECT_TARGET: '玫瑰倒刺 · 选择承受伤害的角色',
    MULTIPLY_SELECT_TARGET: '繁衍 · 选择传播黑山羊幼仔的目标',
    SHU_SELECT_TARGET: '选择获得黑山羊幼仔的角色',
    ETHEREALIZE_SELECT_TARGET: '选择一名相邻角色承受这次伤害',
  }[phase];
  if (!hint) return null;

  // Skill selection may still have a previous draw in the view.
  const isBewitch = phase === 'BEWITCH_SELECT_TARGET';
  const skill = ['HUNT_SELECT_TARGET', 'SWAP_SELECT_TARGET', 'MULTIPLY_SELECT_TARGET', 'SHU_SELECT_TARGET'].includes(phase);
  const card = isBewitch ? bewitchCard : skill ? null : drawReveal?.card;
  return (
    <div className="toe-target-prompt" data-ui-dialog="target-select" role="status">
      <strong>{hint}</strong>
      {card && <div>
        <span>{getCardDisplayKey(card)} {card.name}</span>
        {card.isGod ? getGodDisplaySubtitle(card) : card.desc}
        {isBewitch && <div>{getBewitchEffectDesc(card)}</div>}
      </div>}
    </div>
  );
}
