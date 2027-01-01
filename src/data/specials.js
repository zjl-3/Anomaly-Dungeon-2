'use strict';
// ============================================================
//  特殊机制与诅咒数据模块
//  职责：Boss 奖励特殊机制与诅咒的定义（纯数据）
//  依赖（全局）：无
//  暴露（全局）：SPECIALS / SPECIAL_IDS / CURSES / CURSE_IDS
// ============================================================
// ============================================================
//  特殊机制（9 种 · Boss 奖励 · 可升级至 3 级）
// ============================================================
const SPECIALS = {
  charge:   { name:'蓄能',   color:'#ffcc44', icon:'◈', desc:'每损失 1 点生命，伤害 +12%；随等级提升',
    tags:{ chargeFactor:[0.12,0.18,0.24] } },
  guard:    { name:'守护',   color:'#66ccff', icon:'⛨', desc:'每次冲刺获得 1 层短盾（基础 3 层，随等级与联动提升）；单次伤害受限',
    tags:{ shield:[1,1,2], guardCap:[0,3,6] } },
  tank:     { name:'肉盾',   color:'#88ff88', icon:'▣', desc:'每房间前 3 次击杀增加生命上限（最高 16）；获得受击与碰撞反伤，血越多伤害略降',
    tags:{ counter:[1,2,3] } },
  ally:     { name:'友军',   color:'#66ffcc', icon:'❖', desc:'残影、地雷、图腾算友军；每个提供输出加成',
    tags:{ allyPower:[0,0.03,0.06] } },
  global:   { name:'全局',   color:'#ff5588', icon:'◎', desc:'所有机制效果增强（每级 +13% 全局倍率）；附带随机诅咒',
    tags:{ } },
  frostbite:{ name:'极寒',   color:'#8deaff', icon:'❄', desc:'冻结时长 +50%，冻结结束时碎冰造成范围伤害',
    tags:{ freeze:[0.3,0.5,0.7], shatterDmg:[1,2,3] } },
  arcanum:  { name:'秘法',   color:'#c9a8ff', icon:'✶', desc:'每次冲刺额外发射 2 枚追踪弹',
    tags:{ arcaneCnt:[2,3,4] } },
  weave:    { name:'织界',   color:'#ffd477', icon:'✣', desc:'连击叠加伤害（等级越高倍率越高），冲刺距离随等级提升',
    tags:{ weavePct:[0.06,0.09,0.12], dashDist:[0.1,0.15,0.2] } },
  bloodrite:{ name:'血仪',   color:'#ff8fa8', icon:'♥', desc:'每房间首次受击回复 1 点生命；击杀有概率回 1HP',
    tags:{ dropChance:[0.08,0.14,0.2] } },
};
const SPECIAL_IDS = Object.keys(SPECIALS);

// ============================================================
//  诅咒（18 种）
// ============================================================
const CURSES = {
  fragile:   { name:'脆弱',     desc:'最大生命 -1', tags:{} },
  mania:     { name:'狂躁',     desc:'敌人移速 +12%，攻击间隔 -8%', tags:{ enemySpeed:0.12, enemyRate:-0.08 } },
  armor:     { name:'铁壁',     desc:'敌人生命 +18%', tags:{ enemyHp:0.18 } },
  vignette:  { name:'短视',     desc:'视野四周变暗', tags:{} },
  lag:       { name:'迟滞',     desc:'冲刺冷却 +18%', tags:{ dashCd:0.18 } },
  anemia:    { name:'贫血',     desc:'击杀回血与掉落回血概率减半', tags:{} },
  greed:     { name:'贪婪',     desc:'异象奖励只出现 2 张卡', tags:{} },
  boom:      { name:'自爆',     desc:'敌人死亡留下 1 秒爆炸区', tags:{} },
  echoCurse: { name:'诅咒回声', desc:'每进新房间随机一个异象临时降 1 级', tags:{} },
  bossRage:  { name:'Boss狂热', desc:'Boss 生命 +15%', tags:{ bossHp:0.15 } },
  weak:      { name:'虚弱',     desc:'造成伤害 -12%', tags:{ } },
  swarms:    { name:'群聚',     desc:'每房间敌人数量 +1', tags:{} },
  leech:     { name:'噬灵',     desc:'灵气获取减半', tags:{} },
  fog:       { name:'迷雾',     desc:'视野进一步收暗', tags:{} },
  static:    { name:'静电',     desc:'敌人死亡释放 2 枚弹幕', tags:{} },
  doom:      { name:'厄运',     desc:'每房间开始失去 1 点生命（至少保留 1）', tags:{} },
  brittle:   { name:'脆盾',     desc:'护盾持续时间减半', tags:{} },
  sluggish:  { name:'滞涩',     desc:'移动速度 -8%', tags:{ moveSpeed:-0.08 } },
};
const CURSE_IDS = Object.keys(CURSES);
