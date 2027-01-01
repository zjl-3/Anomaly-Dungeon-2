'use strict';
// ============================================================
//  标签与数值系统
//  职责：统一数值查询层（异象/联动/职业/特殊/诅咒标签聚合）与平衡伤害出口
//  依赖（全局）：G / ANOMALIES / SYNERGY_MAP / CLASS_POWER / CLASS_SYNERGIES / SPECIALS /
//               CURSES / BAL / CLASSES / SYNERGIES / SPECIAL_SYNERGIES / CLASS_MAP / SPECIAL_MAP /
//               clamp / rand / showToast / sfx / spawnParticles
//  暴露（全局）：getAnomalyLevel / AL / hasAnomaly / AV / hasSynergy / SV / SF / CV / CS / SPV /
//               SPF / CRV / hasCurse / getGlobalMult / getAllyCount / getAllyMult / getGuardCap /
//               getDmgCap / finalizeDamage / dashDamage / spellDamage / explodeDamage /
//               getExplosionRadius / getDashDistance / getDashCooldown / getMoveSpeed /
//               getEnemyHpMult / getEnemySpeedMult / getEnemyAttackRateMult / getEnemyDamage /
//               hazardDmg / enemyScale / checkSynergies
// ============================================================
// ============================================================
//  统一数值查询层（平衡核心：全部乘区改为加算 + 上限）
// ============================================================
function getAnomalyLevel(id) {
  let lv = G.anomalyLevels[id] || 0;
  if (lv > 0 && G.roomTempLevelPenalty[id]) lv = Math.max(1, lv - G.roomTempLevelPenalty[id]);
  return lv;
}
const AL = getAnomalyLevel;
const hasAnomaly = id => AL(id) > 0;
function AV(tag) {                    // 异象数值总和
  let v = 0;
  for (const id of G.anomalies) {
    const m = ANOMALIES[id] && ANOMALIES[id].m;
    if (m && m[tag]) { const a = m[tag]; v += a[Math.max(0, AL(id) - 1)] ?? a[a.length - 1] ?? 0; }
  }
  return v;
}
function hasSynergy(id) { return G.synergies.includes(id); }
function SV(tag) {                    // 联动数值总和
  let v = 0;
  for (const id of G.synergies) { const s = SYNERGY_MAP[id]; if (s && s.tags && s.tags[tag]) v += s.tags[tag]; }
  return v;
}
function SF(flag) {                   // 联动布尔效果
  for (const id of G.synergies) { const s = SYNERGY_MAP[id]; if (s && s.flag === flag) return true; }
  return false;
}
function CV(tag) {                    // 职业境界数值
  const cp = CLASS_POWER[G.classId]; if (!cp) return 0;
  let v = 0;
  for (let i = 0; i < G.classLevel; i++) { const t = cp[i]; if (t && t[tag]) v += t[tag]; }
  return v;
}
function CS(tag) {                    // 职业道契专属数值（职业 × 异象）
  let v = 0;
  for (const s of CLASS_SYNERGIES) {
    if (s.cls !== G.classId || !hasAnomaly(s.req) || !G.synergies.includes(s.id)) continue;
    if (s.ct && s.ct[tag]) v += s.ct[tag];
  }
  return v;
}
function SPV(tag) {                    // 特殊机制数值（含等级）
  let v = 0;
  for (const id of G.specials) {
    const s = SPECIALS[id]; if (!s || !s.tags || !s.tags[tag]) continue;
    const a = s.tags[tag]; const lv = G.specialLevels[id] || 1;
    v += (a[lv - 1] ?? a[a.length - 1] ?? 0);
  }
  return v;
}
function SPF(id) { return G.specials.includes(id); }
function CRV(tag) { let v = 0; for (const id of G.curses) { const c = CURSES[id]; if (c && c.tags && c.tags[tag]) v += c.tags[tag]; } return v; }
function hasCurse(id) { return G.curses.includes(id); }

function getGlobalMult() { return 1 + G.globalLevel * 0.13; }
function getAllyCount() {
  let c = 0;
  for (const e of G.enemies) if (e.isAlly) c++;
  for (const m of G.mines) if (!m.exploded) c++;
  for (const t of G.totems) c++;
  return Math.min(6, c);
}
function getAllyMult() { return SPF('ally') ? 1 + Math.min(6, getAllyCount()) * (0.12 + SPV('allyPower')) : 1; }
function getGuardCap() { return Math.min(34, 10 + Math.floor(G.room / 4) * 2 + SPV('guardCap')); }
function getDmgCap() { return BAL.dmgCapBase + G.room * BAL.dmgCapPerRoom; }

