'use strict';
// ============================================================
//  玩家系统（职业逻辑 + 玩家/冲刺/职业机制）
//  职责：职业晋升逻辑与玩家实体、冲刺、职业弹幕及每帧更新
//  依赖（全局）：G / BAL / CLASSES / CLASS_RULES / CLASS_STAGES / CLASS_LIST / ANOMALIES /
//    DASH_TIME / OX / OY / S / BREAKABLE / keys /
//    rnd / rand / clamp / dist / hexToRgb / screenFlash / spawnParticles / spawnRing /
//    showToast / sfx / drawGlow / PL / moveEntity / getMoveInput / getMoveSpeed /
//    getDashCooldown / getDashDistance / dashDamage / explode / explodeDamage /
//    getExplosionRadius / spellDamage / damageEnemy / spawnAllyShade / circleHitsWall /
//    AV / AL / SV / SPV / SPF / CS / CV / hasCurse / hasSynergy / addUltCharge
//  暴露（全局）：classNeed / gainPath / advanceClass / cycleClass / selectClass /
//    applyClassPassive / makePlayer / getTrailColor / gainSpirit / addShield / pushBullet /
//    spawnSwordQi / spawnLightningArc / spawnGearBlade / spawnRuneShot / spawnShadowShot /
//    spawnClassShot / spawnAnomalyShots / startDash / endDash / firePlayerRing /
//    updatePlayer / updateClassEffects
// ============================================================
function classNeed() { const r=CLASS_RULES[G.classId]; return r?r.need[Math.min(r.need.length-1,G.classLevel-1)]:999; }
function gainPath(kind, n) {
  const r=CLASS_RULES[G.classId]; if (!r||G.classLevel>=5) return;
  const w=(r.gain&&r.gain[kind])||0; if (!w) return;
  G.pathProgress=(G.pathProgress||0)+n*w;
  const need=classNeed();
  if (G.pathProgress>=need) { G.pathProgress=Math.max(0,G.pathProgress-need); advanceClass(); }
}
function advanceClass() {
  if (G.classLevel>=5) return;
  G.classLevel++;
  const c=CLASSES[G.classId], p=G.player;
  screenFlash(.45,c.color);
  if (p) { spawnParticles(p.x,p.y,30,c.color,'shard'); if (p.hp<p.maxHp) p.hp++; }
  const ability=c.lines[G.classLevel-1]||'能力觉醒';
  showToast(`境界突破 · ${CLASS_STAGES[G.classLevel-1]} · ${ability}`);
  sfx('level');
}
function cycleClass(dir) { G.classIndex = (G.classIndex + dir + CLASS_LIST.length) % CLASS_LIST.length; G.classId = CLASS_LIST[G.classIndex]; }
function selectClass(i) { if (i >= 0 && i < CLASS_LIST.length) { G.classIndex = i; G.classId = CLASS_LIST[i]; } }
function applyClassPassive() {
  const p = G.player, c = CLASSES[G.classId].passive;
  if (c.hp) { p.maxHp += c.hp; p.hp = p.maxHp; }
  if (c.charges) { p.maxDashCharges += c.charges; p.dashCharges = p.maxDashCharges; }
}

// ---- 职业系统逻辑（原 1232-1257 行，随玩家模块）----
// ============================================================
//  玩家 / 冲刺 / 职业机制
// ============================================================
function makePlayer() {
  return { x:0, y:0, r:6, hp:5, maxHp:5, dashCd:0, dashTimer:0,
    dashDir:{x:1,y:0}, dashSpeed:0, dashCharges:1, maxDashCharges:1,
    invuln:0, facing:{x:1,y:0}, echoTimer:0, pendingEcho:0, pendingEchoDir:null,
    returnTimer:0, returnPos:null, dashStart:null, bounceCount:0, maxBounces:1,
    isEcho:false, trail:[], shieldCharges:0, shieldTimer:0, reflectCd:0,
    contactCd:new Map(), momentumStacks:0, dashCount:0, rageTimer:0, stealTimer:0, stealCritUsed:false,
    regenCount:0, burnTrail:[], phaseUsed:false };
}
function getTrailColor() {
  let n = G.anomalies.length;
  if (n === 0) return CLASSES[G.classId].color;
  if (n >= 8) return `hsl(${(G.time*90)%360}, 95%, 68%)`;
  let r=0,g=0,b=0;
  let cnt=0;
  for (const id of G.anomalies) { const a=ANOMALIES[id]; if(!a) continue; const c = hexToRgb(a.color); r+=c.r; g+=c.g; b+=c.b; cnt++; }
  if (cnt) n=cnt;
  return `rgb(${clamp(Math.round(r/n*1.1+30),0,255)},${clamp(Math.round(g/n*1.1+30),0,255)},${clamp(Math.round(b/n*1.1+30),0,255)})`;
}
function gainSpirit(n) {
  if (G.classId !== 'xiuxian' && AL('soulbind') === 0) return;
  let v = n * (1 + CV('spiritGain') + CS('spiritGain'));
  if (hasCurse('leech')) v *= .5;
  G.spirit = Math.min(100, G.spirit + v);
}
function addShield(n) {
  const p = G.player;
  const cap = 3 + Math.round(AV('shield') + SV('shield') + SPV('shield'));
  p.shieldCharges = Math.min(cap, p.shieldCharges + n);
  p.shieldTimer = (hasCurse('brittle') ? 1.4 : 2.8) * (AL('mirror') >= 2 ? 1.5 : 1);
}

