'use strict';
// ============================================================
//  敌人图鉴（30 种 · ai 原型 + 参数）—— 补搬自原 index.html 1319-1356 行
//  职责：敌人种类纯数据定义（ai 原型 / 参数 / 精英列表）
//  依赖（全局）：无——纯数据
//  暴露（全局）：E, ENEMY_TYPES, ELITE_TYPES
// ============================================================
// ============================================================
//  敌人图鉴（30 种 · ai 原型 + 参数）
// ============================================================
const E = (name, color, hp, r, cost, ai, params, icon) => ({ name, color, hp, r, cost, ai, params: params || {}, icon: icon || '◆' });
const ENEMY_TYPES = {
  // 基础
  patrol:    E('游荡者','#ee5555',2,7,1,'chase',{speed:52},'●'),
  shooter:   E('射手','#ee88aa',3,7,2,'shoot',{interval:1.7,speed:130,keep:80,bullets:1},'◉'),
  charger:   E('冲锋者','#ffaa44',3,8,2,'charge',{speed:72,cd:1.5,warn:0.36,burst:340},'▲'),
  splitter:  E('分裂体','#88ff88',4,9,2,'wander',{speed:44,spawn:2},'■'),
  turret:    E('炮台','#88ddff',3,7,2,'turret',{interval:2.1,speed:110,bullets:3,spread:0.3},'⊞'),
  shield:    E('盾卫','#ffff66',4,8,3,'wander',{speed:46,shieldHp:3},'▣'),
  stalker:   E('潜行者','#d86bff',3,7,2,'dash',{speed:50,cd:1.9,dash:220},'✧'),
  bomber:    E('自爆虫','#ff6644',2,7,2,'bomb',{speed:78,radius:44},'✹'),
  minion:    E('深渊仆从','#cc44cc',3,7,1,'chase',{speed:68},'◆'),
  core:      E('永夜核心','#88ccff',5,8,0,'static',{},'◈'),
  darkPlayer:E('暗影化身','#444466',6,8,0,'shadow',{},'☯'),
  // 新增
  orbiter:   E('环绕者','#ff9ed2',3,7,3,'orbit',{radius:90,speed:1.1,interval:1.5,bullets:1},'◎'),
  healer:    E('祈愈者','#a8ff9f',4,8,3,'support',{interval:2.6,heal:2,speed:38},'✚'),
  hexer:     E('咒师','#b57aff',3,7,3,'shoot',{interval:2.2,speed:100,bullets:3,spread:0.42,keep:150,color:'#c07aff'},'☠'),
  mirrorling:E('镜妖','#9fffdc',3,7,3,'mirror',{speed:46},'◇'),
  burrower:  E('遁地者','#c9a06b',3,7,3,'burrow',{speed:120},'⌁'),
  matriarch: E('母巢','#66ff88',9,11,5,'wander',{speed:30,spawn:3,elite:true},'❋'),
  leecher:   E('噬血蛭','#ff6f91',2,6,2,'chase',{speed:96,drain:2.4},'❥'),
  heavyturret:E('重炮台','#66bbff',6,9,4,'turret',{interval:2.6,speed:95,bullets:5,spread:0.24,color:'#aaddff'},'⊛'),
  ghost:     E('幽魂','#cfe8ff',3,7,3,'ghost',{speed:62},'☁'),
  sniper:    E('狙击手','#ffd477',3,7,3,'sniper',{interval:2.8,warn:0.8,speed:340},'⌖'),
  swarmlet:  E('虫群幼体','#aaff66',1,5,1,'chase',{speed:110},'✺'),
  crystal:   E('共鸣水晶','#a8f0ff',6,9,3,'static',{burst:10},'◈'),
  puppeteer: E('傀儡师','#e0a0ff',5,8,4,'summon',{interval:4.5,spawn:'swarmlet',count:2,speed:34},'⚙'),
  vortexer:  E('涡旋怪','#a58cff',4,8,3,'pull',{speed:36,force:38},'◍'),
  frostling: E('冰灵','#8deaff',3,7,2,'chase',{speed:58,frostDeath:1},'❄'),
  bombmage:  E('爆弹魔','#ff7a3c',6,9,4,'bomb',{speed:52,radius:66,ring:8,elite:true},'✷'),
  phasehound:E('相位犬','#88ccff',4,8,3,'dash',{speed:80,cd:1.2,dash:300},'⤡'),
  warden:    E('哨戒长','#ffe08a',8,10,5,'shoot',{interval:1.6,speed:150,bullets:2,spread:0.2,shieldHp:3,elite:true},'✜'),
};
const ELITE_TYPES = ['matriarch','bombmage','warden'];
