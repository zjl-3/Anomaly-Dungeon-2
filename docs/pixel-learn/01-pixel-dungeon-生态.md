# 01 · Pixel Dungeon 生态与可复用设计模式

> 调研时间：2027-01。星数为当时公开页面数据，引用前以仓库当前状态为准。

## 1. 生态全景地图

```
watabou/pixel-dungeon（2012 原版，Java，GPL-3.0，~4k★，已停更于 1.7.2/1.9.2a）
   │  依赖作者自研引擎 PD-classes（github.com/watabou/PD-classes）
   ├── 00-Evan/shattered-pixel-dungeon（~7k★，事实标准主线，每 3 个月一更）
   │      ├── Sprouted / Skillful / Experienced / Summoning / Darkest / Unleashed ...（数十款 Shattered 派生）
   │      └── Re-Remixed Dungeon（新职业/多语言）
   ├── 原版直改：Yet Another PD（机制重做）、Remixed PD、Skillful PD
   └── 跨引擎重写：VoxelDungeon（Minetest/Lua）、pixel-dungeon-3d、pixeldungeon_cpp（C++）、Darkest PD（Kotlin）
```

**生态判断**：原版停止后社区转为"分叉驱动"，主干是 Shattered，其余支流代码差异远小于与主干的差异——**复用时优先读 Shattered 当前 main**。

| 项目 | 仓库 | 技术栈 | 许可 | 价值 |
|---|---|---|---|---|
| 原版 | github.com/watabou/pixel-dungeon | Java + PD-classes | GPL-3.0 | 架构最小完整版：Actor/Level/Item 四件套 |
| Shattered | github.com/00-Evan/shattered-pixel-dungeon | Java + libGDX + Noosa（SPD-classes） | GPL-3.0 | 6 英雄/300+ 道具/26 层/500+ 图鉴；Builder/Painter 生成体系；双线程逻辑渲染分离 |
| 官方博客 | shatteredpixel.com/blog | — | — | v0.6.0 生成算法重写、Sub-Floors 设计原文 |
| DeepWiki | deepwiki.com/00-Evan/shattered-pixel-dungeon | — | — | 社区自动梳理的源码导读（行号可能漂移，以 main 为准） |

## 2. 原版核心架构（最小完整范本）

### 2.1 全局状态：`Dungeon` 单例
- 静态持有 `level`（当前楼层）、`hero`、`depth`、随机种子、挑战开关。
- 关键方法：`init()`（初始化挑战/统计/任务/徽章/英雄）、`newLevel()/loadGame()/saveGame()/switchLevel()`。
- 存档靠 `Bundlable` 接口（`storeInBundle()/restoreFromBundle()`），不用反射式序列化。

### 2.2 Actor 时间片调度（回合制的"货币化时间"）
- 继承链：`Actor`（`act()/spend(time)/interrupt()`）→ `Char`（HP/HT/attackSkill/defenseSkill/damage）→ `Hero` / `Mob`。
- 无回合计数硬循环：每个 Actor 记录下次行动时刻，`spend(time)` 消耗时间并排队，调度器不断取最早到期者执行 `act()`。
- 速度 buff、饥饿（平均 33.33 回合掉 1 HP）、状态持续时间全部统一用"时间"表达——**加一个加速 buff = 改一个数字**。
- Shattered 升级：`actPriority()` 优先级队列（HERO=0 > BLOB=-10 > MOB=-20 > BUFF=-30）。

### 2.3 输入与动作分离
- 点格子 → `Hero.handle(cell)` 判断内容 → 生成 `HeroAction` 存入 `curAction` → 轮到英雄时 `act()` 分派到 `actMove/actAttack/actPickUp/actOpenChest/...`。
- **输入只负责生成动作，结算只发生在回合内** → 天然支持动画延迟、打断（`interrupt()`）、回放。

### 2.4 AI 状态即对象（State 模式）
- `interface Mob.AiState` + `Passive/Sleeping/Wandering/Hunting/Fleeing` 五个状态类，`Mob.state.act(mob)` 委托。
- AI 是可插拔对象而不是 if-else 谷仓——这是怪物类型上到 60+ 后仍可维护的原因。