// ---- 职业弹幕 ----
function pushBullet(o) { G.bullets.push(Object.assign({ r:3, fromPlayer:true, life:1.2, color:'#8ee8ff', type:'orb', base:1, pierce:0 }, o)); }
function spawnSwordQi(p, isEcho) {
  let count = Math.round(2 + CV('swordCnt') + CS('swordCnt') + (AL('double') ? 1 : 0));
  let power = 1.6;
  if (G.spirit >= 100) { power = 2.6; count += 2; G.spirit = 0; screenFlash(.35,'#ffe9a8'); spawnParticles(p.x,p.y,20,'#ffe9a8','shard'); }
  if (isEcho) count = hasSynergy('d_sword_echo') ? count + 1 : Math.max(1, count - 1);
  count = Math.min(9, count);
  const baseA = Math.atan2(p.dashDir.y, p.dashDir.x);
  for (let i = 0; i < count; i++) {
    const a = baseA + (i - (count-1)/2) * .26;
    pushBullet({ x:p.x, y:p.y, vx:Math.cos(a)*310, vy:Math.sin(a)*310, r:4,
      color: power > 2 ? '#ffe9a8' : '#aaffee', type:'qi', base:power, life:1.1,
      pierce: power > 2 ? 1 : 0, homing: CV('homing') > 0 || G.classLevel >= 5 });
  }
}
function spawnLightningArc(p) {
  const n = 1 + Math.round(CV('lightningCnt') + CS('lightningCnt')*.3);
  const baseA = Math.atan2(p.dashDir.y, p.dashDir.x);
  for (let i = 0; i < n; i++) {
    const a = baseA + (i-(n-1)/2)*.45;
    pushBullet({ x:p.x, y:p.y, vx:Math.cos(a)*370, vy:Math.sin(a)*370, r:5,
      color:'#ffe477', type:'lightning', base:1.3, life:.75, pierce:1 + CV('jump') + CS('jump') + SV('bulletPierce'), homing:G.classLevel>=2 });
  }
  spawnParticles(p.x,p.y,8,'#ffe477','spark');
}
function spawnGearBlade(p) {
  const n = 1 + Math.round(CV('gearCnt') + CS('gearCnt'));
  const a0 = Math.atan2(p.dashDir.y, p.dashDir.x);
  for (let i=0;i<n;i++) {
    const a = a0 + (i-(n-1)/2)*.5;
    pushBullet({ x:p.x,y:p.y,vx:Math.cos(a)*280,vy:Math.sin(a)*280,r:5,
      color:'#ffb47d', type:'gear', base:2*(1 + (AL('overload') && p.dashCount % Math.max(2, Math.round(AV('overload'))) === 0 ? SV('bulletPct') : 0)),
      life:1.3, pierce:G.classLevel>=4?1:0, homing:true });
  }
}
function spawnRuneShot(p) {
  const a0 = Math.atan2(p.dashDir.y, p.dashDir.x);
  for (let i=0;i<3;i++) {
    const a = a0 + (i-1)*.34;
    pushBullet({ x:p.x,y:p.y,vx:Math.cos(a)*260,vy:Math.sin(a)*260,r:4,color:'#8deaff',type:'blade',base:1.9,life:1.1,homing:true }); // v0.8：1.4→1.9
  }
}
function spawnShadowShot(p) {
  const a = Math.atan2(p.dashDir.y, p.dashDir.x) + Math.PI;
  pushBullet({ x:p.x,y:p.y,vx:Math.cos(a)*330,vy:Math.sin(a)*330,r:4,color:'#ff8fd0',type:'blade',base:2.2,life:.9,pierce:1 });
}
function spawnClassShot(p, isEcho) {
  switch (G.classId) {
    case 'xiuxian': spawnSwordQi(p, isEcho); break;
    case 'leifa': spawnLightningArc(p); break;
    case 'jigong': spawnGearBlade(p); break;
    case 'fushi': spawnRuneShot(p); break;
    case 'yingsha': spawnShadowShot(p); break;
    case 'wufu': if (CV('dashFlat') >= 3) { spawnRing(p.x,p.y,32,'#ffcc88',.3,2); } break;
    case 'guixiu': if (AL('soulbind')) spawnAllyShade(p.x+rand(-10,10), p.y+rand(-10,10), false); break;
  }
}
// 通用异象弹幕
function spawnAnomalyShots(p, isEcho) {
  const a0 = Math.atan2(p.dashDir.y, p.dashDir.x);
  const scale = isEcho ? .6 : 1;
  const cnt = Math.round((AV('bulletCnt') + SV('bulletCnt')) * scale);
  for (let i=0;i<cnt;i++) {
    const a = a0 + (i-(cnt-1)/2)*.3;
    pushBullet({ x:p.x,y:p.y,vx:Math.cos(a)*300,vy:Math.sin(a)*300,r:4,color:'#a0f0ff',type:'blade',
      base:1.3, life:1.1, pierce:AV('bulletPierce')+SV('bulletPierce') });
  }
  const nova = Math.round((AV('nova') + SV('nova')) * scale);
  for (let i=0;i<nova;i++) {
    const a = (i/Math.max(1,nova))*Math.PI*2 + G.time;
    pushBullet({ x:p.x,y:p.y,vx:Math.cos(a)*190,vy:Math.sin(a)*190,r:4,color:'#ffb066',type:'orb',
      base:1.2*(1+AV('bulletPct')),life:1.3 });
  }
  const orbit = Math.round((AV('orbitCnt') + SV('orbitCnt')) * scale);
  for (let i=0;i<orbit;i++) {
    const a = (i/Math.max(1,orbit))*Math.PI*2 + G.time*2;
    pushBullet({ x:p.x,y:p.y,vx:Math.cos(a)*240,vy:Math.sin(a)*240,r:4,color:'#b9a0ff',type:'orb',
      base:1.4, life:.9 + AL('orbit')*.2, pierce:AV('bulletPierce'), homing:AL('orbit')>=2 });
  }
  const blade = Math.round(AV('bladeCnt') * scale);
  for (let i=0;i<blade;i++) {
    const a = a0+(i-(blade-1)/2)*.22;
    pushBullet({ x:p.x,y:p.y,vx:Math.cos(a)*330,vy:Math.sin(a)*330,r:4,color:'#aaffee',type:'qi',base:1.5,life:1 });
  }
  if (SPF('arcanum')) {
    const n = Math.round(SPV('arcaneCnt') * scale);
    for (let i=0;i<n;i++) {
      const a = a0+(i-(n-1)/2)*.5;
      pushBullet({ x:p.x,y:p.y,vx:Math.cos(a)*260,vy:Math.sin(a)*260,r:4,color:'#c9a8ff',type:'orb',base:1.5,life:1.2,homing:true });
    }
  }
  if (AL('mirrorShade')) {
    const n = Math.round((AV('mirrorShot') + SV('mirrorShot')) * scale);
    for (let i=0;i<n;i++) {
      const a = rnd()*Math.PI*2;
      pushBullet({ x:p.x,y:p.y,vx:Math.cos(a)*250,vy:Math.sin(a)*250,r:3,
        color: CS('ghostShot') ? '#cc99ff' : '#9fffdc', type:'orb', base:1.4+AV('bulletPct')+(AL('mirrorShade')>=3?1:0),
        life:1, homing:!!CS('ghostShot') });
    }
  }
}

