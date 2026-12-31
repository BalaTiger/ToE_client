import { useEffect, useMemo, useRef, useState } from 'react';
import { BattleScreen } from '../components/battle/BattleScreen';
import { applyGameGamma } from '../ui/gameLayers';
import { buildGammaFilter } from '../hooks/useGamePreferences';
import { RoomModal, LobbyModal, PrivacyToggleModal, TutorialOverlay, ConnectionErrorModal, DebugControls } from '../components/lobby';
import { AboutModal, RoadmapModal, FullLogModal } from '../components/modals';
import { GLOBAL_STYLES } from '../components/GlobalStyles';
import { CARD_FACE_RATIO } from '../components/cards/CardFaceAssets';
import { CardFaceTooltip, DDCard } from '../components/cards';
import { DiscardOverlay } from '../components/board';
import { OnlineOptionsDialog } from '../components/start/OnlineOptionsDialog';
import { GameResultScreen } from '../components/result/GameResultScreen';
import { GodResurrectionAnim, TreasureMapAnim, RoleRevealAnim } from '../components/anim/WinAnims';
import { GameLayerPortal } from '../ui/GameLayerPortal';
import { CardTransferOverlay } from '../components/anim/MoveOverlays';
import { CardDrawFlight } from '../components/anim/CardFlipAnim';
import { GlobalAnimLayer } from '../components/anim/GlobalAnimLayer';
import { GuillotineAnim, KnifeEffect, PetrifyAnim } from '../components/anim/DamageEffects';
import { SanMistOverlay } from '../components/anim/SkillOverlays';
import { FIXED_ZONE_CARD_VARIANTS_BY_KEY, GOD_DEFS, INSPECTION_DECK, createBlackGoatYoungCard, createTsathogguaSlimeCard } from '../constants/card';
import { getBattleTheme, getBattleBackgroundImage, SAILING_DURATION_MS } from '../constants/theme';
import { RINFO } from '../game/setup';
import { buildPhaseUiState } from '../game/phaseUi';
import { TUTORIAL_FLOW, getTutorialStep } from '../game/tutorialScenario';
import { useBattleResponsiveLayout } from '../hooks/useBattleResponsiveLayout';
import { useDamageAnimationEffects } from '../hooks/useDamageAnimationEffects';
import { useGlobalShakeEffects } from '../hooks/useGlobalShakeEffects';
import { impactTime } from '../components/anim/panelImpact';
import { applyStatAnimationImpact } from '../game/statEvents';
import { buildPublicUrl } from '../utils/url';
import { getPileCardAnchor, getPlayerHandCardAnchor, getRevealCardAnchor } from '../utils/dom';
import './VisualGallery.css';

