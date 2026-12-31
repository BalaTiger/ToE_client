# AI 策略框架

规则依据仍是 `RULES.md` 和卡牌描述。策略负责选合法动作，真实结算模块负责修改游戏状态与产生视觉事件。

## 当前游戏入口

单机的 `stepOfflineAi` 和服务端的房间机器人、断线接管共用 [chooseAiIntent](../../packages/rules/src/authority/roleStrategy.js)。[policies.js](../../packages/rules/src/authority/policies.js) 保留对外接口，真人超时仍走独立的 `chooseTimeoutIntent`。服务端从客户端的 `packages/rules` 生成副本，更新策略后需要刷新服务端源码锁并运行 `npm run prepare:rules`。

策略只接受 `projectMatch` 生成的玩家视图，在提供的动作、席位和牌索引内评分。连续追捕所需的亮牌信息从最近一次 `turnStarted` 后的公开事件重建，读档和接管无需另存记忆。原身份决定训练参数，借用身份决定当下目标，技能类型以实际提供的动作为准。

| 身份 | 本次自对弈选出的策略 |
|---|---|
| 寻宝者 | 比较交还后的字母和数字缺口。两轴各缺一个时，优先保留三张互不撞号的组合。手中神牌使用阈值为 4，蟾蜍之神额外加 2 分。 |
| 追猎者 | 排除明牌队友，优先击杀和续攻。结合本回合亮牌、公开手牌、虚化和绳索估算追捕收益。只从引擎提供的匹配索引中选弃牌。 |
| 邪祀者 | 先检查自身改信和夺取信仰能否立即获胜，再按骷髅、理智和信仰评估蛊惑。蛊惑门槛为 7 分，非紧急时在有威胁且 HP 不高于 6 时考虑休息。 |

评分中的伤害和牌值是训练使用的估计，不能用于结算。对可选的“反转复原”摸牌提示，机器人选择弃置以避开不支持的普通保留效果。自动结算、盲抽和强制保留仍遵循可见动作。

回归入口为 [共享策略测试](../../packages/rules/test/roleStrategy.test.js) 和服务端 `authority/roleStrategy.test.js`。旧的 `sim:headless` 有自己的选招流程，评估当前机器人应使用投影视图和权威指令回放。

## 规则与 AI 的边界

单机和联机共用同一套动作校验与结算。策略读取玩家视图后返回指令。真人、机器人、接管和超时指令都经过 [command.js](../../packages/rules/src/authority/command.js)。[automatic.js](../../packages/rules/src/authority/automatic.js) 推进强制结算，遇到新的选择就交还控制权。[timeouts.js](../../packages/rules/src/authority/timeouts.js) 单独决定真人超时动作。

| 需要调整的行为 | 代码位置 |
|---|---|
| 现行三身份选招 | `authority/roleStrategy.js`，限用玩家视图、卡牌常量和通用判定 |
| 单机指令和存档 | `offlineRecord.js`，由 `offline.js` 组合单机 AI |
| 追捕匹配、神区清理、公开收牌和灵龟编号 | `game/coreUtils.js` 和 `game/publicCardRules.js` |
| 虚化、黏液及其后续检定 | `game/reactionResolution.js`，接收明确的使用决定及重定向目标 |
| 旧版同步控制器 | `game/aiTurnEngine.js`、`aiEffectEngine.js`、`aiLegacyFlow.js`，在调用时提供选招函数，不写入对局或存档 |

### 同归深渊的弃牌顺序

`sameAbyss.choose` 只提交弃牌或承受伤害。选择弃牌后，[sameAbyssDiscard.js](../../packages/rules/src/game/sameAbyssDiscard.js) 沿用原有的确定性顺序。每次仅提交第一张牌，结算天平、伤害与检定后重新计算双方手牌差。中断时保存弃牌义务，恢复时不再提供受伤选项。

这个顺序会影响真人。预演只使用出牌方有权看到的信息，沿用原来的胜负、存活、身份价值和同分顺序。排列数超过 4096 时每层保留 24 个候选，反应展开预算为 64 个节点。修改 `outcomePreview.js`、`discardPreview.js` 或 `reactionPreview.js` 会影响该结算，调参应在对应策略适配器内进行。