// ---- 冲刺开始 ----
function startDash(dx, dy, isEcho) {
  const p = G.player;
  const len = Math.hypot(dx, dy) || 1;
  p.dashDir = { x: dx / len, y: dy / len };
  if (!isEcho) {
    if (p.dashCharges <= 0 || p.dashTimer > 0) return;
    p.dashCharges--; p.dashCount++; G.dashStats.count++; p.dashHitAny = false; p.ultHitCharged = false;
    gainPath('dash',1);
    p.momentumStacks = Math.min(5, p.momentumStacks + 1);
    if (p.dashCd <= 0) p.dashCd = getDashCooldown();
    // 血祭 / 血色循环（只有实际扣血/扣上限才获得血祭伤害加成）
    p.bloodActive = false;
    if (AL('bloodpact') && p.hp > 1) {
      if (hasSynergy('blood_cycle') && G.bloodCycleUsed !== G.room) {
        G.bloodCycleUsed = G.room; p.maxHp = Math.max(1, p.maxHp - 1); p.hp = Math.min(p.hp, p.maxHp);
        p.bloodActive = true;
        if (hasSynergy('blood_berserk')) p.rageTimer = 4;
      } else {
        p.hp--; p.bloodActive = true; G.shake = Math.max(G.shake,4); spawnParticles(p.x,p.y,6,'#cc2222','spark');
        if (hasSynergy('blood_berserk')) p.rageTimer = 4;
      }
    }
    // 地雷
    if (AL('mine')) G.mines.push({ x:p.x, y:p.y, fuse:2 - (hasSynergy('mine_tide') ? .5 : 0), exploded:false });
    // 慢速 / 停摆
    if (AL('slowmo')) G.slowmoTimer = .35 + AL('slowmo')*.06;
    if (AV('bulletFreeze') > 0) { G.bulletFreeze = Math.max(G.bulletFreeze||0, AV('bulletFreeze') + SV('bulletFreeze')); }
    // 护盾（守护 / 护灵 / 静界）
    if (SPF('guard')) addShield(1);
    if (AL('guardian') && p.dashCount % Math.max(2, 4 - AL('guardian')) === 0) addShield(1);
    if (hasSynergy('beacon_guardian') && G.totems.length && p.dashCount % 3 === 0) addShield(1);
    if (hasSynergy('sanctuary_mirror') && G.enemies.filter(e=>!e.isAlly).length <= 2 && p.dashCount % 3 === 0) addShield(1);
    // 归元
    if (AL('sanctuary2') && p.dashCount % Math.max(3, Math.round(AV('regen'))) === 0 && G.roomHeals < 2 + SV('roomHeal')) {
      if (p.hp < p.maxHp) { p.hp++; G.roomHeals++; spawnParticles(p.x,p.y,8,'#a8ffea'); }
    }
    // 职业与异象弹幕
    spawnClassShot(p, false); spawnAnomalyShots(p, false);
    // 磁力 / 反转
    if (AL('magnet')) {
      const range = 118 * (AV('reflectRange') + 1 + SV('reflectRange'));
      for (const b of G.bullets.slice()) {
        if (b.fromPlayer) continue;
        if (dist(b.x,b.y,p.x,p.y) < range) {
          b.vx*=-1; b.vy*=-1; b.fromPlayer=true; b.reflected=true; b.life=3;
          b.color='#66ccff'; b.base=1 + AV('reflectDmg') + SV('reflectDmg');
          if (hasSynergy('magnet_prism2')) {
            b.vx*=1.2; b.vy*=1.2;
            pushBullet({ x:b.x, y:b.y, vx:-b.vx*.9, vy:-b.vy*.9, r:b.r, color:b.color, type:'orb',
              base:b.base, life:2.4, reflected:true });
          }
        }
      }
      drawGlow(p.x, p.y, range*.8, '#ff66cc', .12);
    }
    sfx('dash');
    spawnParticles(p.x,p.y,5,getTrailColor(),'spark');
  }
  p.dashTimer = DASH_TIME;
  p.dashSpeed = getDashDistance() / DASH_TIME;
  p.invuln = DASH_TIME + BAL.dashInvuln + AV('dashInvuln') + SV('dashInvuln');
  p.dashStart = { x:p.x, y:p.y };
  p.bounceCount = 0; p.isEcho = !!isEcho; p.phaseUsed = false; p.phaseBoomed = false; p.phaseRefunded = false;
  for (const e of G.enemies) if (!e.isAlly) e.hitByDash = false;
}