const SCENES = [
  ['battle', '行动阶段', '对局'],
  ['battle-camera', '探索运镜 · 背景溢出检查', '对局'],
  ['role', '选择本局身份', '对局'],
  ['battle-mp', '联机行动与倒计时', '对局'],
  ['battle-spectate', '死亡旁观', '对局'],
  ['battle-status', '信仰、翻面与状态标记', '对局'],
  ['battle-coastal', '遗迹航路 · 信仰、状态与五张手牌', '对局'],
  ['battle-coastal-sailing', '遗迹航路 · 行船、浪花与湿润', '对局'],
  ['battle-coastal-small', '遗迹航路 · 两张手牌靠近按钮', '对局'],
  ['battle-coastal-many', '遗迹航路 · 八张手牌与累积区域牌', '对局'],
  ['battle-coastal-effects', '遗迹航路 · 场上持续效果与亮牌', '对局'],
  ['battle-coastal-zhu', '遗迹航路 · 烛九阴二级侧抽亮牌', '对局'],
  ['battle-coastal-clarity', '遗迹航路 · 信仰标签与长效果文字', '对局'],
  ['battle-ai', '等待其他旅者行动', '对局', 'AI_TURN'],
  ['battle-crowded', '七名其他角色 · 回合置顶', '对局', 'AI_TURN'],
  ['battle-full', '十一名其他角色 · 满员拱形', '对局', 'AI_TURN'],
  ['battle-opponents-4', '四名其他角色 · 全部完整', '对局', 'AI_TURN'],
  ['battle-opponents-5', '五名其他角色 · 简化阈值', '对局', 'AI_TURN'],
  ['battle-opponents-11', '十一名其他角色 · 简化、展开与交叠', '对局', 'AI_TURN'],
  ['battle-empty', '空手牌', '对局'],
  ['discard', '超出手牌上限 · 选择弃牌', '对局', 'DISCARD_PHASE'],
  ['hunt-reveal', '追捕 · 亮出手牌', '对局', 'PLAYER_REVEAL_FOR_HUNT'],
  ['hunt-wait', '追捕 · 等待亮牌', '对局', 'HUNT_WAIT_REVEAL'],
  ['hunt-confirm', '追捕 · 匹配与放弃', '对局', 'HUNT_CONFIRM'],
  ['bury-alive', '活埋 · 手牌选择', '对局', 'BURY_ALIVE_SELECT'],
  ['ignite-torch', '引燃火炬 · 手牌选择', '对局', 'IGNITE_TORCH_DISCARD'],
  ['albino-creature', '白化生物 · 火焰牌响应', '对局', 'ALBINO_CREATURE_SELECT_CARD'],
  ['cave-duel-card', '穴居人战争 · 手牌选择', '对局', 'CAVE_DUEL_SELECT_CARD'],
  ['cave-duel-wait', '穴居人战争 · 等待亮牌', '对局', 'CAVE_DUEL_WAIT_REVEAL'],
  ['swap-give', '掉包 · 交回一张牌', '对局', 'SWAP_GIVE_CARD'],
  ['bewitch-card', '蛊惑 · 选择手牌', '对局', 'BEWITCH_SELECT_CARD'],
  ['pause', '单人暂停', '系统'],
  ['exit', '退出对局确认', '系统'],
  ['reconnect', '恢复当前对局连接', '系统'],
  ['connection-error', '连接失败', '系统'],
  ['settings', '视听设置', '系统'],
  ['emoji', '联机表情选择', '系统'],
  ['announcement', '服务器公告', '系统'],
  ['online', '联机入口 · 创建与加入', '联机'],
  ['online-loading', '联机入口 · 连接中', '联机'],
  ['online-rename', '联机用户名编辑', '联机'],
  ['online-rename-cooldown', '联机改名 · 冷却中', '联机'],
  ['online-special-name', '联机用户名 · 特殊名字', '联机'],
  ['lobby', '游戏大厅 · 房间列表', '联机'],
  ['lobby-empty', '游戏大厅 · 暂无房间', '联机'],
  ['lobby-loading', '游戏大厅 · 加载中', '联机'],
  ['room', '联机房间 · 房主未准备', '联机'],
  ['room-ready', '联机房间 · 已准备', '联机'],
  ['room-member', '联机房间 · 成员视角', '联机'],
  ['room-private', '联机房间 · 私密', '联机'],
  ['room-start', '联机房间 · 开始倒计时', '联机'],
  ['room-kick', '联机房间 · 准备截止倒计时', '联机'],
  ['privacy', '公开房间确认', '联机'],
  ['draw', '区域探寻 · 取舍', '决策', 'DRAW_REVEAL'],
  ['draw-wait', '区域探寻 · 等待他人', '决策', 'DRAW_REVEAL'],
  ['draw-error', '区域探寻 · 可重试错误', '决策', 'DRAW_REVEAL'],
  ['god', '邪神降临 · 信仰', '决策', 'GOD_CHOICE'],
  ['god-keep', '邪祀者 · 邪神收入手牌', '决策', 'GOD_CHOICE'],
  ['god-upgrade', '邪神之力升级', '决策', 'GOD_CHOICE'],
  ['god-convert', '改信新神', '决策', 'GOD_CHOICE'],
  ['god-forced', '被迫改信', '决策', 'GOD_CHOICE'],
  ['god-wait', '邪神降临 · 等待他人', '决策', 'GOD_CHOICE'],
  ['dodge', '寻宝者闪避选择', '决策', 'TREASURE_DODGE_DECISION'],
  ['dodge-aoe', '群体效果闪避', '决策', 'TREASURE_AOE_DODGE_DECISION'],
  ['dodge-wait', '群体效果 · 等待闪避', '决策', 'TREASURE_AOE_DODGE_DECISION'],
  ['nya-borrow', '千人千貌 · 借用身份', '决策', 'NYA_BORROW'],
  ['zhu-hide', '衔烛照幽 · 藏到牌底', '决策'],
  ['zhu-wait', '衔烛照幽 · 等待他人', '决策'],
  ['slime', '赐福黏液 · HP/SAN 平分', '决策', 'TSG_SLIME_BALANCE'],
  ['slime-wait', '赐福黏液 · 等待他人', '决策', 'TSG_SLIME_BALANCE'],
  ['etherealize', '半物质化 · 转移伤害', '决策', 'ETHEREALIZE_DECISION'],
  ['etherealize-chain', '半物质化 · 连续转移', '决策', 'ETHEREALIZE_DECISION'],
  ['etherealize-wait', '半物质化 · 等待他人', '决策', 'ETHEREALIZE_DECISION'],
  ['tortoise', '灵龟卜祝 · 选择编号', '决策', 'TORTOISE_ORACLE_SELECT'],
  ['tortoise-wait', '灵龟卜祝 · 等待他人', '决策', 'TORTOISE_ORACLE_SELECT'],
  ['peek', '血之窥探', '决策'],
  ['first-come', '先到先得 · 选牌', '决策', 'FIRST_COME_PICK_SELECT'],
  ['first-come-wait', '先到先得 · 等待他人', '决策', 'FIRST_COME_PICK_SELECT'],
  ['grave-dig', '掘墓 · 选邪神牌', '决策', 'GRAVE_DIG_SELECT'],
  ['grave-dig-wait', '掘墓 · 等待他人', '决策', 'GRAVE_DIG_SELECT'],
  ['same-abyss', '同归深渊 · 手牌或 HP', '决策', 'SAME_ABYSS_SELECT'],
  ['same-abyss-wait', '同归深渊 · 等待他人', '决策', 'SAME_ABYSS_SELECT'],
  ['sphinx', '斯芬克斯 · 猜测牌堆', '决策', 'SPHINX_GUESS'],
  ['sphinx-wait', '斯芬克斯 · 等待他人', '决策', 'SPHINX_GUESS'],
  ['decipher', '解读石刻 · 卡牌分配', '决策', 'DECIPHER_STONE_CARVING'],
  ['decipher-wait', '解读石刻 · 等待他人', '决策', 'DECIPHER_STONE_CARVING'],
  ['swap-blind', '掉包 · 暗抽选择', '目标'],
  ['swap-shuffle', '掉包 · 洗牌', '目标'],
  ['swap-public', '掉包 · 公开手牌选择', '目标', 'SWAP_SELECT_TARGET_CARD'],
  ['hunt-public', '追捕 · 死者手牌选择', '目标', 'HUNT_SELECT_CARD_FROM_PUBLIC'],
  ...[
    ['swap', '掉包', 'SWAP_SELECT_TARGET'], ['hunt', '追捕', 'HUNT_SELECT_TARGET'],
    ['bewitch', '蛊惑', 'BEWITCH_SELECT_TARGET'], ['zone-swap', '交换手牌', 'ZONE_SWAP_SELECT_TARGET'],
    ['peek', '血之窥探', 'PEEK_HAND_SELECT_TARGET'], ['cave-duel', '穴居人战争', 'CAVE_DUEL_SELECT_TARGET'],
    ['damage-link', '两人一绳', 'DAMAGE_LINK_SELECT_TARGET'], ['rose-thorn', '玫瑰倒刺', 'ROSE_THORN_SELECT_TARGET'],
    ['multiply', '繁衍', 'MULTIPLY_SELECT_TARGET'], ['shu', '黑山羊幼仔', 'SHU_SELECT_TARGET'],
    ['etherealize', '半物质化', 'ETHEREALIZE_SELECT_TARGET'],
  ].map(([id, title, phase]) => [`target-${id}`, `${title} · 目标选择`, '目标', phase]),
  ['about', '关于游戏与规则', '信息'],
  ['roadmap', '版本更新计划', '信息'],
  ['full-log', '完整游戏日志', '信息'],
  ['full-log-empty', '完整游戏日志 · 空状态', '信息'],
  ['discard-pile', '弃牌堆浏览', '信息'],
  ['card-zone-detail', '区域牌详情', '信息'],
  ['card-god-detail', '邪神牌详情与等级', '信息'],
  ['card-clarity', '卡牌清晰度 · 82 / 124 / 196 / 300 px', '信息'],
  ['tutorial-welcome', '教学欢迎', '教学'],
  ['soft-rest', '休息提示', '教学'],
  ['soft-flip', '翻面提示', '教学'],
  ...Object.values(TUTORIAL_FLOW).filter(step => {
    const definition = getTutorialStep(step);
    return definition?.id === step && !definition.auto;
  }).map(step => [`tutorial-${step}`, getTutorialStep(step).title, '教学', null, step]),
  ['treasure-win', '寻宝者 · 藏宝图揭示', '演出'],
  ['treasure-wait', '藏宝图 · 等待获胜者', '演出'],
  ['flight-self-discard', '卡牌飞行 · 自己 → 弃牌堆', '演出'],
  ['flight-opponent-self', '卡牌飞行 · 对手 → 自己', '演出'],
  ['flight-self-opponent', '卡牌飞行 · 自己 → 对手', '演出'],
  ['flight-pile-self', '卡牌飞行 · 牌堆 → 自己', '演出'],
  ['flight-pile-opponent', '卡牌飞行 · 牌堆 → 其他角色', '演出'],
  ['flight-reveal-self', '收入手牌 · 全程正面', '演出'],
  ['flight-reveal-opponent', '收入手牌 · 全程背面', '演出'],
  ['resurrection', '邪神复活', '演出'],
  ['dice-rest', '桌游骰子 · 双骰休息', '演出'],
  ['impact-hp', '受击 · HP', '演出'],
  ['impact-san', '受击 · SAN', '演出'],
  ['reveal-ordinary', '翻牌 · 普通牌', '演出', 'DRAW_REVEAL'],
  ['reveal-omen', '翻牌 · 负面查验', '演出'],
  ['reveal-god', '翻牌 · 邪神', '演出'],
  ['dice-single', '桌游骰子 · 单骰检定', '演出'],
  ...Object.keys(RINFO).map((role, i) => [`role-reveal-${i}`, `身份揭示 · ${role}`, '演出']),
  ['result-treasure', '结算 · 寻宝者获胜', '结算'],
  ['result-treasure-other', '结算 · 其他寻宝者获胜', '结算'],
  ['result-treasure-joint', '结算 · 两名寻宝者共同获胜', '结算'],
  ['result-hunter', '结算 · 追猎者获胜', '结算'],
  ['result-cultist', '结算 · 邪祀者获胜', '结算'],
  ['result-other-team', '结算 · 其他阵营获胜', '结算'],
  ['result-defeat', '结算 · 英魂殒落', '结算'],
  ['result-all-dead', '结算 · 全员覆灭', '结算'],
  ['result-mp', '结算 · 返回联机房间', '结算'],
  ['debug-settings', '本地调试设置', '开发'],
];

