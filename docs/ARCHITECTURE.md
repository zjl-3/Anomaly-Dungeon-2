# 架构说明 · 异象地牢·万象纪元（模块化版）

> 本目录是 `zjl-3/Anomaly-Dungeon-2` 单文件版（v0.7，5185 行 `index.html`）的**模块化重构**。
> 玩法逻辑 **100% 原样搬移、零改动**；变化只在代码组织方式与少量新增开发设施。
> 仍为**零构建、零依赖**：经典 `<script>` 标签按依赖序加载，双击 `index.html` 即玩，GitHub Pages 直接可用。

## 1. 目录结构

```
index.html              壳：HTML/CSS 骨架（原样保留）+ 28 个模块按序加载
main.js                 启动装配（?autotest 自动化预览入口）
docs/ARCHITECTURE.md    本文档
src/
  core/                 引擎层（玩法无关，可整体复用到其他 Canvas 游戏）
    canvas.js           Canvas/DOM 引用、坐标换算          （原 378-392 行）
    constants.js        全局常量 + BAL 平衡参数            （原 305-330 行）
    utils.js            mulberry32 种子 RNG + 数学/色彩工具 （原 331-377 行）
    state.js            全局状态 G / SIM_MODE / FIXED_DT    （原 393-424 行）
    events.js           轻量事件总线                        【新增·借鉴 lila_rl】
    audio.js            WebAudio 程序化音乐音效             （原 746-790 行）
    input.js            键鼠/摇杆/触控输入统一解析          （原 573-745 行）
    loop.js             固定 60Hz 主循环 + 异常自愈          （原 4760-4800、5137-5174 行）
  data/                 纯内容数据（只含定义，不含逻辑 —— 数据驱动）
    anomalies.js        65 种异象 × 3 级                    （原 974-1053 行）
    synergies.js        联动 50 / 职业道契 28 / 特殊联动 12  （原 1054-1167 行）
    classes.js          7 职业数据 + 35 条成长 + CLASS_RULES（原 1168-1231 行）
    specials.js         特殊机制 9 + 诅咒 18                （原 1258-1306 行）
    world.js            THEMES 主题 + 9 Boss 图鉴数据       （原 1307-1373 行）
  game/                 玩法逻辑（每文件一个玩法子系统）
    stats.js            标签聚合 AL/AV/SV/CS/CV/SPV/CRV、伤害计算、联动激活（原 425-572 行）
    flow.js             UI 流程/暂停/奖励覆盖层/图鉴        （原 791-973 行）
    player.js           玩家/冲刺/职业弹幕/职业被动          （原 1232-1257、2040-2550 行）
    ult.js              7 职业大招                          （原 2551-2709 行）
    enemies.js          敌人 AI/召唤/暗影玩家               （原 2710-3074 行）
    boss.js             Boss 读条/连招/狂暴/追击/AI         （原 3075-3516 行）
    combat.js           子弹/地雷/危险区/伤害结算/碰撞      （原 3517-4004 行）
    room.js             房间生成/异象奖励                   （原 4005-4362 行）
    sim.js              输入录制回放/Bot 寻路/AnomalySim    （原 4738-4759、4801-5136 行）
  render/               表现层（只读状态，不推进玩法判定）
    sprites.js          离屏纹理/像素精灵生成               （原 1374-1759 行）
    fx.js               粒子/浮字/屏闪                      （原 1760-1821 行）
    world.js            背景/地块/子弹绘制/后处理           （原 1822-2039 行）
    hud.js              HUD/大招横幅/标题/Boss登场/死亡     （原 4363-4737 行）
    debug.js            ?debug=1 调试覆盖层                 【新增·借鉴 emberdeep】
```

## 2. 分层规则（借鉴的开源架构）

