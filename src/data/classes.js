'use strict';
// ============================================================
//  职业数据模块
//  职责：七大职业定义、成长数值与职业规则（纯数据）
//  依赖（全局）：无
//  暴露（全局）：CLASS_STAGES / CLASSES / CLASS_LIST / CLASS_POWER / CLASS_RULES
// ============================================================
// ============================================================
//  职业（7 个 · 每 5 重境界）
// ============================================================
const CLASS_STAGES = ['炼气', '筑基', '金丹', '元婴', '化神'];
const CLASSES = {
  xiuxian: { name:'修仙者', color:'#aaffee', icon:'✧', blurb:'御剑乘风 · 灵气盈满时万剑齐发',
    lines:['冲刺释放剑气','仙气环绕灼烧近敌','剑气获得追踪','灵气获取提升','满灵冲刺剑气强化 +2'],
    passive:{ } },
  wufu:    { name:'武夫', color:'#ffcc88', icon:'✊', blurb:'近身震荡 · 以血换伤',
    lines:['冲刺伤害与移速提升','撞墙自动反弹','冲刺伤害 +1','受击反伤增强','拳风破甲（无视 50% 护盾）'],
    passive:{ dashFlat:1, moveSpeed:0.08, hp:1, armor:0.15 } },
  guixiu:  { name:'鬼修', color:'#cc99ff', icon:'☾', blurb:'役使残影 · 死即是生',
    lines:['生命上限 +1','残影更强更持久','击杀召唤鬼影','获得 12% 减伤','鬼影消亡时爆炸'],
    passive:{ hp:1 } },
  leifa:   { name:'雷修', color:'#ffe477', icon:'⚡', blurb:'连锁闪电 · 越密集越强',
    lines:['冲刺释放连锁闪电','闪电弹数量 +1','闪电穿透 +1','闪电弹数量再 +1','闪电穿透与弹数再 +1'],
    passive:{ } },
  jigong:  { name:'机关师', color:'#ffb47d', icon:'⚙', blurb:'飞刃炮台 · 以机巧补身法',
    lines:['冲刺部署追踪飞刃','初始充能 +1','齿轮飞刃数量 +1','齿轮飞刃穿透','满阶获得自动炮台'],
    passive:{ charges:1 } },
  fushi:   { name:'符箓师', color:'#8deaff', icon:'✣', blurb:'画地为牢 · 符阵与禁锢',
    lines:['冲刺留下减速符箓','符阵范围扩大','冻结时长 +0.3 秒','符阵范围与伤害提升','符阵消散时冰爆'],
    passive:{ } },
  yingsha: { name:'影刹', color:'#ff8fd0', icon:'✦', blurb:'瞬影背刺 · 高暴击高机动',
    lines:['暴击率 +12%','冲刺距离 +10%','击杀获得背刺增伤','背刺状态下首次冲刺必暴击','影分身协同斩击'],
    passive:{ moveSpeed:0.06 } },
};
const CLASS_LIST = Object.keys(CLASSES);
// 每重境界提供的数值标签（CV 累加 1..classLevel）
const CLASS_POWER = {
  xiuxian: [{swordCnt:0.7},{swordCnt:0.7,auraDmg:1},{homing:1},{spiritGain:0.35},{swordCnt:1.4,auraDmg:1}],
  wufu:    [{dashFlat:1},{counter:1},{dashFlat:1},{counter:2},{dashFlat:2,shieldBreak:0.5}],
  guixiu:  [{allyPower:0.2,shadeLife:2},{allyPower:0.2},{allyCnt:1},{armor:0.12},{allyPower:0.3,shadeLife:2}],
  leifa:   [{jump:1},{lightningCnt:1},{jump:1},{lightningCnt:1},{jump:1,lightningCnt:1}],
  jigong:  [{gearCnt:1},{gearCnt:1},{gearCnt:1},{gearCnt:1},{gearCnt:1,turret:1}],
  fushi:   [{runePower:1},{runePower:1},{freeze:0.3},{runePower:1},{runePower:2}],
  yingsha: [{crit:0.12},{dashDist:0.1},{crit:0.1},{backstab:0.3},{crit:0.15,dashDist:0.1}],
};
// ---- 职业规则：可用异象限制 + 专属晋升途径 ----
// ban：该职业永远拿不到的异象；schools：整系禁用；favored：选卡权重更高
// gain：不同职业靠不同事件积累晋升进度；need：4 次境界突破所需进度
const CLASS_RULES = {
  xiuxian: { path:'灵气', pathDesc:'击杀与冲刺命中积蓄灵气', schools:['召唤'], favored:['元素','玄秘'],
    ban:['glass','bloodpact','berserk','gambit'], note:'禁 召唤系 / 血肉禁术',
    gain:{kill:6,dashHit:2,clear:12}, need:[40,56,76,98] },
  wufu:    { path:'战意', pathDesc:'贴身命中、撞墙与受击积蓄战意', schools:['元素'], favored:['血肉','爆裂'],
    ban:['prism','orbit','echoBlade','rune','stormcall'], note:'禁 元素系 / 远程弹幕',
    gain:{dashHit:5,wall:6,takeHit:10,clear:12}, need:[46,64,86,114] },
  guixiu:  { path:'幽魂', pathDesc:'击杀与清房收拢幽魂', schools:['爆裂'], favored:['召唤','玄秘'],
    ban:['heart','bulwark','guardian'], note:'禁 爆裂系 / 护体异象',
    gain:{kill:4,clear:16,dashHit:1}, need:[35,51,70,92] },
  leifa:   { path:'雷引', pathDesc:'冲刺命中与连杀引动雷劫', schools:['血肉'], favored:['元素','时空'],
    ban:['glass','bloodpact','vampire','lifebloom'], note:'禁 血肉系 / 续航异象',
    gain:{dashHit:4,kill:3,clear:12}, need:[40,59,81,105] },
  jigong:  { path:'机巧', pathDesc:'频繁冲刺与击杀打磨机关', schools:['玄秘'], favored:['爆裂','召唤'],
    ban:['focus','mark','gambit','sanctuary'], note:'禁 玄秘系 / 运势异象',
    gain:{dash:6,kill:2,clear:12}, need:[40,56,76,98] },
  fushi:   { path:'符印', pathDesc:'冲刺布阵与清房凝成符印', schools:['时空'], favored:['元素','召唤'],
    ban:['blink','phase','reverse','chrono'], note:'禁 时空系 / 瞬移异象',
    gain:{dash:4,dashHit:2,clear:14}, need:[38,54,73,95] },
  yingsha: { path:'影痕', pathDesc:'背刺命中与击杀刻下影痕', schools:['召唤'], favored:['时空','玄秘'],
    ban:['parasite','swarm','beacon','guardian','heart'], note:'禁 召唤系 / 堆血异象',
    gain:{dashHit:5,kill:4,clear:10}, need:[43,62,84,108] },
};