const LOG = [
  '游戏开始。每人获得四张初始手牌。', '── 第 3 回合 · 你 ──',
  '你摸到了【A2 神圣菇肉】。', '你选择收入手牌。', '你恢复了 3 HP。',
  '艾伦信仰了克苏鲁，获得邪神之力 Lv.1。', '贝拉已亮明追猎者身份。',
  '你发动【掉包】，从艾伦的手牌中暗抽一张。', '轮到你行动了。',
];
const noop = () => {};
const truth = () => true;
const localSeat = index => index === 0;
const godCard = (key, index = 0) => ({ id: `gallery-god-${key}-${index}`, isGod: true, godKey: key, name: GOD_DEFS[key].name, power: GOD_DEFS[key].power });
const ZONES = Object.entries(FIXED_ZONE_CARD_VARIANTS_BY_KEY).map(([key, variants], i) => ({
  ...variants.find(card => card.expansion === '地神的潜影'), key, letter: key[0], num: Number(key[1]), id: `gallery-zone-${i}`,
}));
const GODS = ['CTH', 'NYA', 'ZHU'].map(godCard);
const PREVIEW_ANIMS = {
  'impact-hp': { type: 'HP_DAMAGE', hitIndices: [2],
    statEvents: [{ id: 'gallery-hp', type: 'HP_LOSS', target: 2, from: { hp: 10 }, to: { hp: 7 } }] },
  'impact-san': { type: 'SAN_DAMAGE', hitIndices: [2],
    statEvents: [{ id: 'gallery-san', type: 'SAN_LOSS', target: 2, from: { san: 6 }, to: { san: 4 } }] },
  'reveal-ordinary': { type: 'DRAW_CARD', card: ZONES.find(c => c.polarity !== 'negative'), targetPid: 0 },
  'reveal-omen': { type: 'DRAW_CARD', card: INSPECTION_DECK.find(c => c.type === 'negative'), targetPid: 0 },
  'reveal-god': { type: 'DRAW_CARD', card: GODS[0], targetPid: 0 },
  'dice-single': { type: 'DICE_ROLL', d1: 4, d2: 0, rollerName: '你', dodgeSuccess: true },
  'dice-rest': { type: 'DICE_ROLL', d1: 4, d2: 6, rollerName: '你' },
};
const TREASURE_HAND = ['A1', 'B2', 'C3', 'D4'].map(key => ZONES.find(card => card.key === key));

function makeState(scene, expansionKey) {
  const id = scene[0];
  const waiting = id.endsWith('-wait');
  const tutorial = scene[4] ? getTutorialStep(scene[4]) : null;
  const phase = scene[3] || ({ drawRevealKeepButton: 'DRAW_REVEAL', godKeepHandButton: 'GOD_CHOICE', dodgeRollButton: 'TREASURE_DODGE_DECISION' }[tutorial?.highlight]) || 'ACTION';
  const players = ['你', '艾伦', '贝拉', '卡洛斯', '黛安娜'].map((name, i) => ({
    id: i, name, role: ['寻宝者', '邪祀者', '追猎者', '寻宝者', '邪祀者'][i],
    hp: [7, 8, 10, 5, 6][i], san: [8, 5, 6, 9, 7][i], roleRevealed: i === 2,
    hand: [...ZONES.slice(i, i + 3), godCard(i === 0 ? 'CTH' : 'NYA', i)],
    zoneCards: [], godZone: [], isDead: false, isResting: false, godEncounters: 2,
    godEncounterCount: 2, godName: i === 1 ? 'CTH' : null, godLevel: i === 1 ? 1 : 0,
    hasBelievedGod: i === 1, peekMemories: {}, handLimitDecrease: 0,
  }));
  const opponentCount = id.startsWith('battle-opponents-') ? Number(id.split('-').at(-1)) : null;
  if (id === 'battle-crowded' || id === 'battle-full' || opponentCount != null) {
    const extra = ['伊芙', '芬恩', '乔安', '赫伯特', '伊莎', '杰克', '凯伦'];
    for (const name of extra.slice(0, opponentCount != null ? opponentCount - 4 : id === 'battle-full' ? 7 : 3)) {
      const index = players.length;
      players.push({ ...players[4], id: index, name, hand: ZONES.slice(1, 5).map((card, i) => ({ ...card, id: `gallery-seat-${index}-${i}` })) });
    }
  }
  if (opponentCount != null) {
    Object.assign(players[0], { godName: 'ZHU', godLevel: 2, hasBelievedGod: true, etherealizeStacks: 2 });
    Object.assign(players[1], { godLevel: 2, poisonStacks: 2, etherealizeStacks: 1 });
    players[1].hand.push({ ...createBlackGoatYoungCard(), id: 'gallery-roster-young' });
    Object.assign(players[2], { revealHand: true, godName: 'ZHU', godLevel: 2, hasBelievedGod: true });
    Object.assign(players[3], { isDead: true, _petrified: true, hp: 0, roleRevealed: true });
    if (opponentCount === 11) players[11].godEncounters = 10;
  }
  if (id === 'god-keep') players[0].role = '邪祀者';
  if (scene[4]?.startsWith('hunter')) players[0].role = '追猎者';
  if (scene[4]?.startsWith('cultist')) players[0].role = '邪祀者';
  if (id === 'god-upgrade') Object.assign(players[0], { godName: 'CTH', godLevel: 1 });
  if (id === 'god-convert' || id === 'god-forced') Object.assign(players[0], { godName: 'NYA', godLevel: 1 });
  if (id === 'nya-borrow') {
    Object.assign(players[0], { godName: 'NYA', godLevel: 2 });
    players[2].isDead = true;
    players[3].isDead = true;
  }
  if (id === 'battle-spectate') players[0].isDead = true;
  if (id === 'battle-empty') players[0].hand = [];
  if (id === 'treasure-win') players[0].hand = TREASURE_HAND;
  if (id === 'treasure-wait') players[1].hand = TREASURE_HAND;
  if (id === 'ignite-torch') players[0].hand.push({ ...ZONES[4], id: 'gallery-ignite-fifth' });
  if (id === 'battle-status') {
    Object.assign(players[0], { godName: 'APO', godLevel: 3, hasBelievedGod: true, isResting: true, etherealizeStacks: 2, poisonStacks: 3,
      zoneCards: [{ id: 'gallery-self-status-zone', type: 'blankZone', name: '空白区域牌', isZone: true }] });
    players[0].hand = [...players[0].hand, { ...createBlackGoatYoungCard(), id: 'gallery-young' }, { ...createTsathogguaSlimeCard(), id: 'gallery-slime' }];
    players[1].isResting = true;
    Object.assign(players[2], { disableSkill: true, godName: 'ZHU', godLevel: 2 });
    Object.assign(players[3], { isDead: true, hp: 0, roleRevealed: true });
  }
  if (id.startsWith('battle-coastal')) {
    Object.assign(players[0], {
      hp: 8, san: 6, godName: 'SHU', godLevel: 1, hasBelievedGod: true,
      etherealizeStacks: 2, poisonStacks: 1,
      hand: [
        ...['A3', 'B3', 'D3', 'D4'].map(key => ZONES.find(card => card.key === key)),
        { ...createBlackGoatYoungCard(), id: 'gallery-coastal-young-0' },
      ],
    });
    players.slice(1).forEach(player => {
      player.hand = [...player.hand.slice(0, 3), { ...createBlackGoatYoungCard(), id: `gallery-coastal-young-${player.id}` }];
    });
    if (id === 'battle-coastal-small') players[0].hand = players[0].hand.slice(0, 2);
    if (id === 'battle-coastal-effects') players[0].godName = 'ZHU';
    if (id === 'battle-coastal-zhu') Object.assign(players[0], { godName: 'ZHU', godLevel: 2 });
    if (id === 'battle-coastal-clarity') Object.assign(players[0], {
      godName: null, godLevel: 0, hasBelievedGod: false,
      hand: [godCard('SHU', 0), ZONES.find(card => card.key === 'A3'), godCard('SHU', 1), godCard('VRI')],
    });
    if (id === 'battle-coastal-many') {
      players[0].hand.push(...ZONES.slice(8, 11));
      players[0].zoneCards = Array.from({ length: 4 }, (_, index) => ({ id: `gallery-coastal-zone-${index}`, type: 'blankZone', name: '空白区域牌' }));
      Object.assign(players[1], { isResting: true, godLevel: 2, godEncounters: 8, etherealizeStacks: 2, poisonStacks: 3 });
      players[1].zoneCards = [{ id: 'gallery-coastal-opponent-zone', type: 'blankZone', name: '空白区域牌' }];
    }
  }
  if (id === 'discard') players[0].hand.push(...ZONES.slice(8, 11));
  if (id === 'swap-public' || id === 'hunt-public') players[1].revealHand = true;
  const targetIdx = waiting ? 1 : 0;
  return {
    players, phase, expansionKey, currentTurn: opponentCount != null ? 4 : id === 'battle-crowded' || id === 'battle-full' ? 2 : waiting || id === 'battle-ai' ? 1 : 0, turn: 3, turnDirection: 1,
    deck: ZONES, discard: [...ZONES.slice(9, 13), GODS[1]], inspectionDeck: INSPECTION_DECK,
    petrifyingFormula: id === 'battle-coastal-effects' ? { active: true, progress: 4 } : null,
    apophisNight: id === 'battle-coastal-effects' ? { active: true, count: 7, limit: 12 } : null,
    inspectionDiscard: [], log: LOG, skillUsed: false, restUsed: false, multiplyUsed: false,
    huntAbandoned: [], godFromHandUsed: false, godTriggeredThisTurn: false, selectedCard: 0,
    _isMP: waiting || ['battle-mp', 'emoji', 'exit', 'reconnect'].includes(id),
    drawReveal: { card: id === 'reveal-ordinary' ? PREVIEW_ANIMS[id].card : ZONES[0],
      needsDecision: true, drawerName: waiting ? '艾伦' : '你', drawerIdx: targetIdx },
    abilityData: {
      godCard: GODS[0], drawerIdx: targetIdx, forcedConvert: id === 'god-forced',
      targetIdx, playerIndex: targetIdx, actorIdx: 1, afterHp: 4, afterSan: 8, lostHp: 3, lostSan: 1,
      ...(id === 'etherealize-chain' ? { viaEtherealizeFrom: 2 } : {}),
      revealedCards: ZONES.slice(0, 3), selectableKeys: ['A', '2'], pickOrder: [targetIdx, 2, 3], pickIndex: 0,
      godCards: GODS, targetHandCount: 6, actorHandCount: 3, discardCount: 3,
      discardSelected: id === 'discard' ? [1, 2] : [], buryAliveSelectedIndex: 1, igniteTorchSelectedIndex: 2,
      fireCardIds: [ZONES[0].id], bewitchCard: GODS[0], swapTi: 1, huntTi: 1, revCard: ZONES[0],
      takenCard: ZONES[3], caveDuelSource: 1, caveDuelTarget: 0, targets: [0, 1, 2], targetIndex: 0,
    },
  };
}