// ---- 冲刺终点效果 ----
function endDash() {
  const p = G.player;
  if (!p.isEcho && !p.dashHitAny) G.dashStats.miss = (G.dashStats.miss || 0) + 1;
  const x = p.x, y = p.y, t = getTrailColor();
  p.dashTimer = 0;
  const echoMode = p.isEcho;
  const tideOn = AL('tide') && p.dashCount % Math.max(2, Math.round(AV('tide'))) === 0;
  const overOn = AL('overload') && p.dashCount % Math.max(2, Math.round(AV('overload'))) === 0;
  const boost = (tideOn ? 1.5 : 1) * (overOn ? 1.8 : 1);

  // 爆冲 / 超载爆炸 / 裂界
  if (AV('endBurst') > 0 || (overOn && AL('overload') >= 3) || hasSynergy('rift_nova')) {
    const dmg = explodeDamage(Math.max(1, AV('endBurst') || 2));
    explode(x, y, getExplosionRadius(52)*boost, dmg, true);
    spawnRing(x,y,getExplosionRadius(52)*boost,'#ff8844',.35,3);
  }
  // 霜痕
  if (AV('freeze') > 0) {
    const rad = 58 + AL('frost')*10 + SPF('frostbite')*10;
    for (const e of G.enemies) if (!e.isAlly && dist(x,y,e.x,e.y) < rad+e.r) {
      e.freezeTimer = Math.max(e.freezeTimer||0, AV('freeze') + SV('freeze') + SPV('freeze'));
      e.slowTimer = Math.max(e.slowTimer||0, e.freezeTimer);
      e.frostMarked = true;
      if (hasSynergy('frost_quake') || SPF('frostbite')) damageEnemy(e, spellDamage(SPV('shatterDmg')+1), false);
    }
    spawnParticles(x,y,12,'#8deaff','frost'); spawnRing(x,y,rad,'#8deaff',.4,2);
  }
  // 震荡 / 震波
  if (AV('quake') > 0 || hasSynergy('frost_quake') || hasSynergy('d_wufu_bounce') || G.classId === 'wufu' && G.classLevel >= 2) {
    const rad = getExplosionRadius(44 + AL('quake')*10), dmg = spellDamage(1 + AV('quake') + SV('quake'));
    for (const e of G.enemies.slice()) if (!e.isAlly && dist(x,y,e.x,e.y)<rad+e.r) {
      damageEnemy(e,dmg,false);
      if (hasSynergy('frost_quake')) { e.freezeTimer = Math.max(e.freezeTimer||0, .4); e.slowTimer = Math.max(e.slowTimer||0, .4); }
    }
    if (AL('quake') >= 3) {
      const gx=Math.floor((x-OX)/S), gy=Math.floor((y-OY)/S);
      for(let yy=gy-1;yy<=gy+1;yy++) for(let xx=gx-1;xx<=gx+1;xx++) if(G.grid[yy]?.[xx]===BREAKABLE){ G.grid[yy][xx]=0; spawnParticles(OX+xx*S+S/2,OY+yy*S+S/2,6,'#aa8855'); }
    }
    spawnRing(x,y,rad,'#d5a66b',.32,2);
  }
  // 灼烧 / 火径
  if (AV('burn') > 0 || hasSynergy('frost_ember') || hasSynergy('scorch_nova')) {
    const rad = (62 + SV('burn')*8) * (AL('scorch') >= 2 ? 1.4 : 1), dmg = spellDamage(1 + AV('burn') + SV('burn'));
    for (const e of G.enemies.slice()) if (!e.isAlly && dist(x,y,e.x,e.y)<rad+e.r) {
      damageEnemy(e,dmg,false); e.burnTimer=1.6;
    }
    spawnParticles(x,y,10,'#ff925e','ember');
  }
  if (AV('trailBurn') > 0 || hasSynergy('ember_echo')) {
    const dmg = spellDamage(AV('trailBurn') + SV('trailBurn') || 1);
    const rad = AL('emberTrail') >= 2 ? 26 : 18;
    for (const q of p.burnTrail) for (const e of G.enemies.slice()) if (!e.isAlly && dist(q.x,q.y,e.x,e.y)<rad+e.r) { damageEnemy(e,dmg,false); break; }
  }
  p.burnTrail = [];
  // 瞬影刃痕：沿冲刺路径造成一次伤害（每个敌人最多一次）
  const trailDmg = AV('trailDmg') + SV('trailDmg') + CS('trailDmg');
  if (trailDmg > 0 && p.trail.length) {
    const rad = (AL('blink') >= 3 ? 28 : 18) * (hasSynergy('blink_phase') && p.phaseUsed ? 1.5 : 1);
    const hitSet = new Set();
    for (const q of p.trail) for (const e of G.enemies.slice()) {
      if (e.isAlly || hitSet.has(e)) continue;
      if (dist(q.x,q.y,e.x,e.y) < rad + e.r) { hitSet.add(e); damageEnemy(e, spellDamage(trailDmg), false, 'other'); }
    }
  }
  // 引力 / 涡旋
  if (AV('pull') > 0 || hasSynergy('gravity_mine')) {
    const rad = 76 + AL('gravity')*18, f = AV('pull') + SV('pull');
    for (const e of G.enemies) if (!e.isAlly && dist(x,y,e.x,e.y)<rad) {
      const dx=x-e.x, dy=y-e.y, d=Math.hypot(dx,dy)||1;
      e.x+=dx/d*f*.6; e.y+=dy/d*f*.6;
      if (AL('gravity')>=3 || hasSynergy('gravity_vortex')) damageEnemy(e,spellDamage(1),false);
    }
    spawnParticles(x,y,14,'#a58cff','spark'); spawnRing(x,y,rad,'#a58cff',.4,2);
  }
  if (AV('vortex') > 0) {
    G.hazards.push({ type:'vortex', x, y, r:46, life:AV('vortex'), maxLife:AV('vortex'),
      force:30 + AV('pull'), tick:0, friendly:true, dmg:0,
      vortexDmg: AL('vortex')>=3 ? spellDamage(1) : 0, tickEvery:.7 });
  }
  // 裂隙（起点爆发）
  if (AV('rift') > 0 && !echoMode) {
    const sx=p.dashStart?.x??x, sy=p.dashStart?.y??y, rad=34+AL('rift')*10+SV('explodeR')*20;
    for (const e of G.enemies.slice()) if (!e.isAlly && dist(sx,sy,e.x,e.y)<rad+e.r) damageEnemy(e,explodeDamage(AV('rift')),false);
    spawnRing(sx,sy,rad,'#ff7edb',.4,3); spawnParticles(sx,sy,12,'#ff7edb','shard');
    if (AL('rift')>=3) G.hazards.push({ type:'riftBoom', x:sx, y:sy, r:rad*.7, life:.65, maxLife:.65 });
    if (hasSynergy('star_rift')) { for (let i=0;i<2;i++) { const a=G.time+i*Math.PI; pushBullet({ x:sx,y:sy,vx:Math.cos(a)*240,vy:Math.sin(a)*240,r:4,color:'#b9a0ff',type:'orb',base:1.4,life:.9,homing:true }); } }
    if (hasSynergy('rift_nova')) firePlayerRing(sx,sy,4,220,'#ffb066',1.2);
  }
  // 雷召
  if (AV('bolt') > 0) {
    const targets = G.enemies.filter(e=>!e.isAlly).sort((a,b)=>dist(x,y,a.x,a.y)-dist(x,y,b.x,b.y)).slice(0, Math.round(AV('bolt')+SV('bolt')));
    for (const e of targets) {
      damageEnemy(e, spellDamage(1.6 + AV('bulletPct')*.5 + (AL('stormcall')>=3 ? 1.2 : 0)), false);
      PL(x, y, e.x, e.y, '#fff2a0', 1); drawGlow(e.x,e.y,16,'#ffe477',.5);
      if (hasSynergy('storm_prism')) firePlayerRing(e.x,e.y,3,200,'#ffe477',.9);
    }
    spawnParticles(x,y,10,'#ffe477','spark');
  }
  // 符阵（友方：减速+持续伤害敌人，不再伤害/减速玩家）
  if (AV('rune') > 0 || G.classId === 'fushi') {
    const isFushi = G.classId === 'fushi';
    const runeLv = AL('rune') || 0;
    const rp = isFushi ? (CV('runePower') + CS('runePower') + runeLv) : runeLv;
    const dur = (isFushi ? 2.2 + rp*.08 : Math.max(2, AV('rune'))) + CS('runePower')*.5;
    const rad = (isFushi ? 44 + Math.min(14, rp*2.5) : 40 + runeLv*5) + CS('runePower')*8;
    const tickDmg = isFushi ? spellDamage(0.7 + rp*.22) : (runeLv >= 3 ? spellDamage(1) : 0);
    G.hazards.push({ type:'rune', x, y, r:rad, life:dur, maxLife:dur, tick:.2, tickEvery:.55,
      dmg:0, friendly:true, runeDmg:tickDmg, src:'other',
      runeHex:hasSynergy('rune_hex'), iceBurst:isFushi && G.classLevel>=5 });
    spawnRing(x,y,44,'#8deaff',.35,2);
    if (isFushi) {
      const sx = p.dashStart ? p.dashStart.x : x, sy = p.dashStart ? p.dashStart.y : y;
      if (Math.hypot(sx-x, sy-y) > 30) {
        G.hazards.push({ type:'rune', x:sx, y:sy, r:rad*.62, life:dur*.55, maxLife:dur*.55, tick:.35, tickEvery:.55,
          dmg:0, friendly:true, runeDmg:tickDmg, src:'other', runeHex:hasSynergy('rune_hex') });
        spawnRing(sx,sy,36,'#8deaff',.3,2);
      }
    }
  }
  // 信标图腾（冲刺终点放置，Lv2 攻速 +35%，Lv3 伤害 +40%）
  if (AL('beacon')) {
    if (G.totems.length < 3 + CS('totemCap') && !circleHitsWall(x, y, 4)) {
      G.totems.push({ x, y, life:9, maxLife:9, timer:.4,
        rate:1.15 / (1 + AV('totemRate')), dmg:1.6 * (1 + AV('totemDmg')) });
      spawnRing(x,y,20,'#ffe0a0',.35,2);
    }
    for (const t of G.totems) {
      if (AV('totemRate')) t.rate = 1.15 / (1 + AV('totemRate'));
      if (AV('totemDmg')) t.dmg = 1.6 * (1 + AV('totemDmg'));
    }
  }
  // 镜界护盾
  if (AV('shieldEnd') > 0) addShield(1 + SV('shield'));
  // 新星（终点环形弹）
  if (hasSynergy('rift_nova') || hasSynergy('nova_tide')) firePlayerRing(x,y,4,210,'#ffb066',1.1);
  // 火径记录
  spawnRing(x, y, 26, t, .22, 2);
  p.isEcho = false;

  // 回声 / 折返调度
  if (!echoMode) {
    if (AV('echoCnt') > 0) {
      p.pendingEcho = Math.round(AV('echoCnt') + SV('echoCnt'));
      p.pendingEchoDir = { x:p.dashDir.x, y:p.dashDir.y }; p.echoTimer = .22;
    }
    if (AL('return') > 0 && p.dashStart) {
      p.returnPos = { x:p.dashStart.x, y:p.dashStart.y }; p.returnTimer = AV('returnDelay');
    }
  }
}
function firePlayerRing(x, y, n, spd, color, base) {
  for (let i=0;i<n;i++) {
    const a=(i/n)*Math.PI*2+G.time;
    pushBullet({ x,y,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,r:4,color,type:'orb',base:base||1.2,life:1.1 });
  }
}