| 层 | 目录 | 规则 | 来源 |
|---|---|---|---|
| 引擎层 | `src/core/` | 不 import 任何玩法概念；G 状态与玩法常量除外 | SpaceHuggers/LittleJS「引擎与游戏物理分离」 |
| 数据层 | `src/data/` | 纯定义对象；新增异象/职业/Boss 只改这里 | lila_rl「逻辑与内容数据彻底分离」 |
| 逻辑层 | `src/game/` | 只推进玩法状态；绘制调用交给 render 层 | Shattered Pixel Dungeon「逻辑核心唯一」 |
| 表现层 | `src/render/` | 只读 G，不写入玩法判定，不触碰随机流 | Shattered「渲染线程与逻辑解耦」 |

其他已落地的借鉴：

- **Emberdeep**（纯 Canvas + vanilla JS，60 模块、18500 行，无构建）：经典 `<script>` 多文件方案在更大规模下可行的直接证据；每模块头部职责注释；`?debug=1` 调试面板；测试机器人文化（本项目的 `AnomalySim`/`tools/` 全部保留）。
- **Shattered Pixel Dungeon**（~7k★）：战斗解算（`damageEnemy`）与行为逻辑（`updateEnemyAI`）物理分离；数据驱动内容；AI 状态机写法保持原样。
- **lila_rl**：事件总线模式（`src/core/events.js`，供后续扩展订阅层切换/Boss 登场等通知；玩法核心不依赖订阅结果，不触碰确定性红线）。
- **Brogue CE**：伤害入口唯一化思想已在原项目成立（`bossCastDR` 只在 `damageEnemy` 一处消费），拆分后 `combat.js` 单点结算更清晰。

## 3. 加载顺序（index.html 中 script 标签顺序，不可随意调换）

1. `core/constants.js` → 2. `core/utils.js` → 3. `core/state.js` → 4. `core/canvas.js`（尺寸初始化依赖 CW/CH/SS）→ 5. `core/events.js`
→ 6-10. `data/*`（anomalies → synergies → classes → specials → world）
→ 11-12. `game/stats.js` → `game/flow.js`
→ 13-14. `core/audio.js` → `core/input.js`（顶层有 DOM 事件绑定，须在 body 底部执行）
→ 15-21. `game/player.js` → `ult.js` → `enemies.js` → `boss.js` → `combat.js` → `room.js` → `sim.js`
→ 22. `core/loop.js`（末尾 `requestAnimationFrame(loop)` 启动主循环）
→ 23-27. `render/*`（sprites → fx → world → hud → debug）
→ 28. `main.js`（?autotest 装配）

> 顶层执行代码只有：canvas 引用、input 事件绑定、world.js 的 BOSS_MAP 构建、loop 启动、debug 启动、main.js 的 autotest。其余全是函数/数据定义，运行时互相调用（经典 script 共享全局词法环境）。

## 4. 日常开发流程（对照原《开发指南》，文件位置已更新）

### 4.1 新增异象
1. `src/data/anomalies.js` 的 `ANOMALIES` 加条目（`A(...)` 3 级文案 + `m` 数值标签）。
2. 在 `src/game/` 对应子系统消费 `AV(tag)` / `AL('异象ID')`（⚠️ 红线：`AL()` 只吃**异象 ID**，绝不能填数值标签名——历史上信标图腾 P0 事故）。
3. 检查 `m` 标签全被消费（无死标签）；`src/data/synergies.js` 补联动；`tools/qa_v04.py` 加不变量。

### 4.2 新增职业大招
1. `src/game/ult.js`：`ULT_INFO` 加条目 + `castUlt()` 加分支（定位矩阵见设计决策文档）。
2. 伤害必须走 `stats.js → spellDamage → combat.js → damageEnemy(..., src)`；不得绕过 `BAL.bossHitRatio`。

### 4.3 新增 Boss 技能
1. `src/game/boss.js`：`BOSS_CASTS` 增改配置、`resolveBossCast()` 的 `switch(e.bossType)` 写非弹幕效果、`resolveComboCast()` 的 `kind` 分支写第二段弹幕。
2. 分层减伤只经 `bossCastDR()` 一处；霸体读条不可打断；狂暴在阶段转换检查之后触发。