### 2.5 Level：扁平数组 + 并行属性数组
- `int[] map` 存地形枚举（`Terrain.DOOR/WALL/...`），`pos = y*width+x`。
- 同尺寸并行布尔数组：`passable/flammable/secret/visited/mapped` 做 O(1) 查询。
- 实体集合：`mobs/heaps/blobs/plants`；`press(pos)/mobPress(pos)` 是踩踏触发统一入口。
- 原版生成：递归分割（BSP）切房间直到 ≤8×8 → 连房间挖走廊 → `Room.paint()` 落格（"map first"）。
- **Shattered v0.6.0 重写为三段式**：`Initialize`（定房间清单与连接约束）→ `Build`（可替换算法：LoopBuilder/FigureEightBuilder/LineBuilder/GridBuilder/BranchesBuilder）→ `Paint`（落格与细节）。收益：房间可超 8×8、布局变异度数倍、新增形态=新增一个 Builder。
- **Shattered v2.1.3 子层**：`depth`（一维主线）+ `branch`（第二维分支），任务子层/金库层不需要新写生成体系。

### 2.6 Item 体系
- `Item` 基类 + `Weapon/Armor/Potion/Scroll/Wand/Ring/Artifact` 子类；`Generator.random(Category.X)` 按深度加权掉落。
- `Heap`（地面可堆叠容器）+ `Belongings`（背包/装备）+ `Bag`。
- Buff 统一挂 `Char.buffs` 集合，每回合 `buff.act()`，过期移除——状态效果走一条路径。

## 3. 可落地清单：15 条设计模式

| # | 模式 | 一句话做法 | 本项目状态 |
|---|---|---|---|
| 1 | 时间片调度 | Actor.spend(time) + 最早到期优先 | ❌ 未用（本项目实时制 60Hz，仅作参考） |
| 2 | 输入生成动作/回合内结算 | handle() → HeroAction → act() | ✅ 类似（queueDash/queueUlt + fixedStep） |
| 3 | AI 状态即对象 | AiState 接口 + 5 状态类委托 | ✅ 已用（updateEnemyAI 的 ai 模板 + 状态字段） |
| 4 | 扁平地图 + 并行属性数组 | int[] map + boolean[] passable 等 | ✅ 已用（G.grid + WALL/BREAKABLE） |
| 5 | Initialize/Build/Paint 三段生成 | 房间约束 → 可替换 Builder → Painter | ❌ 候选（generateRoom 可朝此重构） |
| 6 | Builder 多态 | 新楼层形态 = 新 Builder 类 | ❌ 候选 |
| 7 | 房间连接约束模型 | 声明 min/max 连接数、拒绝方向 | ❌ 候选 |
| 8 | 物品树 + Category 掉落表 | Generator.random(Category) | ✅ 类似（pickAnomalies/specialChoice） |
| 9 | Buff 挂角色集合 | buffs[].act() 统一路径 | ⚠️ 部分（65 异象标签聚合 + buff 系统，可参考其生命周期） |
| 10 | 全局单例 + 显式序列化 | Dungeon 单例 + Bundlable | ✅ 类似（G 单例；存档可用 localStorage 扩展） |
| 11 | 规则/表现分离 | 规则不依赖 ui/sprites | ✅ 已用（src/game vs src/render） |
| 12 | 平台壳最小适配 | core 唯一，壳只做入口 | ✅ 结构天然支持（可加桌面壳） |
| 13 | depth+branch 二维楼层 | 主线 + 分支子层 | ❌ 候选（做任务层/活动层时用） |
| 14 | 文案外置 properties | messages/*.properties 表驱动 | ⚠️ 部分（文案在 ANOMALIES 等数据对象内，已数据驱动） |
| 15 | 内容节奏：3 个月一发 | 新内容独立模块化，不动旧线 | ✅ 理念一致（pack 思路可借鉴 emberdeep） |

**反面教训（不要照抄）**：原版 8×8 上限的 map-first 切分易产生不可达与无聊空房；UI 与场景同线程；Bestiary 硬编码表在内容多后冲突多；GPL 强传染——任何直接拷贝源码的行为都会让本项目必须 GPL 开源。

## 4. 本项目映射

- 调度/回合思想 → `src/core/loop.js`（固定 60Hz 逻辑步，实时制替代品）
- AI 状态机对照 → `src/game/enemies.js` 的 `updateEnemyAI`（ai 原型：chase/shoot/charge/orbit/burrow...）与 `src/game/boss.js` 的 `BOSS_AI`
- 地图数据结构对照 → `src/core/state.js` 的 `G.grid` + `src/game/room.js` 的 `generateRoom`
- 生成算法升级方向 → `src/game/room.js`（若做"房间类型多样性"，照 Shattered 三段式重构 generateRoom）
- 掉落/奖励表对照 → `src/game/room.js` 的 `pickAnomalies/showSpecialReward`
- 物品/容器概念 → 本项目无背包系统，若引入道具栏先读 Shattered `items/` 包结构
