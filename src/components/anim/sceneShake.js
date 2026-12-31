import { impactTime } from './panelImpact';

export const EARTHQUAKE_SHAKE_CYCLE_MS = 1250;
export const EARTHQUAKE_SHAKE_DURATION_MS = 2500;

export const EARTHQUAKE_SHAKE_STEPS = Object.freeze([
  [0, 0],
  [6.67, -5],
  [13.33, 5],
  [20, 0],
  [26.67, 4],
  [33.33, -4],
  [40, 0],
  [46.67, -5],
  [53.33, 5],
  [60, 0],
  [66.67, 4],
  [73.33, -4],
  [80, 0],
  [86.67, -3],
  [93.33, 3],
  [100, 0],
].map(step => Object.freeze(step)));

const GUILLOTINE_SHAKE_STEPS = [
  [0, 0, 0], [12, 2, 10], [29, -2, -5],
  [47, 1, 2.6], [68, 0, -1], [100, 0, 0],
];

function buildKeyframes(steps, easing = 'linear') {
  return Object.freeze(steps.map(([percent, x, y = 0]) => Object.freeze({
    offset: percent / 100,
    transform: `translate(${x}px, ${y}px)`,
    easing,
  })));
}

const GUILLOTINE_KEYFRAMES = buildKeyframes(GUILLOTINE_SHAKE_STEPS, 'ease-in-out');
const EARTHQUAKE_KEYFRAMES = buildKeyframes(EARTHQUAKE_SHAKE_STEPS);

// One impulse per event, even when several portraits are hit together.
const HP_IMPULSE = buildKeyframes([
  [0, 0, 0], [13, 3.5, -3], [34, -2, 1.6], [60, .8, -.6], [100, 0, 0],
], 'ease-out');
const SAN_IMPULSE = buildKeyframes([
  [0, 0, 0], [10, -2.8, 0], [22, 1.7, 0], [37, -.5, 0], [56, 1.1, 0], [100, 0, 0],
], 'ease-out');

function buildSpec(keyframes, duration, activeDuration, delay = 0) {
  return Object.freeze({
    keyframes,
    timing: Object.freeze({
      duration,
      // The worm uses a bounded window of their source curve.
      iterations: activeDuration / duration,
      delay,
      // CSS eased each keyframe interval, not the entire iteration timeline.
      easing: 'linear',
      fill: 'none',
    }),
  });
}

const GUILLOTINE_SHAKE = buildSpec(GUILLOTINE_KEYFRAMES, 220, 220, 120);
const EARTHQUAKE_SHAKE = buildSpec(EARTHQUAKE_KEYFRAMES, EARTHQUAKE_SHAKE_CYCLE_MS, EARTHQUAKE_SHAKE_DURATION_MS);
const BURROWING_WORM_SHAKE = buildSpec(EARTHQUAKE_KEYFRAMES, EARTHQUAKE_SHAKE_CYCLE_MS, 1620);

export function getSceneShakeSpec(anim, guillotineReady = true) {
  switch (anim?.type) {
    case 'HP_DAMAGE':
    case 'SAN_DAMAGE': {
      if (!anim.hitIndices?.length || globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
      const hp = anim.type === 'HP_DAMAGE';
      const duration = hp ? 195 : 255;
      return buildSpec(hp ? HP_IMPULSE : SAN_IMPULSE, duration, duration, impactTime(anim));
    }
    case 'GUILLOTINE':
      return anim.hitIndices?.length && guillotineReady ? GUILLOTINE_SHAKE : null;
    case 'EARTHQUAKE':
      return EARTHQUAKE_SHAKE;
    case 'BURROWING_WORM':
      return BURROWING_WORM_SHAKE;
    default:
      return null;
  }
}
