'use strict';
// ============================================================
//  主题与 Boss 数据模块
//  职责：区域主题配色、主题查询辅助与 Boss 图鉴（纯数据 + 数据侧辅助）
//  依赖（全局）：G
//  暴露（全局）：THEMES / currentTheme / BOSSES / BOSS_MAP
// ============================================================
// ============================================================
//  区域主题（每 5 房一轮换）
// ============================================================
const THEMES = [
  { name:'幽蓝回廊', floor:'#121a2c', floor2:'#182338', wall:'#28365a', wallTop:'#40558a', edge:'#1c2740', crack:'#6fa8ff', accent:'#7db8ff', fog:'rgba(30,70,160,.10)', mote:'#8ec5ff', bg:'#060a16' },
  { name:'熔火深窟', floor:'#241318', floor2:'#301a1e', wall:'#4a242a', wallTop:'#7a3c38', edge:'#34191f', crack:'#ff9a55', accent:'#ff9466', fog:'rgba(180,60,20,.10)', mote:'#ffb072', bg:'#120608' },
  { name:'腐翠瘴林', floor:'#101f1a', floor2:'#162b22', wall:'#204536', wallTop:'#356b4e', edge:'#183226', crack:'#8fffb0', accent:'#8fffcf', fog:'rgba(30,160,90,.10)', mote:'#a8ffd0', bg:'#04100c' },
  { name:'紫冥星墟', floor:'#1a1330', floor2:'#221a3c', wall:'#392a63', wallTop:'#594593', edge:'#271c48', crack:'#c79aff', accent:'#d6a8ff', fog:'rgba(120,60,200,.12)', mote:'#dcb6ff', bg:'#0a0518' },
  { name:'圣金天阙', floor:'#241f16', floor2:'#2e271a', wall:'#4c412a', wallTop:'#78663c', edge:'#332b1c', crack:'#ffe08a', accent:'#ffd477', fog:'rgba(200,160,60,.10)', mote:'#ffe9a8', bg:'#100c06' },
];
function currentTheme() { return THEMES[Math.floor((G.room - 1) / 5) % THEMES.length]; }

// ============================================================
//  Boss 图鉴（9 位 · 三阶段）
// ============================================================
const BOSSES = [
  { name:'无名者',     type:'nameless',color:'#ffffff',icon:'□', intro:'「你终将成为我」', phases:['暗影化身','本体降临','镜像分身'] },
  { name:'深渊之主',   type:'abyss',  color:'#ff44ff', icon:'☾', intro:'「军团不灭，我即不灭」', phases:['环形弹幕','召唤仆从 + 突进','狂暴弹雨'] },
  { name:'混沌核心',   type:'chaos',  color:'#ff8844', icon:'✹', intro:'「秩序由旋转定义」', phases:['旋转臂','护盾再生','四臂狂旋'] },
  { name:'永夜君王',   type:'night',  color:'#4488ff', icon:'☼', intro:'「三核不破，长夜不止」', phases:['瞬移爆发','核心领域','全域弹幕'] },
  { name:'虚空吞噬者', type:'void',   color:'#aa66ff', icon:'◉', intro:'「引力尽头，是绝对的虚无」', phases:['追踪弹','黑洞领域','三黑洞 + 弹幕'] },
  { name:'焚天炎魔',   type:'ember',  color:'#ff7733', icon:'♨', intro:'「让这座牢狱烧成灰」', phases:['熔岩地带','冲锋 + 火环','陨星雨'] },
  { name:'霜皇·白寂', type:'frostking',color:'#9fe8ff',icon:'❄', intro:'「静止，是最后的慈悲」', phases:['冰锥扇','冰镜分身','绝对零度'] },
  { name:'时之械神',   type:'clock',  color:'#ffd477', icon:'◷', intro:'「齿轮咬合之处，时间可被裁剪」', phases:['齿轮环','时间加速','回溯弹幕'] },
  { name:'万相之蛇',   type:'hydra',  color:'#8fff9f', icon:'♧', intro:'「一头落下，两头再生」', phases:['毒雾吐息','头部分离','万相齐噬'] },
];
const BOSS_MAP = {}; for (const b of BOSSES) BOSS_MAP[b.type] = b;
