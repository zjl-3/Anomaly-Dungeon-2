'use strict';
// ============================================================
//  职业大招系统
//  职责：大招充能与七职业主动技释放（满能量 100 + 每房 2 次 + 1 秒冷却）
//  依赖（全局）：G / CLASSES / dist / screenFlash / sfx / showToast / spawnParticles /
//    spawnRing / pushBullet / circleHitsWall / spellDamage / damageEnemy / spawnAllyShade
//  暴露（全局）：ULT_MAX_USES / ULT_COOLDOWN / ULT_INFO / ultReady / ULT_GAIN /
//    addUltCharge / clearBulletsAround / ultControl / castUlt
// ============================================================
// ============================================================
//  敌人生成 / AI
// ============================================================
// ============================================================
//  职业主动大招：满能量（100）+ 每房最多 2 次 + 1 秒冷却
//  伤害全部走 spellDamage/damageEnemy 管线，遵守加算上限与 Boss 单次受伤比例
// ============================================================
const ULT_MAX_USES = 2, ULT_COOLDOWN = 1.0;
const ULT_INFO = {
  xiuxian: { name:'万剑归宗', color:'#aaffee', kind:'机制', desc:'清弹幕 + 全场禁锢 + 剑气齐射' },
  wufu:    { name:'崩山震',   color:'#ffcc88', kind:'数值', desc:'近身重击 + 6 秒破甲' },
  guixiu:  { name:'百鬼夜行', color:'#cc99ff', kind:'数值', desc:'全场魂爆 + 4 秒增伤 + 残影强化' },
  leifa:   { name:'引雷入体', color:'#ffe477', kind:'复合', desc:'连锁麻痹场 + 敌弹停滞 + 刷新冲刺' },
  jigong:  { name:'机关无双', color:'#ffb47d', kind:'复合', desc:'炮台飞刃 + 短无敌 + 协同爆发' },
  fushi:   { name:'天符封阵', color:'#8deaff', kind:'数值', desc:'符阵爆发 + 冻结 + 清小怪' },
  yingsha: { name:'影袭·瞬杀', color:'#ff8fd0', kind:'机制', desc:'瞬移斩击 + 清弹幕 + 下次冲刺必暴击' },
};
function ultReady() {
  return (G.ultCharge || 0) >= 100 && (G.ultUses || 0) < ULT_MAX_USES && (G.ultCd || 0) <= 0;
}
const ULT_GAIN = { xiuxian:0.8, wufu:1.05, guixiu:1.05, leifa:0.6, jigong:0.72, fushi:1.4, yingsha:0.6 }; // v0.8：符箓师 1.1→1.4
function addUltCharge(n) {
  if (G.state !== 'play') return;
  if ((G.ultCharge || 0) >= 100) return;
  G.ultCharge = Math.min(100, (G.ultCharge || 0) + n * (ULT_GAIN[G.classId] || 1));
}
// 大招辅助：清除范围内敌弹；硬控对 Boss 降级为减速（避免机制型大招直接锁 Boss）
function clearBulletsAround(x, y, r) {
  for (let i = G.bullets.length - 1; i >= 0; i--) {
    const b = G.bullets[i];
    if (!b.fromPlayer && dist(b.x, b.y, x, y) < r) {
      spawnParticles(b.x, b.y, 3, '#aaffee', 'spark');
      G.bullets.splice(i, 1);
    }
  }
}
function ultControl(e, freezeDur, slowDur) {
  if (!e || e.isAlly || e.dead) return;
  if (e.isBoss) {
    e.slowTimer = Math.max(e.slowTimer || 0, slowDur || 2); // 读条为霸体，硬控不打断，仅挂减速
  }
  else { e.freezeTimer = Math.max(e.freezeTimer || 0, freezeDur); e.slowTimer = Math.max(e.slowTimer || 0, freezeDur); }
}
function castUlt() {
  if (G.state !== 'play' || !G.player) return false;
  if (!ultReady()) return false;
  const p = G.player, cid = G.classId, cls = CLASSES[cid];
  G.ultCharge = 0; G.ultUses = (G.ultUses || 0) + 1; G.ultCd = ULT_COOLDOWN;
  G.ultCasts = (G.ultCasts || 0) + 1; G.ultByClass[cid] = (G.ultByClass[cid] || 0) + 1;
  screenFlash(.5, cls.color); G.shake = Math.max(G.shake, 10);
  sfx('synergy'); spawnRing(p.x, p.y, 72, cls.color, .45, 4);
  spawnParticles(p.x, p.y, 26, cls.color, 'shard');
  // 前两房顶部有新手引导框：中央已有技能名横幅，这里不再弹 toast，避免压住引导文字
  if (G.room > 2) showToast('大招 · ' + ULT_INFO[cid].name);
  const enemies = G.enemies.filter(e => !e.isAlly && !e.dead);
  if (cid === 'xiuxian') {
    // 修仙者（数值强）→ 机制型：清弹幕 + 全场禁锢 + 剑气齐射（伤害下调）+ 短距后撤
    clearBulletsAround(p.x, p.y, 155);
    for (const e of enemies) ultControl(e, 1.3, 2.2);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + G.time * 0.7;
      pushBullet({ x:p.x, y:p.y, vx:Math.cos(a)*330, vy:Math.sin(a)*330, r:5, color:'#aaffee', type:'qi',
        base:1.6, life:1.4, pierce:1, homing:false });
    }
    const bx = p.x - p.dashDir.x * 42, by = p.y - p.dashDir.y * 42;
    if (!circleHitsWall(bx, by, p.r)) { p.x = bx; p.y = by; }
    p.invuln = Math.max(p.invuln, 0.45);
    spawnRing(p.x, p.y, 120, '#aaffee', .5, 4);
  } else if (cid === 'wufu') {
    // 武夫（机制强）→ 数值型：近身高伤震荡 + 4 秒破甲窗口，不叠回血/护盾/刷冲刺
    const rad = 145;
    for (const e of enemies) {
      if (dist(p.x, p.y, e.x, e.y) < rad + e.r) {
        damageEnemy(e, spellDamage(e.type === 'minion' ? 6.0 : 3.2), false, 'other');
        e.vulnTimer = Math.max(e.vulnTimer || 0, 6);
        e.ultVulnTimer = Math.max(e.ultVulnTimer || 0, 6);
      }
    }
    spawnRing(p.x, p.y, rad, '#ffcc88', .5, 5);
    G.shake = Math.max(G.shake, 14);
    p.invuln = Math.max(p.invuln, 0.6);
  } else if (cid === 'guixiu') {
    // 鬼修（机制强）→ 数值型：全场魂爆 + 3 秒增伤窗，残影减至 2 个
    for (const e of enemies) {
      damageEnemy(e, spellDamage(3.5), false, 'other');
      e.ultVulnTimer = Math.max(e.ultVulnTimer || 0, 4);
    }
    G.shadeBoost = 8;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + G.time;
      const e = spawnAllyShade(p.x + Math.cos(a) * 22, p.y + Math.sin(a) * 22, true);
      e.life = Math.max(e.life, 8); e.dmgMult = 1.4;
    }
    spawnRing(p.x, p.y, 100, '#cc99ff', .45, 4);
  } else if (cid === 'leifa') {
    // 雷修（数值/机制双强）→ 复合型：连锁落雷 + 麻痹场 + 刷新冲刺，伤害克制
    const list = enemies.filter(e => !e.hidden && !e.invuln)
      .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y)).slice(0, 2);
    for (const e of list) {
      ultControl(e, 0.8, 1.8);
      spawnRing(e.x, e.y, 26, '#ffe477', .2, 2);
    }
    G.bulletFreeze = Math.max(G.bulletFreeze || 0, 1.0);
    p.dashCharges = Math.min(p.maxDashCharges, p.dashCharges + 1);
    p.dashCd = Math.min(p.dashCd || 0, .12);
    spawnRing(p.x, p.y, 105, '#ffe477', .5, 4);
  } else if (cid === 'jigong') {
    // 机关师（数值/机制双弱）→ 复合型：炮台飞刃 + 无敌位移 + 协同爆发窗口
    const sx = p.x, sy = p.y;
    if (!circleHitsWall(sx, sy, 4)) G.totems.push({ x:sx, y:sy, life:6.5, maxLife:6.5, timer:.2, rate:1.15, dmg:1.6 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      pushBullet({ x:p.x, y:p.y, vx:Math.cos(a)*285, vy:Math.sin(a)*285, r:5, color:'#ffb47d', type:'gear',
        base:0.8, life:1.2, pierce:1, homing:true });
    }
    p.invuln = Math.max(p.invuln, 0.6);
    G.turretBoost = 3;
    for (const e of enemies) if (dist(p.x, p.y, e.x, e.y) < 100) e.ultVulnTimer = Math.max(e.ultVulnTimer || 0, 2);
    spawnRing(p.x, p.y, 105, '#ffb47d', .45, 4);
  } else if (cid === 'fushi') {
    // 符箓师（机制强）→ 数值型：符阵集中爆发 + 冻结 + 清小怪破免伤窗
    const dur = 5, rad = 110;
    G.hazards.push({ type:'rune', x:p.x, y:p.y, r:rad, life:dur, maxLife:dur, tick:.2, tickEvery:.5,
      dmg:0, friendly:true, runeDmg:spellDamage(0.9), slow:1.0, src:'other' });
    spawnRing(p.x, p.y, rad, '#8deaff', .6, 4);
    for (const e of enemies) {
      if (dist(p.x, p.y, e.x, e.y) < rad + 16) {
        damageEnemy(e, e.type === 'minion' ? spellDamage(3.2) : spellDamage(3.0), false, 'other');
        ultControl(e, 1.2, 2.0);
      }
    }
  } else if (cid === 'yingsha') {
    // 影刹（数值强）→ 机制型：瞬移斩击 + 清弹幕 + 下次冲刺必暴击，去掉重数值与四件套保命
    let tgt = null, bestScore = 1e9;
    for (const e of enemies) {
      if (e.hidden || e.invuln) continue;
      const score = e.hp * 1.2 + dist(p.x, p.y, e.x, e.y) * 0.25;
      if (score < bestScore) { bestScore = score; tgt = e; }
    }
    const ox0 = p.x, oy0 = p.y;
    if (tgt) {
      const dx = tgt.x - p.x, dy = tgt.y - p.y, d = Math.hypot(dx, dy) || 1;
      let nx = tgt.x - dx / d * 22, ny = tgt.y - dy / d * 22;
      if (circleHitsWall(nx, ny, p.r)) { nx = ox0; ny = oy0; }
      p.x = nx; p.y = ny; p.facing = { x: dx / d, y: dy / d };
      clearBulletsAround(tgt.x, tgt.y, 140);
      spawnRing(tgt.x, tgt.y, 42, '#ff8fd0', .35, 3);
      spawnParticles(tgt.x, tgt.y, 18, '#ff8fd0', 'shard');
      damageEnemy(tgt, spellDamage(0.9), false, 'other');
      p.x = ox0; p.y = oy0;
    }
    p.ultCritReady = true; p.ultCritTimer = 6;
    p.invuln = Math.max(p.invuln, 0.7);
    p.dashCharges = Math.min(p.maxDashCharges, p.dashCharges + 1);
    p.dashCd = 0;
  }
  return true;
}