const CALLBACK_NAMES = `handleUiSfxCapture leaveMultiplayerMatchToStart handleAIClick handleMyCardClick useAbility doRest endTurn cancelAction huntConfirm confirmDiscard confirmBuryAliveSelection confirmIgniteTorchDiscard handleZhuHideDrawnCard handleZhuHideGodCard handleZhuHideTopCardDuringSphinx handleZhuHideAiDrawCard handleDrawKeepFromModal handleDrawDiscardFromModal handleTreasureDodgeRoll handleTreasureDodgeSkip handleTreasureAOEDodgeRoll handleTreasureAOEDodgeSkip resolveTsathogguaSlimeBalance resolveEtherealizeRedirect firstComePickSelectCard graveDigSelectGod sameAbyssSelect sphinxGuess tortoiseOracleSelect decipherStoneCarvingConfirm swapSelectTargetCard huntSelectCardFromPublic handleSwapBlindDrawSelect confirmRoleSelection resetDisconnectedToStart setPrivatePeek setEmojiButtonPos setShowEmojiPicker handleEmojiClick godResolvePlayer nyaBorrow nyaSkip setGs setAnim setPreparingSoftGuideId setPendingSoftGuideId setSoftGuideSpotlights setTutorialStep advanceTutorialStep handleTutorialResultNext completeTutorial _onRoleRevealDone handleGamma handleMusicVolume handleSfxVolume handleTutorialTreasureMapConfirm markLocalTreasureMapShown setLocalDebugMode`.split(' ');

