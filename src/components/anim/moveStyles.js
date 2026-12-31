import { CARD_FLIGHT_POSE } from './cardSizing';

// Screen travel has just two keyframes. The apex only affects lift and pitch,
// so easing over the arc never restarts the forward velocity at the midpoint.
function flight(name, { centered = false, lift = 18, fade, reveal = false } = {}) {
  const start = centered ? '-50% -50%' : '0 0';
  const end = centered ? 'calc(var(--tx) - 50%) calc(var(--ty) - 50%)' : 'var(--tx) var(--ty)';
  return `
  @keyframes ${name} {
    0% { translate:${start}; transform:translateY(0) ${CARD_FLIGHT_POSE.from}; opacity:${reveal ? 0 : 1} }
    ${reveal ? '16% { opacity:1 }' : ''}
    ${reveal ? 32 : 55}% { transform:translateY(calc(-${lift}px * var(--flight-arc, 1))) ${CARD_FLIGHT_POSE.mid} }
    ${fade != null ? '88% { opacity:1 }' : ''}
    ${reveal ? '58%, ' : ''}100% { translate:${end}; transform:translateY(0) ${CARD_FLIGHT_POSE.to}; opacity:${fade ?? 1} }
  }`;
}

export const MOVE_ANIMATION_STYLES = `
  ${flight('cardTravelToPlayer', { lift: 20 })}
  ${flight('discardCardFlyCustom', { centered: true, fade: .7 })}
  ${flight('cardTransferFly', { lift: 16, fade: 0 })}
  ${flight('huntRevealCardFly', { reveal: true })}
  ${flight('buryToDeckPath', { lift: 26, fade: 0 })}
  @keyframes discardBgFade {
    0%   {opacity:0}
    20%  {opacity:1}
    80%  {opacity:0.8}
    100% {opacity:0}
  }
  @keyframes moveOverlayBgFade {
    0% { opacity: 0; }
    18% { opacity: 1; }
    100% { opacity: 0; }
  }
  @keyframes buryToDeckDepth {
    0%, 56% { z-index: 6; }
    57%, 100% { z-index: 2; }
  }
  @keyframes buryToDeckOverlayDepth {
    0%, 56% { z-index: 992; }
    57%, 100% { z-index: 1; }
  }
`;