// ---- 玩家每帧 ----
function updatePlayer(dt) {
  const p = G.player; if (!p) return;
  if (G.ultCd > 0) G.ultCd = Math.max(0, G.ultCd - dt);
  if (G.shadeBoost > 0) G.shadeBoost = Math.max(0, G.shadeBoost - dt);
  if (p.dashCd > 0) p.dashCd -= dt;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.reflectCd > 0) p.reflectCd -= dt;
  if (p.rageTimer > 0) p.rageTimer -= dt;
  if (p.ultCritTimer > 0) { p.ultCritTimer -= dt; if (p.ultCritTimer <= 0) p.ultCritReady = false; }
  if (p.stealTimer > 0) { p.stealTimer -= dt; if (p.stealTimer <= 0) p.stealCritUsed = false; }
  if (p.slowTimer > 0) p.slowTimer -= dt;
  if (p.freezeTimer > 0) p.freezeTimer -= dt;
  if (p.shieldCharges > 0 && p.shieldTimer > 0) { p.shieldTimer -= dt; if (p.shieldTimer <= 0) p.shieldCharges = 0; }
  for (const [id, cd] of p.contactCd) { if (cd - dt <= 0) p.contactCd.delete(id); else p.contactCd.set(id, cd-dt); }
  if (G.comboTimer > 0) { G.comboTimer -= dt; if (G.comboTimer <= 0) G.combo = 0; }

  let { mx, my } = getMoveInput();
  if (AL('reverse')) { mx=-mx; my=-my; }
  // 引力场
  if (G.gravitySource) {
    const gs=G.gravitySource, gdx=gs.x-p.x, gdy=gs.y-p.y, gd=Math.hypot(gdx,gdy);
    if (gd>30) { const st=gs.force*dt, nx=p.x+gdx/gd*st, ny=p.y+gdy/gd*st;
      if (!circleHitsWall(nx,ny,p.r)) { p.x=nx; p.y=ny; } }
  }
  if (p.dashTimer > 0) {
    p.trail.push({ x:p.x, y:p.y, life:.3, maxLife:.3, color:getTrailColor() });
    if (p.trail.length > 60) p.trail.shift();
    if ((AV('trailBurn') > 0 || hasSynergy('ember_echo')) && p.burnTrail.length < 40) p.burnTrail.push({ x:p.x, y:p.y });
  }
  for (let i=p.trail.length-1;i>=0;i--) { p.trail[i].life-=dt; if (p.trail[i].life<=0) p.trail.splice(i,1); }

  if (p.dashTimer > 0) {
    p.dashTimer -= dt;
    const sub = 4;
    for (let i=0;i<sub;i++) {
      if (p.dashTimer <= 0) break;
      moveEntity(p, p.dashDir.x*(p.dashSpeed*dt)/sub, p.dashDir.y*(p.dashSpeed*dt)/sub, true);
    }
    // 冲刺命中
    for (const e of G.enemies.slice()) {
      if (e.isAlly || e.hitByDash) continue;
      if (dist(p.x,p.y,e.x,e.y) < p.r+e.r+2) {
        e.hitByDash = true; gainPath('dashHit',1);
        // 背刺（影刹 / 潜行）
        const backstab = (G.classId==='yingsha' || CS('backstab')>0) &&
          (e.dir && (e.dir.x*p.dashDir.x + e.dir.y*p.dashDir.y) > -0.2);
        p.dashHitAny = true;
        if (!p.ultHitCharged) { p.ultHitCharged = true; addUltCharge(5); }
        let dmg = dashDamage({ backstab });
        damageEnemy(e, dmg, false, 'dash');
        if (AL('hex') > 0) e.vulnTimer = 3;
        if (AL('siphon') > 0 && rnd() < AV('hitHeal')) {
          p.hp=Math.min(p.maxHp,p.hp+1); spawnParticles(p.x,p.y,6,'#ff8fb0');
          if (AL('siphon') >= 3) p.dashCharges = Math.min(p.maxDashCharges, p.dashCharges + 1);
          if (hasSynergy('siphon_heart')) addShield(1);
        }
        if (AL('swap')) {
          const ox=p.x, oy=p.y; p.x=e.x; p.y=e.y; e.x=ox; e.y=oy;
          if (circleHitsWall(p.x,p.y,p.r)) { p.x=ox; p.y=oy; e.x=ox; e.y=oy; }
          if (AL('swap')>=2) p.invuln=Math.max(p.invuln,.5);
          if (AL('swap')>=3) explode(e.x,e.y,45,explodeDamage(1),true);
          if (CS('backstab')) { p.stealTimer = 2; p.stealCritUsed = false; }
        }
      }
    }
    // 磁力在冲刺过程持续反转
    if (AL('magnet')) {
      const range = 118*(AV('reflectRange')+1+SV('reflectRange'));
      for (const b of G.bullets.slice()) if (!b.fromPlayer && dist(b.x,b.y,p.x,p.y)<range) {
        b.vx*=-1; b.vy*=-1; b.fromPlayer=true; b.reflected=true; b.life=3;
        b.color='#66ccff'; b.base=1+AV('reflectDmg')+SV('reflectDmg');
        if (hasSynergy('magnet_prism2')) pushBullet({ x:b.x, y:b.y, vx:-b.vx*.9, vy:-b.vy*.9, r:b.r,
          color:b.color, type:'orb', base:b.base, life:2.4, reflected:true });
      }
    }
    if (p.dashTimer <= 0) endDash();
  } else if (mx || my) {
    p.facing.x=mx; p.facing.y=my;
    const slow = (p.slowTimer>0?.55:1) * (p.freezeTimer>0?.2:1);
    moveEntity(p, mx*getMoveSpeed()*slow*dt, my*getMoveSpeed()*slow*dt, false);
    if (p.momentumStacks > 0) p.momentumStacks = Math.max(0, p.momentumStacks - dt*.5);
  }
  if (AL('phase') && p.dashTimer <= 0 && circleHitsWall(p.x,p.y,p.r)) {
    if (p.dashStart) { p.x=p.dashStart.x; p.y=p.dashStart.y; }
  }
  if (p.dashCd <= 0 && p.dashCharges < p.maxDashCharges) {
    p.dashCharges++; p.dashCd = getDashCooldown();
  }
  if (p.pendingEcho > 0 && p.echoTimer > 0) {
    p.echoTimer -= dt;
    if (p.echoTimer <= 0 && p.pendingEchoDir) {
      p.pendingEcho--; const d=p.pendingEchoDir;
      if (p.pendingEcho <= 0) p.pendingEchoDir=null;
      startDash(d.x,d.y,true);
      spawnClassShot(p,true); spawnAnomalyShots(p,true);
      if (p.pendingEcho > 0) p.echoTimer=.22;
    }
  }
  if (p.returnTimer > 0) {
    p.returnTimer -= dt;
    if (p.returnTimer <= 0 && p.returnPos) {
      const dx=p.returnPos.x-p.x, dy=p.returnPos.y-p.y; p.returnPos=null;
      const retShock = AL('return') >= 3;
      startDash(dx,dy,true);
      if (retShock) explode(p.x,p.y,45,explodeDamage(1),true);
      if (hasSynergy('time_loop') && AV('echoCnt')>0) {
        p.pendingEcho=1; p.pendingEchoDir={ x:dx/(Math.hypot(dx,dy)||1), y:dy/(Math.hypot(dx,dy)||1) }; p.echoTimer=.22;
      }
      if (G.classId==='wufu' && G.classLevel>=2) spawnRing(p.x,p.y,36,'#ffcc88',.3,2);
      if (hasSynergy('void_return')) { p.dashCharges=Math.min(p.maxDashCharges,p.dashCharges+1); p.invuln+=.15; }
    }
  }
}

