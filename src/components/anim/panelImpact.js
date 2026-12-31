import { _getZoomCompensatedRect } from '../../utils/dom';
import { DEFAULT_ANIMATION_IMPACT_MS } from '../../game/animationTiming';

const light = { HP_DAMAGE: '#ef7554', SAN_DAMAGE: '#bd9cef', HP_HEAL: '#f6d08b', SAN_HEAL: '#89d6d3' };

export function impactTime(anim) {
  return anim.impactAtMs ?? DEFAULT_ANIMATION_IMPACT_MS[anim.type];
}

// Only the queue writes displayStats. Animate the existing stat track and
// portrait, never their geometry or the root used to position other seats.
export function playPanelImpacts(anim, reducedMotion = false) {
  const animations = [];
  if (!light[anim?.type] || !anim.hitIndices?.length) return animations;
  const delay = impactTime(anim);
  const play = (element, frames, duration) => {
    if (!element?.animate) return;
    animations.push(element.animate(frames, { delay, duration, easing: 'linear', fill: 'none' }));
  };
  const resource = anim.type.split('_')[0];
  const healing = anim.type.endsWith('HEAL');
  const color = light[anim.type];
  for (const seat of anim.hitIndices) {
    const panel = document.querySelector(`[data-death-panel="${seat}"]`);
    if (!panel) continue;
    const track = panel.querySelector(`[data-stat-label="${resource}"] .toe-stat-track`);
    play(track, healing || reducedMotion ? [
      { filter: 'none' },
      { offset: .15, filter: `brightness(1.55) drop-shadow(0 0 4px ${color})` },
      { filter: 'none' },
    ] : [
      { filter: `brightness(2.7) drop-shadow(0 0 6px ${color})` },
      { offset: .22, filter: `brightness(1.8) drop-shadow(0 0 4px ${color})` },
      { filter: 'none' },
    ], healing ? 760 : 390);
    if (reducedMotion || healing) continue;
    const value = panel.querySelector(`[data-stat-label="${resource}"] .toe-stat-value:last-child`);
    play(value, [
      { scale: '1', filter: `drop-shadow(0 0 5px ${color})`, easing: 'ease-out' },
      { offset: .13, scale: '1.38', filter: `brightness(1.5) drop-shadow(0 0 3px ${color})`, easing: 'ease-out' },
      { offset: .55, scale: '1.05', filter: `drop-shadow(0 0 2px ${color})` },
      { scale: '1', filter: 'none' },
    ], 370);
    if (anim.type === 'HP_DAMAGE') {
      const box = _getZoomCompensatedRect(panel);
      const x = box.left + box.width / 2 - window.innerWidth / 2;
      const y = box.top + box.height / 2 - window.innerHeight / 2;
      const distance = Math.hypot(x, y) || 1;
      play(panel, [[0, 0], [.12, 7.5], [.4, -2.5], [.67, .85], [1, 0]].map(([offset, d]) => ({
        offset, translate: `${x * d / distance}px ${y * d / distance}px`, easing: 'ease-out',
      })), 280);
    } else if (anim.type === 'SAN_DAMAGE') {
      const portrait = panel.querySelector('.toe-coastal-portrait img');
      play(portrait, [
        { offset: 0, translate: '0px', filter: 'brightness(2.4) saturate(.15)' },
        { offset: .08, translate: '-4px', filter: 'brightness(1.6) saturate(.1) blur(1px)' },
        { offset: .18, translate: '2.5px', filter: 'brightness(.58) saturate(.2) blur(1.6px)' },
        { offset: .36, translate: '-1px', filter: 'brightness(1.4) saturate(.2) blur(.6px)' },
        { offset: .62, translate: '.5px', filter: 'brightness(.92) saturate(.5)' },
        { offset: 1, translate: '0px' },
      ], 560);
    }
  }
  return animations;
}
