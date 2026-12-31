export const SMOKE_COLS=[
  {x:'12%', d1:0,    d2:0.22},
  {x:'26%', d1:0.10, d2:0.30},
  {x:'41%', d1:0.05, d2:0.26},
  {x:'57%', d1:0.18, d2:0.38},
  {x:'72%', d1:0.08, d2:0.28},
];

export const FLOWER_CONFIGS=[
  // [side(-1=left,1=right), xOff, yOff, scale, hue, petals, delay, variant]
  [-1, 69, 71, .66, 36, 6, .69, 0],
  [-1, 98, 38, .43, 46, 5, .84, 1],
  [ 1, 64,-66, .52, 34, 7, .93, 2],
];

export const DICE_FACES=['⚀','⚁','⚂','⚃','⚄','⚅'];

export const ANIM_CFG={
  // HP_DAMAGE handled via per-character KnifeEffect, no fullscreen overlay needed
  // SAN_DAMAGE: per-panel only, no fullscreen cfg
  HP_HEAL:      {overlay:'rgba(3,12,3,0.90)', accent:'#4ade80', icon:'✚',  title:'创伤愈合'},
  SAN_HEAL:     {overlay:'rgba(8,3,18,0.90)', accent:'#a78bfa', icon:'☯',  title:'心神平复'},
  DECK_RESHUFFLE:{overlay:'rgba(4,9,15,0.88)', accent:'#c8a96e', icon:'↻',  title:'重洗弃牌堆'},
  // SKILL_SWAP/HUNT/BEWITCH use dedicated overlay components, not GenericAnimOverlay
  // DISCARD uses DiscardMoveOverlay, not GenericAnimOverlay
  DEATH:        {overlay:'rgba(12,2,2,0.96)', accent:'#ff2020', icon:'☠',  title:'死亡降临'},
  EARTHQUAKE:   {overlay:'rgba(10,8,5,0.92)', accent:'#d4b468', icon:'⚡',  title:'地动山摇'},
};