// 统一伤害出口：任何来源都必须经过这里，避免乘法叠乘失控
function finalizeDamage(base, pct, opts) {
  opts = opts || {};
  const sum = AV('allPct') + SV('allPct') + CS('allPct') + SPV('allPct') + (opts.pct || 0);
  let m = 1 + clamp(pct + sum, -0.75, BAL.pctCap);
  let d = Math.max(1, base) * m * getGlobalMult() * getAllyMult();
  if (hasCurse('weak')) d *= 0.88;
  if (G.nightDomain) d *= 0.78;
  if (SPF('tank')) d *= Math.max(0.55, 1 - 0.035 * Math.max(0, G.player.maxHp - 5));
  if (SPF('guard')) d = Math.min(d, getGuardCap());
  d = Math.min(d, getDmgCap() * (opts.capMult || 1));
  return Math.max(1, Math.round(d));
}
function dashDamage(o) {
  o = o || {};
  const p = G.player;
  const base = BAL.dashBase + AV('dashFlat') + CV('dashFlat') + (o.baseBonus || 0);
  let pct = AV('dashPct') + SV('dashPct') + CS('dashPct') + CV('dashPct') + SPV('chargePct') + (p.bloodActive ? AV('bloodPct') : 0);
  // 蓄能：随失去生命成长
  if (SPF('charge')) pct += SPV('chargeFactor') * Math.max(0, p.maxHp - p.hp);
  // 织界 / 势能 / 猎印 / 静域 / 命数 / 狂血 / 背刺
  if (SPF('weave')) pct += SPV('weavePct') * Math.min(4, G.combo);
  if (AV('momentum') > 0) pct += (AV('momentum') + SV('momentum')) * Math.min(1, p.momentumStacks / 5);
  if (AV('comboPct') > 0) pct += AV('comboPct') * Math.min(1, G.combo / 5);
  if (AL('sanctuary')) {
    const n = G.enemies.filter(e => !e.isAlly).length;
    if (AL('sanctuary') >= 3 || n <= (AL('sanctuary') === 2 ? 3 : 2)) pct += AV('lonerPct');
  }
  if (AL('fate') && p.hp / p.maxHp < 0.4) pct += AV('lowHpPct');
  if (p.rageTimer > 0) pct += AV('ragePct');
  if (o.backstab) pct += CS('backstab') + CV('backstab');
  if (p.stealTimer > 0 && G.classId === 'yingsha') pct += (hasSynergy('d_ying_swap') ? CS('backstab') : 0.25);
  let dmg = finalizeDamage(base, pct);
  // 离散倍率（超载 / 潮汐 / 豪赌）
  let m = 1;
  if (AL('overload') && p.dashCount % Math.max(2, Math.round(AV('overload'))) === 0) m *= 1.8;
  if (AL('tide') && p.dashCount % Math.max(2, Math.round(AV('tide'))) === 0) m *= 1.5;
  if (AL('gambit')) {
    let lo = AV('gambleMin'), hi = AV('gambleMax');
    if (hasSynergy('gambit_fate') && p.hp / p.maxHp < 0.4) lo += 0.25;
    m *= rand(lo, hi);
  }
  return Math.max(1, Math.min(Math.round(getDmgCap() * 1.45), Math.round(dmg * m)));
}
function spellDamage(base, key) {
  const pct = AV(key || 'bulletPct') + SV('allPct') * 0.5 + CS(key || 'bulletPct') + CV('allPct');
  return finalizeDamage(base, pct, { capMult: 0.7 });
}
function explodeDamage(base) {
  return finalizeDamage(base, AV('explodePct') + SV('explodePct') + SPV('explodePct'), { capMult: 0.8 });
}
function getExplosionRadius(base) { return base * (1 + AV('explodeR') + SV('explodeR') + SPV('explodeR')); }
function getDashDistance() { return BAL.dashDist * (1 + AV('dashDist') + SV('dashDist') + CS('dashDist') + SPV('dashDist')); }
function getDashCooldown() { return Math.max(0.24, BAL.dashCd * (1 + AV('dashCd') + SV('dashCd') + CRV('dashCd') + SPV('dashCd'))); }
function getMoveSpeed() {
  const berserk = (G.classId === 'wufu' && G.player && G.player.rageTimer > 0) ? SV('moveSpeed') : 0;
  return BAL.moveSpeed * (1 + AV('moveSpeed') + CV('moveSpeed') + CRV('moveSpeed') + berserk
    + (CLASSES[G.classId].passive.moveSpeed || 0) + (G.nightDomain ? -0.12 : 0));
}
function getEnemyHpMult() { return 1 + CRV('enemyHp'); }
function getEnemySpeedMult() { return (1 + CRV('enemySpeed')) * (1 + BAL.enemySpeedRoom * Math.max(0, G.room - 8)); }
function getEnemyAttackRateMult() { return (1 + CRV('enemyRate')) / (1 + BAL.enemyRateRoom * Math.max(0, G.room - 8)); }
function getEnemyDamage(room) { const r = room || G.room; return 1 + Math.floor(Math.max(0, r - 1) / BAL.enemyDmgStep); }
function hazardDmg() { return Math.max(1, Math.round(getEnemyDamage(G.room) * .6)); }
function enemyScale(room) { return 1 + BAL.enemyHpRoom*(room-1) + BAL.enemyHpQuad*(room-1)*(room-1); }

function checkSynergies(announce) {
  const active = [];
  for (const s of SYNERGIES) if (s.requires.every(r => hasAnomaly(r))) active.push(s.id);
  for (const s of CLASS_SYNERGIES) if (s.cls === G.classId && hasAnomaly(s.req)) active.push(s.id);
  for (const s of SPECIAL_SYNERGIES) if (SPF(s.sp) && s.req.every(r => hasAnomaly(r) || SPF(r) || G.classId === r)) active.push(s.id);
  const fresh = active.filter(x => !G.lastSynergies.includes(x));
  G.lastSynergies = active.slice();
  G.synergies = active;
  if (announce && fresh.length) {
    const s = SYNERGY_MAP[fresh[0]] || CLASS_MAP[fresh[0]] || SPECIAL_MAP[fresh[0]];
    if (s) { showToast('✦ 联动激活 · ' + s.name); G.flash = 0.45; G.flashColor = '#ffd477'; sfx('synergy'); }
    if (G.player) spawnParticles(G.player.x, G.player.y, 26, '#ffd477', 'shard');
  }
}