function BattleFixture({ scene, expansionKey, onAction, onScene }) {
  const layout = useBattleResponsiveLayout();
  const [rosterTurn, setRosterTurn] = useState(null);
  const [faithPreview, setFaithPreview] = useState('');
  const [sailingPreview, setSailingPreview] = useState(0);
  const [sailingActive, setSailingActive] = useState(false);
  const [wetComparison, setWetComparison] = useState('live');
  useEffect(() => {
    if (!sailingPreview) return;
    const timer = setTimeout(() => setSailingActive(false), SAILING_DURATION_MS);
    return () => clearTimeout(timer);
  }, [sailingPreview]);
  const [deathPreview, setDeathPreview] = useState(null);
  const anim = PREVIEW_ANIMS[scene[0]];
  const { sceneShake } = useGlobalShakeEffects({ anim });
  const [impactShown, setImpactShown] = useState(false);
  useEffect(() => {
    if (!anim?.statEvents) return;
    const timer = setTimeout(() => setImpactShown(true), impactTime(anim));
    return () => clearTimeout(timer);
  }, [anim]);
  const { guillotineTargets, petrifyTargets, knifeTargets, sanTargets, hitIndices, sanHitIndices } =
    useDamageAnimationEffects({ anim: deathPreview || anim });
  useEffect(() => {
    if (!deathPreview || ![...guillotineTargets, ...petrifyTargets].length) return undefined;
    const timeout = setTimeout(() => setDeathPreview(null), deathPreview.type === 'GUILLOTINE' ? 1400 : 3200);
    return () => clearTimeout(timeout);
  }, [deathPreview, guillotineTargets, petrifyTargets]);
  const state = useMemo(() => {
    const fixture = makeState(scene, expansionKey);
    if (faithPreview) {
      const [godName, level] = faithPreview.split(':');
      fixture.players[0] = { ...fixture.players[0], godName, godLevel: Number(level) };
    }
    return rosterTurn == null ? fixture : { ...fixture, currentTurn: rosterTurn, phase: rosterTurn === 0 ? 'ACTION' : 'AI_TURN' };
  }, [scene, expansionKey, rosterTurn, faithPreview]);
  const [rects, setRects] = useState({});
  const [preferences, setPreferences] = useState({ gamma: 1, musicVolume: 0.6, sfxVolume: 0.8 });
  useEffect(() => {
    applyGameGamma(buildGammaFilter(preferences.gamma));
    return () => applyGameGamma('');
  }, [preferences.gamma]);
  const [refs] = useState(() => ({
    ...Object.fromEntries(['skillButtonRef', 'drawRevealKeepButtonRef', 'godKeepHandButtonRef', 'dodgeRollButtonRef', 'swapBlindHandRef'].map(name => [name, { current: null }])),
    mobileGodCardRefs: { current: new Map() }, animQueueRef: { current: [] }, pendingGsRef: { current: null },
  }));
  const id = scene[0];
  const deathPreviewPlayer = state.players.find(player => player.id > 0 && player.id !== state.currentTurn && !player.isDead);
  const waiting = id.endsWith('-wait');
  const effectiveHandLimit = id.startsWith('battle-coastal') ? 4 : 5;
  const [sharedExitConfirm, setSharedExitConfirm] = useState(() => id === 'exit'
    ? { message: '对局还在进行中，是否退出对局并离开房间？' } : null);
  const [isSoloPaused, setIsSoloPaused] = useState(id === 'pause');
  const requestExitMatch = () => setSharedExitConfirm({ message: state._isMP
    ? '对局还在进行中，是否退出对局并离开房间？'
    : '当前对局将结束，是否退出并返回主界面？' });
  const theme = getBattleTheme(expansionKey);
  const callbacks = Object.fromEntries(CALLBACK_NAMES.map(name => [name, () => onAction(`已确认「${scene[1]}」`)]));
  const phaseUi = buildPhaseUiState({
    gs: state, phase: state.phase, me: state.players[0], currentTurnPlayer: state.players[state.currentTurn],
    effectiveHandLimit, isSpectating: id === 'battle-spectate', isVisualPlayerTurn: !waiting,
    localCurrentTurn: state.currentTurn === 0, decisionContext: { localCanAct: !waiting, ownerSeats: [state.currentTurn] },
    local: Object.fromEntries('swapGive huntConfirm huntTarget treasureDodge igniteTorch decipherStone albinoCreature slimeBalance etherealizeDecision etherealizeTarget godChoice nyaBorrow drawDecision caveDuel graveDig buryAlive sameAbyss sphinxGuess damageLinkSelect'.split(' ').map(key => [key, !waiting])),
  });

  useEffect(() => {
    const handle = requestAnimationFrame(() => {
      const selectors = {
        panelRect: '[data-pid="0"]', roleTextRect: '[data-pid="0"]', handAreaRect: '[data-hand-area]',
        tutorialHandCardRect: '[data-self-hand-card]', handCardsRect: '[data-self-hand-strip]',
        aiPanelAreaRect: '[data-pid="1"]', opponentSanBarRect: '[data-pid="1"]', opponentHpBarRect: '[data-pid="1"]',
        singleOpponentRect: '[data-pid="1"]', opponentGodStatusRect: '[data-pid="1"]', deckAreaRect: '[data-deck-pile]',
      };
      setRects(Object.fromEntries(Object.entries(selectors).map(([name, selector]) => [name, document.querySelector(selector)?.getBoundingClientRect()])));
      setRects(old => ({ ...old, ...Object.fromEntries(['skillButton', 'drawRevealKeepButton', 'godKeepHandButton', 'dodgeRollButton', 'swapBlindHand'].map(name => [`${name}Rect`, refs[`${name}Ref`].current?.getBoundingClientRect()])) }));
    });
    return () => cancelAnimationFrame(handle);
  }, [scene, layout.vw, layout.vh, refs]);

  const stats = state.players.map(({ hp, san }) => ({ hp, san }));
  const baseProps = {
    ...layout, ...callbacks, ...refs, ...rects,
    gs: state, me: state.players[0], visualMe: state.players[0], visualPlayers: state.players,
    visualDiscard: state.discard, visualCurrentTurn: state.currentTurn, currentTurnPlayer: state.players[state.currentTurn],
    sceneShake, displayStats: impactShown ? applyStatAnimationImpact(stats, anim) : stats,
    visibleLog: LOG, ri: RINFO[state.players[0].role], skillRi: RINFO[state.players[0].role],
    anim, phase: state.phase, myTurn: !waiting, isVisualPlayerTurn: !waiting && state.currentTurn === 0, isMultiplayer: state._isMP,
    isSpectating: id === 'battle-spectate', decisionContext: { localCanAct: !waiting, presentation: waiting ? 'waiting' : 'interactive' },
    isActionControlsHidden: waiting, canShowEndTurnButton: true, effectiveHandLimit,
    effectiveSkillName: RINFO[state.players[0].role].skillName, isSelfDeadPanelDimmed: id === 'battle-spectate',
    displayPhaseLabel: scene[1], cardHintText: '选择手牌或行动按钮',
    promptWarningTextColor: '#e7a48b', promptActiveTextColor: '#e3cf9a', promptCautionTextColor: '#cfaa6b',
    promptSafeTextColor: '#a9bc92', promptMutedTextColor: '#a59475',
    hitIndices, sanHitIndices, hpHealIndices: [], sanHealIndices: [], guillotinedPids: new Set(guillotineTargets.map(target => target.pi)),
    godHighlightPanelBursts: {}, damageLinkGhosts: [], damageLinkEstablishAnims: [], huntAbandoned: [],
    isLocalSeatIndex: localSeat, isLocalCurrentTurn: () => !waiting, isLocalNyaBorrowPhase: truth,
    isLocalTortoiseSelectPhase: () => !waiting, isLocalGodChoice: !waiting, isLocalDrawDecision: !waiting,
    isLocalTreasureDodgePhase: () => !waiting, isLocalTreasureAoEDodgePhase: () => !waiting,
    isLocalFirstComePicker: () => !waiting, isLocalSameAbyssTargetPhase: () => !waiting, isLocalSphinxGuessPhase: () => !waiting,
    isTutorialActionAllowed: truth, hasHuntRevealableCard: truth, isMyCardClickable: () => !waiting && id !== 'battle-ai',
    canPlayerRespondWithAnyHandCard: truth, canPlayerRespondWithFireHandCard: truth, cardsHuntMatch: (a, b) => a.key === b.key,
    canShowTurnDecisionModal: true, runDecision: (_key, fn) => fn(),
    selectingOther: id.startsWith('target-'), canLocalTargetSelect: id.startsWith('target-'),
    cancelable: id.startsWith('target-') || id === 'hunt-confirm', showCancelBtn: id.startsWith('target-'),
    isDiscardPhasePromptActive: id === 'discard', isLocalHuntRevealPrompt: id === 'hunt-reveal',
    pendingRoleSelection: id === 'role', isDisconnected: id === 'reconnect', isSoloPaused,
    exitMatchConfirm: sharedExitConfirm,
    decisionError: id === 'draw-error' ? new Error('Gallery retry state') : null,
    pendingZhuDrawCard: id === 'zhu-hide' ? ZONES[0] : null, pendingZhuAnyCard: id === 'zhu-wait',
    privatePeek: id === 'peek' ? { card: ZONES[3], targetName: '艾伦' } : null,
    showTutorial: !!scene[4], tutorialStep: scene[4] || null,
    pendingSoftGuideId: id === 'soft-rest' ? 'rest' : id === 'soft-flip' ? 'flip' : null,
    softGuideSpotlights: rects.panelRect ? [{ id: 'self', rect: rects.panelRect.toJSON() }] : [],
    showEmojiPicker: id === 'emoji', emojiButtonPos: { top: 150, right: 30 },
    gamma: 1, musicVolume: 0.6, sfxVolume: 0.8,
    settingsDefaultOpen: id === 'settings',
    mpTurnSec: 36, mpDiscardSec: 12, mpHuntSec: 18, mpDecisionSec: 20,
    houndsTimerVisible: id === 'battle-status' || id === 'battle-coastal-effects', houndsSecLeft: 17,
    zhuLitCardsForView: id === 'battle-coastal-effects' ? state.deck.slice(0, 7).map((card, deckIndex) => ({ card, deckIndex }))
      : id === 'battle-coastal-zhu' ? state.deck.slice(1, 4).map((card, index) => ({ card, deckIndex: index + 1 })) : [],
    serverAnnouncement: id === 'announcement' ? '服务器将于 10 分钟后维护，请在当前对局结束后返回主界面。' : null,
    globalStyles: GLOBAL_STYLES,
    drawBackgroundCameraActive: id === 'battle-camera' || (id === 'battle-coastal-sailing' && sailingActive),
    battleBackgroundStyle: {
      ...Object.fromEntries(Object.entries(theme).filter(([key]) => ['text', 'strong', 'muted', 'panel', 'panelActive', 'line', 'lineDim', 'glow'].includes(key)).map(([key, value]) => [`--toe-${key.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`)}`, value])),
      '--toe-battle-bg-image': `linear-gradient(180deg,${theme.tintTop},${theme.tintBottom}), url('${buildPublicUrl(getBattleBackgroundImage(expansionKey))}')`,
      '--toe-battle-bg-size': 'cover, cover',
      '--toe-battle-bg-position': 'center center, center center',
      '--toe-battle-bg-repeat': 'no-repeat, no-repeat',
      '--toe-battle-bg-attachment': layout.isMobile ? 'scroll, scroll' : 'fixed, fixed',
      backgroundColor: theme.bg,
    },
    returnToMainMenu: requestExitMatch, requestExitMatch, setIsSoloPaused,
    setExitMatchConfirm: setSharedExitConfirm,
    confirmExitMatch: () => { setSharedExitConfirm(null); onAction('已确认退出对局'); },
    swapBlindDraw: ['swap-blind', 'swap-shuffle', 'tutorial-treasureStealCard'].includes(id) ? {
      targetPi: 1, phase: id === 'swap-shuffle' ? 'shuffling' : 'selecting',
      handSnapshot: state.players[1].hand.map((card, idx) => ({ idx, card, isFaceUp: false })),
    } : null,
    swapBlindCardLayout: { width: 110, height: 110 * CARD_FACE_RATIO, scale: 110 / 82, gap: 18, spacing: 128, maxWidth: '92vw', titleFontSize: 22, nameFontSize: 12, hintFontSize: 14 },
    ...phaseUi,
    ...preferences,
    handleUiSfxCapture: noop,
    handleGamma: gamma => setPreferences(old => ({ ...old, gamma })),
    handleMusicVolume: musicVolume => setPreferences(old => ({ ...old, musicVolume })),
    handleSfxVolume: sfxVolume => setPreferences(old => ({ ...old, sfxVolume })),
    advanceTutorialStep: () => {
      const next = getTutorialStep(scene[4])?.next;
      onScene(next && SCENES.some(item => item[0] === `tutorial-${next}`) ? `tutorial-${next}` : 'battle');
    },
    completeTutorial: () => onScene('battle'),
  };
  return <>
    <BattleScreen {...baseProps} />
    {(anim?.type !== 'DRAW_CARD' || rects.deckAreaRect) &&
      <GlobalAnimLayer anim={anim} decisionProps={baseProps} expansionKey={expansionKey}
        canFinishRevealEarly={id === 'reveal-ordinary'} finishRevealEarly={() => { onScene('battle'); return true; }} />}
    <GameLayerPortal>
      <KnifeEffect targets={knifeTargets} />
      <SanMistOverlay targets={sanTargets} />
    </GameLayerPortal>
    {id === 'battle-coastal-sailing' && <>
        {wetComparison !== 'live' && <style>{`[data-sailing-wet-region] { opacity: ${{ wet: '.8', half: '.4', front: '.8', dry: '0' }[wetComparison]} !important; clip-path: none !important; mask-position: 0% 0%, 0% 0%, 0% 0%, ${wetComparison === 'front' ? '42% 42%' : '100% 100%'} !important; }`}</style>}
      <div style={{ position: 'fixed', top: 8, left: '40%', zIndex: 10000, display: 'flex', gap: 8, background: '#071820', color: '#c5dadd', border: '1px solid #607879', padding: '6px 10px' }}>
        <button type="button" disabled={sailingActive} style={{ background: 'transparent', color: 'inherit', border: '1px solid #607879', padding: '3px 6px', fontSize: 12 }}
          onClick={() => { setWetComparison('live'); setSailingActive(true); setSailingPreview(value => value + 1); }}>重播行船运镜</button>
        <select aria-label="水膜材质对照" value={wetComparison} onChange={event => {
          setWetComparison(event.target.value);
          if (event.target.value !== 'live') setSailingActive(false);
        }}
          style={{ background: '#071820', color: 'inherit', border: '1px solid #607879', fontSize: 12 }}>
          <option value="live">播放动画</option><option value="dry">干燥对照</option><option value="half">半湿对照</option><option value="front">推进中途</option><option value="wet">水膜峰值</option>
        </select>
      </div>
    </>}
    {guillotineTargets.length > 0 && <GuillotineAnim targets={guillotineTargets} />}
    {petrifyTargets.length > 0 && <PetrifyAnim targets={petrifyTargets} />}
    {id.startsWith('battle-opponents-') && new URLSearchParams(window.location?.search || '').get('clean') !== '1' && <aside
      aria-label="角色区域验收"
      style={{ position: 'fixed', left: 12, right: 12, bottom: 58, zIndex: 10000, padding: '6px 10px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, background: '#0b0a08ed', border: '1px solid #a3844a', color: '#dbc595', fontSize: 12 }}>
      <label>当前回合 <select aria-label="切换当前回合角色" value={state.currentTurn} disabled={!!deathPreview} onChange={event => setRosterTurn(Number(event.target.value))}>
        {state.players.filter(player => !player.isDead).map(player => <option key={player.id} value={player.id}>{player.name}</option>)}
      </select></label>
      <label>玩家信仰 <select aria-label="切换玩家神力验收文本" value={faithPreview} disabled={!!deathPreview} onChange={event => setFaithPreview(event.target.value)}>
        <option value="">场景默认</option>
        {Object.entries(GOD_DEFS).flatMap(([key, god]) => god.levels.map((_, index) => <option key={`${key}:${index + 1}`} value={`${key}:${index + 1}`}>{god.name} Lv.{index + 1}</option>))}
      </select></label>
      {id === 'battle-opponents-11' && <>
        <button type="button" disabled={!!deathPreview} onClick={() => setDeathPreview({ type: 'GUILLOTINE', hitIndices: [deathPreviewPlayer.id] })}>简化面板断头台</button>
        <button type="button" disabled={!!deathPreview} onClick={() => setDeathPreview({ type: 'PETRIFY_DEATH', hitIndices: [deathPreviewPlayer.id] })}>简化面板石化</button>
        <button type="button" disabled={!!deathPreview} onClick={() => setDeathPreview({ type: 'GUILLOTINE', hitIndices: [0] })}>玩家侧栏断头台</button>
        <button type="button" disabled={!!deathPreview} onClick={() => setDeathPreview({ type: 'PETRIFY_DEATH', hitIndices: [0] })}>玩家侧栏石化</button>
        <output data-roster-death-preview={deathPreview?.type || 'idle'} data-snapshot-count={[...guillotineTargets, ...petrifyTargets].filter(target => target.snapshotUrl).length}>
          {deathPreview ? `${state.players[deathPreview.hitIndices[0]].name} · ${[...guillotineTargets, ...petrifyTargets].length ? '播放中' : '准备快照'}` : `目标：${deathPreviewPlayer.name}`}
        </output>
      </>}
    </aside>}
  </>;
}

function LobbyFixture({ scene, onAction, onScene }) {
  const [ready, setReady] = useState(scene[0] === 'room-ready' || scene[0] === 'room-start');
  const [dontShow, setDontShow] = useState(false);
  const id = scene[0];
  const room = { roomId: '873261', owner: id === 'room-member' ? 'other' : 'local', isPrivate: id === 'room-private', count: 4, max: 12,
    players: [{ uuid: 'local', username: '你', ready }, { uuid: 'other', username: '雾港来客', ready: true }, { uuid: 'third', username: '旧日调查员', ready: id === 'room-start' }, { uuid: 'fourth', username: '艾伦', isAI: true, ready: true }] };
  return <>
    <div className="gallery-lobby-background" />
    {id.startsWith('room') && <RoomModal roomModal={room} playerUUID="local" cdType={id === 'room-start' ? 'start' : id === 'room-kick' ? 'kick' : null} cdSecondsLeft={8} onClose={() => onScene('lobby')} onTogglePrivacy={() => onScene('privacy')} onSetReady={setReady} onCopyRoomId={() => onAction('房间号：873261')} />}
    {id.startsWith('lobby') && <LobbyModal lobbyModal lobbyLoading={id === 'lobby-loading'} lobbyRooms={id === 'lobby-empty' ? [] : [{ roomId: '873261', count: 4, max: 12 }, { roomId: '204839', count: 2, max: 12 }, { roomId: '651927', count: 8, max: 12 }]} onClose={() => onScene('battle')} onRefresh={() => onAction('已刷新固定样板房间')} onJoinRoom={() => onScene('room')} />}
    {id === 'privacy' && <PrivacyToggleModal show dontShowAgain={dontShow} onChangeDontShow={setDontShow} onConfirm={() => onScene('room')} onCancel={() => onScene('room-private')} />}
    {id === 'connection-error' && <ConnectionErrorModal show onClose={() => onScene('battle')} />}
    {id === 'tutorial-welcome' && <TutorialOverlay show step={1} onStart={() => onScene('tutorial-intro')} onComplete={() => onScene('battle')} />}
  </>;
}

function OnlineFixture({ scene, onAction, onScene }) {
  const [joinRoomInput, setJoinRoomInput] = useState('');
  const [renameInputVisible, setRenameInputVisible] = useState(scene[0].startsWith('online-rename'));
  const [playerUsername, setPlayerUsername] = useState('雾港来客');
  const [renameInput, setRenameInput] = useState('雾港来客');
  return <>
    <div className="gallery-lobby-background" />
    <OnlineOptionsDialog open onClose={() => onScene('battle')} multiLoading={scene[0] === 'online-loading'}
      handleCreateRoom={() => onScene('room')} handleOpenLobby={() => onScene('lobby')}
      joinRoomInput={joinRoomInput} setJoinRoomInput={setJoinRoomInput}
      handleJoinRoom={() => joinRoomInput.length === 6 ? onScene('room-member') : onAction('请输入 6 位房间号')}
      renameInputVisible={renameInputVisible} setRenameInputVisible={setRenameInputVisible}
      renameInput={renameInput} setRenameInput={setRenameInput} handleRename={() => setPlayerUsername(renameInput)}
      handleRandomUsername={() => setRenameInput('旧日调查员')} renameCdActive={scene[0] === 'online-rename-cooldown'}
      playerUsername={playerUsername} playerUsernameSpecial={scene[0] === 'online-special-name'} />
  </>;
}

function ResultFixture({ scene, expansionKey, onAction, onScene }) {
  const id = scene[0];
  const players = makeState(scene, expansionKey).players;
  const winner = id === 'result-hunter' || id === 'result-other-team' ? '追猎者'
    : id === 'result-cultist' ? '邪祀者' : id === 'result-defeat' ? 'LOSE' : id === 'result-all-dead' ? 'LOSE_ALL' : '寻宝者';
  const iWon = !['result-treasure-other', 'result-other-team', 'result-defeat', 'result-all-dead'].includes(id);
  if (iWon) players[0].role = winner;
  if (id === 'result-defeat') Object.assign(players[0], { isDead: true, hp: 0 });
  if (id === 'result-all-dead') players.forEach(player => Object.assign(player, { isDead: true, hp: 0 }));
  const reason = { '寻宝者': '集齐全部字母与数字编号，寻得遗迹深处的宝藏。', '追猎者': '所有非追猎者均已倒下。', '邪祀者': '最后的封印崩塌，邪神自深渊中复苏。', LOSE: '你的探索到此终结。', LOSE_ALL: '遗迹吞噬了最后一位探索者。' }[winner];
  return <GameResultScreen players={players} gameOver={{ winner, winnerIdx: id === 'result-treasure-other' ? 3 : 0, winnerIdx2: id === 'result-treasure-joint' ? 3 : undefined, reason }}
    iWon={iWon} isMultiplayer={id === 'result-mp'} onReturnRoom={() => onScene('room')} onRestart={() => onScene('role')}
    onHome={() => onScene('battle')} onShowLog={() => onScene('full-log')}
    onClickCapture={event => { if (event.target.closest('.surveyMascot')) { event.stopPropagation(); onAction('问卷入口'); } }} />;
}

function DebugFixture({ onAction }) {
  const [settings, setSettings] = useState({ debugForceCard: true, debugForceCardTarget: 'player', debugForceCardKeep: 'auto', debugForceCardType: 'zone', debugForceZoneCardKey: 'A1', debugForceZoneCardName: '坠落', debugForceGodCardKey: 'CTH', debugTutorialPromptMode: 'auto', debugExpansionKey: '地神的潜影', debugRoleCompositionKey: 'random' });
  const setters = Object.fromEntries(Object.keys(settings).map(key => [`set${key[0].toUpperCase()}${key.slice(1)}`, value => setSettings(old => ({ ...old, [key]: value }))]));
  return <DebugControls isLocalTestMode localDebugMode showSettings {...settings} {...setters} onToggleDebugMode={() => onAction('切换调试开关')} onToggleShowSettings={() => onAction('关闭开发设置')} />;
}

function CardClarityFixture() {
  const zone = {
    ...FIXED_ZONE_CARD_VARIANTS_BY_KEY.C1.find(card => card.name === '石化配方'),
    key: 'C1', letter: 'C', num: 1, id: 'gallery-clarity-zone',
  };
  const token = { ...createBlackGoatYoungCard(), id: 'gallery-clarity-token' };
  return <main className="gallery-card-clarity">
    <header>
      <div className="toe-subtitle">图片卡面 · 手牌接入样板</div>
      <h1 className="toe-title">卡牌清晰度对照</h1>
      <p>同一张长说明区域牌，以四种实际宽度呈现。小手牌保留卡面外的编号与牌名，悬停可查看放大详情。</p>
    </header>
    <section className="gallery-clarity-panel" aria-label="同一张区域牌的四种尺寸">
      <h2>C1 · 石化配方</h2>
      <div className="gallery-clarity-row">
        {[82, 124, 196, 300].map(width => <figure key={width} data-clarity-width={width} style={{ width }}>
          <figcaption>{width} px 宽</figcaption>
          <DDCard card={zone} frameStyle={{ width }} />
        </figure>)}
      </div>
      <p className="gallery-clarity-description">{zone.desc}</p>
    </section>
    <section className="gallery-clarity-panel" aria-label="邪神牌与衍生牌对照">
      <h2>邪神牌与衍生牌</h2>
      <div className="gallery-clarity-row">
        <figure style={{ width: 82 }}><figcaption>邪神 · 82 px</figcaption><DDCard card={GODS[0]} godLevel={2} /></figure>
        <figure style={{ width: 196 }}><figcaption>邪神 · 196 px · Lv.2</figcaption><DDCard card={GODS[0]} godLevel={2} frameStyle={{ width: 196 }} /></figure>
        <figure style={{ width: 82 }}><figcaption>衍生牌 · 82 px</figcaption><DDCard card={token} /></figure>
        <figure style={{ width: 196 }}><figcaption>衍生牌 · 196 px</figcaption><DDCard card={token} frameStyle={{ width: 196 }} /></figure>
      </div>
    </section>
    <section className="gallery-clarity-panel" aria-label="长效果文字的边界检查">
      <h2>完整长效果 · 相同 196 px 卡宽</h2>
      <div className="gallery-clarity-row">
        {['APO', 'ZHU', 'VRI'].map(key => <figure key={key} style={{ width: 196 }}>
          <figcaption>{GOD_DEFS[key].name} · Lv.2</figcaption>
          <DDCard card={godCard(key)} godLevel={2} showCaption={false} frameStyle={{ width: 196 }} />
        </figure>)}
      </div>
    </section>
  </main>;
}

function CardFlightFixture({ id, expansionKey }) {
  const overlayRef = useRef(null);
  const [transfers, setTransfers] = useState([]);
  const [progress, setProgress] = useState(50);
  const [replay, setReplay] = useState(0);
  useEffect(() => {
    if (id === 'swap-shuffle') return undefined;
    let frame;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const card = id === 'flight-opponent-self' ? ZONES[1] : ZONES[0];
        const from = id.startsWith('flight-pile-') ? getPileCardAnchor('[data-deck-pile]')
          : id.startsWith('flight-reveal-') ? getRevealCardAnchor()
          : getPlayerHandCardAnchor(id === 'flight-opponent-self' ? 1 : 0, card);
        const to = id === 'flight-self-discard' ? getPileCardAnchor('[data-discard-pile]')
          : getPlayerHandCardAnchor(id.endsWith('-opponent') ? 1 : 0);
        setTransfers([{
          key: `${id}-${replay}-${Date.now()}`, count: 1,
          paths: [{ from, to }], cards: [card],
          cardFaceUp: [!id.endsWith('-opponent')],
          keepFacing: !id.startsWith('flight-pile-') && id !== 'flight-self-discard',
          srcX: from.x, srcY: from.y, srcWidth: from.width, srcRotation: from.rotation,
          destX: to.x, destY: to.y, destWidth: to.width, destRotation: to.rotation,
          srcTilt: from.tilt, destTilt: to.tilt,
          srcProjection: from.projection, destProjection: to.projection,
        }]);
      });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', measure); };
  }, [id, replay]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const roots = id === 'swap-shuffle' ? [...document.querySelectorAll('[data-blind-card-index]')] : [overlayRef.current];
      for (const root of roots) for (const animation of root?.getAnimations({ subtree: true }) || []) {
        if (progress == null) { animation.currentTime = 0; animation.play(); }
        else {
          animation.pause();
          const timing = animation.effect.getTiming();
          animation.currentTime = Number(timing.delay) + Number(timing.duration) * progress / 100;
        }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [id, transfers, progress, replay]);
  return <>
    <div ref={overlayRef} data-flight-preview={id} data-flight-anchors={JSON.stringify(transfers[0] || null)}>
      {id.startsWith('flight-pile-') ? transfers[0] && <CardDrawFlight
        key={transfers[0].key} card={transfers[0].cards[0]} targetPid={id.endsWith('-opponent') ? 1 : 0}
        from={transfers[0].paths[0].from} to={transfers[0].paths[0].to} expansionKey={expansionKey}
      /> : <CardTransferOverlay transfers={transfers} expansionKey={expansionKey} />}
    </div>
    <aside aria-label="卡牌飞行验收" style={{ position: 'fixed', top: '42%', left: '50%', transform: 'translate(-50%,-50%)', zIndex: 10000, padding: '8px 12px', display: 'flex', gap: 12, alignItems: 'center', background: '#0b0a08ed', border: '1px solid #a3844a', color: '#dbc595', fontSize: 12 }}>
      <button type="button" onClick={() => { setProgress(null); setReplay(value => value + 1); }}>重播飞行</button>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>定格进度
        <input aria-label="飞行定格进度" type="range" min="0" max="100" value={progress ?? 0} onChange={event => setProgress(Number(event.target.value))} />
      </label>
      <output>{progress == null ? '播放中' : `${progress}%`}</output>
    </aside>
  </>;
}

export function GalleryScenePreview({ scene, expansionKey, onAction, onScene }) {
  const id = scene[0];
  const close = () => onScene('battle');
  if (id === 'card-clarity') return <CardClarityFixture />;
  if (id.startsWith('online')) return <OnlineFixture scene={scene} onAction={onAction} onScene={onScene} />;
  if (scene[2] === '结算') return <ResultFixture scene={scene} expansionKey={expansionKey} onAction={onAction} onScene={onScene} />;
  if (scene[2] === '联机' || ['connection-error', 'tutorial-welcome'].includes(id)) return <LobbyFixture scene={scene} onAction={onAction} onScene={onScene} />;
  return <>
    <BattleFixture scene={scene} expansionKey={expansionKey} onAction={onAction} onScene={onScene} />
    {id === 'about' && <AboutModal onClose={close} />}
    {id === 'roadmap' && <RoadmapModal onClose={close} />}
    {id.startsWith('full-log') && <FullLogModal log={id === 'full-log-empty' ? [] : LOG} onClose={close} />}
    {id === 'discard-pile' && <DiscardOverlay cards={[...ZONES.slice(0, 8), ...GODS]} onClose={close} />}
    {(id === 'card-zone-detail' || id === 'card-god-detail') && <CardFaceTooltip card={id === 'card-god-detail' ? GODS[0] : ZONES[0]} godLevel={2} position={{ left: 120, top: 400, width: 82, height: 82 * CARD_FACE_RATIO }} />}
    {(id.startsWith('flight-') || id === 'swap-shuffle') && <CardFlightFixture id={id} expansionKey={expansionKey} />}
    <GameLayerPortal>
      {id === 'treasure-win' && <TreasureMapAnim hand={TREASURE_HAND} onConfirm={() => onAction('宣布胜利')} />}
      {id === 'treasure-wait' && <TreasureMapAnim hand={TREASURE_HAND} sourcePlayerIndex={1} subtitle="艾伦集齐了全部编号" waitingLabel="正在等待艾伦宣布胜利…" />}
      {id === 'resurrection' && <GodResurrectionAnim onDone={noop} />}
      {id.startsWith('role-reveal-') && <RoleRevealAnim role={Object.keys(RINFO)[Number(id.at(-1))]} onDone={noop} />}
    </GameLayerPortal>
    {id === 'debug-settings' && <DebugFixture onAction={onAction} />}
  </>;
}

export default function VisualGallery() {
  const params = new URLSearchParams(window.location.search);
  const [sceneId, setSceneId] = useState(params.get('scene') || 'role');
  const [expansionKey, setExpansionKey] = useState(params.get('expansion') || '地神的潜影');
  const [toast, setToast] = useState('');
  const scene = SCENES.find(item => item[0] === sceneId) || SCENES[0];
  const clean = params.get('clean') === '1';
  function selectScene(id) {
    const next = new URL(window.location.href);
    next.searchParams.set('scene', id);
    window.history.replaceState(null, '', next);
    setSceneId(id);
    setToast('');
  }
  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(timeout);
  }, [toast]);
  return <div data-ui-gallery-scene={scene[0]} className="toe-visual-gallery">
    <style>{GLOBAL_STYLES}</style>
    <GalleryScenePreview key={`${scene[0]}-${expansionKey}`} scene={scene} expansionKey={expansionKey} onAction={message => setToast(`样板反馈 · ${message}`)} onScene={selectScene} />
    {!clean && <nav className="gallery-toolbar" aria-label="界面样板导航">
      <strong>界面样板</strong>
      <select aria-label="选择功能界面" value={scene[0]} onChange={event => selectScene(event.target.value)}>
        {[...new Set(SCENES.map(item => item[2]))].map(group => <optgroup key={group} label={group}>{SCENES.filter(item => item[2] === group).map(item => <option key={item[0]} value={item[0]}>{item[1]}</option>)}</optgroup>)}
      </select>
      <select aria-label="选择扩展主题" value={expansionKey} onChange={event => setExpansionKey(event.target.value)}>
        {['地神的潜影', '先贤的馈赠', '群星呼唤', '析骨为柴'].map(key => <option key={key}>{key}</option>)}
      </select>
      <span>{SCENES.length} 个固定状态 · 真实组件 · 本地交互</span>
      <a href={`?ui-gallery=1&scene=${encodeURIComponent(scene[0])}&expansion=${encodeURIComponent(expansionKey)}&clean=1`}>纯净截图</a>
    </nav>}
    {toast && <output className="gallery-toast">{toast}</output>}
  </div>;
}

// Read-only catalog shared with the render smoke check and contact-sheet export.
VisualGallery.scenes = SCENES;