### 4.4 修 Bug 定位表（拆分的核心收益）

| 症状 | 先查 |
|---|---|
| 数值/伤害不对 | `game/stats.js`（标签聚合）→ `data/*.js`（来源定义） |
| 移动/冲刺异常 | `game/player.js`（startDash/updatePlayer）+ `core/input.js` |
| 敌人行为怪 | `game/enemies.js`（updateEnemyAI 状态机） |
| Boss 机制问题 | `game/boss.js`（读条/连招/狂暴三段） |
| 子弹/碰撞/结算 | `game/combat.js` |
| 房间/奖励问题 | `game/room.js` |
| 显示/动画问题 | `render/` 四件套（sprites 生成、world 世界、hud 界面、fx 粒子） |
| 音效/输入 | `core/audio.js` / `core/input.js` |
| 回放/模拟差异 | `game/sim.js` |

### 4.5 调试

- `?debug=1`：屏幕左下角实时面板（FPS/房间/实体计数/种子/最近异常）。
- `?seed=12345` 锁种子；`?autotest&n=12` 自动开局。
- 控制台驱动模拟：`AnomalySim.runBatch({classes:['xiuxian','wufu'], runsPerClass:30, baseSeed:1000})`。

## 5. 验证与回归（原 tools/ 脚本全部兼容，接口未变）

```bash
python3 tools/qa_v04.py                    # 确定性 / 回放 / 大招 / 图腾分级
python3 tools/qa_boss_casts.py             # 9 Boss 霸体/减伤/落点锁定/破绽窗
python3 tools/verify_fixes.py              # P0/P1 修复回归
python3 tools/qa_v08.py                    # v0.8：跨局确定性 / startGame 残留 / 输入缓冲
python3 tools/perf_probe.py                # v0.8：帧率与帧耗时探针
python3 tools/run_batch.py --runs 30       # 210 局基线对比（对 index.html 跑）
python3 tools/sim_summary.py data/results_v08.json --compare data/results_v08_base.json
```

## 6. 确定性红线（不变）

- 玩法随机禁用 `Math.random()`，一律 `rnd()`（mulberry32，`core/utils.js`）。
- 每局状态必须在 `startGame()`（`game/room.js`）显式重置。
- 录制格式 v2 `[mx, my, dashDx, dashDy, ultFlag]` 兼容旧记录（`game/sim.js`）。
- 事件总线 `Events.emit` 回调内禁止消费 `rnd()`。

## 7. v0.8 两处实现约定

- **输入缓冲**：`resolveLiveInput()` 用 `G.simStep` 帧计数（`INPUT_BUFFER_FRAMES=9`）缓存冲刺/大招请求，不读真实时钟；回放与 `AnomalySim` 走另一条输入路径，不受缓冲影响。
- **FX 对象池**：`src/render/fx.js` 的 `FX_POOL` 假定所有粒子/环/飘字都经 `spawn*` 创建并在 `updateFx` 中回池；不要在其它模块直接往 `G.particles` 等数组 push 新对象。
- **跨局泄漏教训**：`startGame()` 必须重置所有会被 `update()` 读取的计时字段（v0.8 补了 `hitStop/bossPressure/heartTimer/deathBlasts/deathBlastColor`）。回归见 `tools/qa_v08.py`。
- **Boss 连招（v0.9）**：第二段弹幕写成 `BOSS_CASTS[type].combo.pattern` 数据（`src/game/boss.js` 的 `fireComboPattern` 解释）；`e.castStage`（0/1/2）给渲染层画阶段条与扇形预警；`e.castIsCombo` 是派发到 `resolveComboCast` 的唯一依据（`comboInfo` 在 `startComboCast` 里被清空，不可用于判断）。