[依赖边界测试](../../packages/rules/test/ruleBoundary.test.js) 使用 Node 模块加载器检查规则导入和再导出。规则不能加载策略、模拟器或旧接管模块。[真人指令测试](../../packages/rules/test/privateChoices.test.js) 固定三种身份的弃牌顺序、反应续算和随机游标。

## 旧模拟器和预演适配器的决策流程

1. `createAiObservationState` 提取当前 AI 有权知道的状态：自己的手牌、公开手牌、仍有效的窥视记忆、公开身份和场上效果。对手暗牌、隐藏身份、牌堆顺序、密封选择与动画快照不会进入预演。
2. 每个决策适配器枚举合法动作，调用真实规则函数，在状态副本上预演直接后果。预演不能提交副本中的视觉事件。
3. `rankAiActions` 按阵营胜负、存活、资源与局面价值依次比较。适配器的启发式评分只能影响最后一层，不能盖过已确认的胜负和存活。
4. 正式入口只取选中的动作，重新在真实状态上结算。中断必须保留续接，不能把暂时停下的状态当成最终结果。

`runAiPreview` 为每个候选提供相同的独立随机样本，并在正常返回或异常时恢复随机函数、视觉事件序号、属性事件身份及衍生牌 ID。接口同步执行，不允许异步预演。

## 已接入的决策

| 模块 | 决策与结算边界 |
| --- | --- |
| `aiDiscardChoices.js` | 同归深渊的受伤/弃牌、上限弃牌、追捕的匹配弃牌/放弃；预演天平、绳索、倒刺及伤害反应 |
| `aiHandLimitDiscard.js` | 正式逐张上限弃牌；暂停时保存回合收尾进度，恢复后不重复技能和休息 |
| `sameAbyssResolution.js` | 同归深渊正式结算共用入口；逐张重算来源手牌，中断后继续已经选择的弃牌义务 |
| `aiPublicChoices.js` / `publicCardRules.js` | 前者为先到先得、灵龟选牌，后者提交收入并触发公开收入效果 |
| `aiStoneChoice.js` / `publicChoiceResolution.js` | 解读石刻的收入与 SAN 成本，以及公开选择阶段的共享结算 |
| `aiCaveDuel.js` / `caveDuel.js` | 前者预估对方的密封出牌，后者结算已提交的双方选择 |
| `aiRulePreview.js` | 收入和蛊惑调用 `applyFx`；修正 HP/SAN 结算次序、阵营胜负和可宣布寻宝胜利的边界 |
| `aiReactionPreview.js` | 有限展开虚化、黏液等反应；已知身份按自身目标选择，未知身份评估对观察者不利的合法回应 |
| `victory.js` | 与回合引擎共用即时胜负规则，寻宝集齐另按合法宣布边界检查 |

这些适配器服务于旧模拟器、预演和旧版界面。正式结算沿用现有回合管理器及视觉事件事务。

## 预演搜索范围

这是有限深度的策略框架，不保证整局最优。小手牌的弃牌顺序会枚举，较大分支使用有界搜索；伤害反应也有节点预算。复杂卡牌的后续选择、神牌信仰、未知摸牌和随机检定尚未全部展开。

无法完整证明的后果必须标记 `_aiPreviewIncomplete` / `_aiPendingResolution`，并计入不确定风险。不得把一次检定采样、尚待处理的反应或续摸前临时集齐当成必然胜利。普通局面仍保留部分原有启发式作为次级估值，便于逐步替换。

## 扩展与回归

新增决策时先列出动作与公开输入，再接真实规则函数；不要在策略里复制伤害数值或重新实现胜负规则。新增公开状态字段时同时检查观察白名单，不可直接复制整个权威状态或 `abilityData`。

回归应覆盖明确反例、隐藏信息替换后选择不变、输入与运行时计数不变，以及中断恢复。对于依赖手牌顺序的旧演出测试，用确实会选择该动作的局面保留原演出断言，不能通过禁用策略来制造旧行为。

共享规则修改运行 `npm run test:run`、`npm run lint`、`npm run build`；headless 批次保留完整胜负与演出连续性检查。不要提交仅生成时间改变的资源清单。
