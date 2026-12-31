export const DAMAGE_ANIMATION_STYLES = `
  @keyframes sanMistGather {
    from { opacity:0; transform:scale(1.68); }
    67% { opacity:.46; transform:scale(1.12); }
    to { opacity:1; transform:scale(.69); }
  }
  @keyframes sanMistRelease {
    from { opacity:1; transform:scale(.69); }
    24% { opacity:.7; transform:scale(.98); }
    to { opacity:0; transform:scale(1.21); }
  }
  @keyframes sanEcho {
    0% { opacity:0; transform:scale(.62) rotate(0deg); }
    8% { opacity:1; }
    38% { opacity:.56; }
    100% { opacity:0; transform:scale(1.65) rotate(-42deg); }
  }
  @media (prefers-reduced-motion: reduce) {
    [data-stat-effect] { display:none; }
  }
  @keyframes healCross {
    0%   {opacity:0;   transform:translateY(0)   scale(0.4)}
    20%  {opacity:1;   transform:translateY(-4px) scale(1.1)}
    70%  {opacity:0.8; transform:translateY(-10px) scale(1.0)}
    100% {opacity:0;   transform:translateY(-18px) scale(0.7)}
  }
  @keyframes knifeStrike {
    0%   {transform:translate(0,0) rotate(-45deg); opacity:1;}
    70%  {transform:translate(-60px,60px) rotate(-45deg) scale(1.15); opacity:1;}
    80%  {transform:translate(-64px,64px) rotate(-45deg) scale(1.1); opacity:1;}
    100% {transform:translate(-64px,64px) rotate(-45deg) scale(0.9); opacity:0;}
  }
  @keyframes knifeStrikeGlobal {
    0%   {transform:translate(0,0) rotate(var(--angle)) scale(.8);opacity:0}
    30%  {opacity:1}
    96%  {opacity:1}
    100% {transform:translate(var(--tx),var(--ty)) rotate(var(--angle)) translateX(-14px);opacity:0}
  }
  @keyframes hitFlash { 0%{opacity:0} 20%{opacity:1} 100%{opacity:0} }
  @keyframes hitFlashGlobal {
    0% {opacity:0;transform:scale(.62)}
    7% {opacity:1;transform:scale(1)}
    35% {opacity:.55;transform:scale(1.07)}
    100% {opacity:0;transform:scale(1.15)}
  }
  @keyframes impactCut {
    0% {opacity:0;transform:translate(-50%,-50%) rotate(-38deg) scaleX(.2)}
    12% {opacity:1;transform:translate(-50%,-50%) rotate(-38deg) scaleX(.95)}
    100% {opacity:0;transform:translate(-50%,-50%) rotate(-38deg) scale(1.25,.2)}
  }
  @keyframes impactSpatter {
    0% {opacity:0;transform:translate(0,0) scale(.4)}
    10% {opacity:1}
    40% {opacity:.9;transform:translate(var(--dx),var(--dy)) scale(1)}
    100% {opacity:0;transform:translate(calc(var(--dx)*1.3),calc(var(--dy) + 19px)) scale(.55)}
  }
  @keyframes guillotineFall {
    0%   {transform:translateY(0)}
    100% {transform:translateY(var(--blade-dy))}
  }
  @keyframes guillotineFlash {
    0%   {opacity:1;transform:scale(1.08)}
    100% {opacity:0;transform:scale(0.96)}
  }
  @keyframes guillotineBloodFlash {
    0%   {opacity:1}
    60%  {opacity:0.6}
    100% {opacity:0}
  }
  @keyframes deathFragmentFly {
    0%   {transform:translate(0,0) rotate(0deg) scale(1);opacity:1}
    18%  {opacity:1}
    100% {transform:translate(var(--stx),var(--sty)) rotate(var(--srot)) scale(0.22);opacity:0}
  }
  @keyframes deathSparkFly {
    0%   {transform:translate(0,0) scale(0.7);opacity:0}
    15%  {transform:translate(calc(var(--stx) * 0.18),calc(var(--sty) * 0.18)) scale(1);opacity:1}
    100% {transform:translate(var(--stx),var(--sty)) scale(0.2);opacity:0}
  }
  @keyframes deathShockRing {
    0%   {transform:scale(0.16);opacity:0.95}
    55%  {opacity:0.64}
    100% {transform:scale(7.4);opacity:0}
  }
  @keyframes deathDustBloom {
    0%   {transform:scale(0.72);opacity:0.9}
    60%  {opacity:0.42}
    100% {transform:scale(1.34);opacity:0}
  }
  @keyframes panelRupture {
    0%   {opacity:1;transform:scale(1)}
    18%  {opacity:1;transform:scale(1.04) rotate(-0.6deg)}
    45%  {opacity:0.88;transform:scale(0.98) rotate(0.9deg)}
    100% {opacity:0;transform:scale(0.86) rotate(-1.4deg)}
  }
  @keyframes petrifySnapshotSettle {
    0%   {filter:brightness(0.92) contrast(1.08);transform:scale(1)}
    42%  {filter:brightness(1.02) contrast(1.18);transform:scale(1.012)}
    100% {filter:brightness(0.78) contrast(1.24) saturate(0.86);transform:scale(1)}
  }
  @keyframes petrifyDustBloom {
    0%,38% {opacity:0;transform:scale(0.9)}
    64%    {opacity:0.30;transform:scale(1.04)}
    100%   {opacity:0.18;transform:scale(1.18)}
  }
  .petrify-snapshot-panel {
    animation:petrifySnapshotSettle 2.35s ease-out forwards;
  }
  .petrify-snapshot-dust {
    position:absolute;
    inset:-10%;
    pointer-events:none;
    background:
      repeating-radial-gradient(circle at 30% 24%, rgba(190,198,178,0.18) 0 1px, transparent 1px 9px),
      repeating-radial-gradient(circle at 76% 68%, rgba(22,31,29,0.34) 0 1px, transparent 1px 11px);
    mix-blend-mode:multiply;
    animation:petrifyDustBloom 2.35s ease-out forwards;
  }
  @keyframes guillotineVig {
    0%   {background:rgba(0,0,0,0)}
    20%  {background:rgba(0,0,0,0.45)}
    50%  {background:rgba(10,0,0,0.55)}
    100% {background:rgba(0,0,0,0)}
  }
  @keyframes sliceEffect {
    0%{transform:rotate(calc(var(--slice-angle,30deg) + var(--cut-tilt,0deg) * 0.35)) translateX(-100%)}
    50%{transform:rotate(calc(var(--slice-angle,30deg) + var(--cut-tilt,0deg) * 0.35)) translateX(0%)}
    100%{transform:rotate(calc(var(--slice-angle,30deg) + var(--cut-tilt,0deg) * 0.35)) translateX(100%)}
  }
  @keyframes sliceFlash {
    0%{opacity:0}
    50%{opacity:1}
    100%{opacity:0}
  }
  @keyframes sliceLineFade {
    0%,30%{opacity:1}
    100%{opacity:0}
  }
  @keyframes bloodSpread {
    0%{opacity:0; transform:scale(0.8)}
    50%{opacity:1; transform:scale(1.2)}
    100%{opacity:0; transform:scale(1.5)}
  }
  @keyframes slideUp {
    0%{transform:rotate(0deg) translateY(0);opacity:1;filter:brightness(1)}
    28%{transform:rotate(calc(var(--pivot-rot) * 0.4)) translateY(-10px);opacity:0.96;filter:brightness(1.12)}
    100%{transform:rotate(var(--pivot-rot)) translateY(-30px);opacity:0;filter:brightness(0.55)}
  }
  @keyframes slideDown {
    0%{transform:rotate(0deg) translateY(0);opacity:1;filter:brightness(1)}
    24%{transform:rotate(calc(var(--pivot-rot) * 0.4)) translateY(10px);opacity:0.97;filter:brightness(1.14)}
    100%{transform:rotate(var(--pivot-rot)) translateY(30px);opacity:0;filter:brightness(0.55)}
  }
`;