// ---- 职业持续效果 ----
function updateClassEffects(dt) {
  const p=G.player; if (!p) return;
  // 境界突破改由职业专属晋升途径驱动（gainPath → advanceClass）
  // 仙气光环
  if (G.classId==='xiuxian' && G.classLevel>=2) {
    G.auraTimer-=dt;
    if (G.auraTimer<=0) {
      G.auraTimer=.5;
      const rad=(34+G.classLevel*7)*(p.dashTimer>0?1.5:1), dmg=spellDamage((p.dashTimer>0?2:1)+CV('auraDmg'));
      for (const e of G.enemies.slice()) if (!e.isAlly && !e.hidden && dist(p.x,p.y,e.x,e.y)<rad+e.r) damageEnemy(e,dmg,false);
    }
  }
  // 机关炮台
  if (G.classId==='jigong' && CV('turret')>0) {
    G.turretTimer=(G.turretTimer||0)-dt;
    if (G.turretBoost>0) G.turretBoost=Math.max(0,G.turretBoost-dt);
    if (G.turretTimer<=0) {
      G.turretTimer=G.turretBoost>0?.7:1.4;
      const target=G.enemies.find(e=>!e.isAlly&&!e.hidden);
      if (target) { const a=Math.atan2(target.y-p.y,target.x-p.x);
        pushBullet({ x:p.x,y:p.y,vx:Math.cos(a)*240,vy:Math.sin(a)*240,r:4,color:'#ffc28a',type:'gear',base:2,life:1.1,homing:true }); }
    }
  }
  // 影分身
  if (G.classId==='yingsha' && G.classLevel>=5 && (G.shadowTimer=(G.shadowTimer||0)-dt)<=0) {
    G.shadowTimer=5; spawnAllyShade(p.x+rand(-14,14),p.y+rand(-14,14),true);
  }
  // 符箓师：静止时缓慢回充能
  if (G.classId==='fushi' && !(keys['a']||keys['d']||keys['w']||keys['s']) && (G.fuTimer=(G.fuTimer||0)-dt)<=0) {
    G.fuTimer=2.2; p.dashCd=Math.max(0,p.dashCd-.15);
  }
}
