'use strict';
// ============================================================
//  Boss 读条 / AI
//  职责：Boss 非弹幕读条技能与第二段连招、追击冲刺、阶段转换与狂暴、九位 Boss 专属 AI
//  依赖（全局）：G / BOSS_MAP / OX / OY / S / ROOM_W / ROOM_H / rnd / rand / dist / clamp / circleHitsWall / hazardDmg / hitPlayer / showToast / sfx / screenFlash / spawnRing / spawnParticles / pushBullet / getEnemySpeedMult / getEnemyAttackRateMult / spawnEnemy / spawnAllyShade / spawnAbyssMinion / abyssMinionCount / spawnRoomSummon / spawnDarkPlayer / enemyBullet / fireRingB / fireAimedB（以上敌人相关全局来自 enemies.js）
//  暴露（全局）：BOSS_CASTS / BOSS_CAST_RECOVERY / bossCastDR / startBossCast / resolveBossCast / startComboCast / resolveComboCast / scheduleChaseDash / updateBossChase / updateBossCast / bossTransition / updateBoss / bossApproach / BOSS_AI
// ============================================================
// ============================================================
//  Boss 非弹幕读条技能（v0.6）：霸体不可打断 + 分层减伤/免疫 + 落点锁定 + 破绽窗
// ============================================================
// v0.9 数据驱动弹幕 pattern：第二段连招的弹幕由 combo.pattern 描述，统一由 fireComboPattern 解释。
// 支持 ring（环形，spin 随时间旋转）/ fan（扇形自瞄）/ spiral（无偏置环形）/ homing（追踪）/ aimed（密集自瞄）/ haste（加速）
// 可选字段：n 数量、spd 速度、spread 相邻间隔(rad)、arc 总张角(rad)、gap 中央缺口(rad，安全通道)、
//           r 半径、life 存活秒、color 颜色、spin 环形旋转系数、turnRate 追踪转向、toast 提示文案
const BOSS_CASTS = {
  nameless:  { name:'镜影换位', dur:1.3,  cd:9.0,  hint:'不可打断 · 离开红圈，避免被换位贴脸',
    combo:{ name:'镜潮横扫', dur:0.8, pattern:{ type:'ring', n:10, spd:200 } } },
  abyss:     { name:'深渊吞噬', dur:1.4,  cd:9.5,  hint:'不可打断 · 清小怪可削弱回血',
    combo:{ name:'暗渊喷涌', dur:0.75, pattern:{ type:'fan', n:8, arc:1.9, gap:0.55, spd:170 } } },
  chaos:     { name:'秩序重构', dur:1.45, cd:10.0, hint:'不可打断 · 离开锁定火场，待破绽爆发',
    combo:{ name:'相位乱流', dur:0.8, pattern:{ type:'spiral', n:14, spd:170 } } },
  night:     { name:'长夜降临', dur:1.45, cd:10.0, hint:'不可打断 · 离开锁定落点，勿被瞬移贴身',
    combo:{ name:'夜幕重压', dur:0.75, pattern:{ type:'homing', n:3, spd:150 } } },
  void:      { name:'引力坍缩', dur:1.35, cd:9.5,  hint:'不可打断 · 远离黑洞落点，留冲刺抗拉扯',
    combo:{ name:'引力残响', dur:0.7, pattern:{ type:'aimed', n:6, spd:185 } } },
  ember:     { name:'熔岩改写', dur:1.5,  cd:9.0,  hint:'不可打断 · 侧移避开熔岩带',
    combo:{ name:'烈焰风暴', dur:0.8, pattern:{ type:'ring', n:8, spd:195 } } },
  frostking: { name:'绝对零度', dur:1.45, cd:9.5,  hint:'不可打断 · 离开锁定冰域',
    combo:{ name:'霜刺齐射', dur:0.7, pattern:{ type:'fan', n:8, spd:210 } } },
  clock:     { name:'时间回溯', dur:1.4,  cd:10.0, hint:'不可打断 · 蓄势待破绽，勿硬拼',
    combo:{ name:'时滞加速', dur:0.6, pattern:{ type:'haste', toast:'时滞加速 · 弹幕变快' } } },
  hydra:     { name:'万相再生', dur:1.45, cd:9.5,  hint:'不可打断 · 优先清新生小怪，待破绽爆发',
    combo:{ name:'万相毒环', dur:0.8, pattern:{ type:'ring', n:9, spd:175 } } },
};
// 各 pattern 类型的默认参数（v0.7 等价映射：与旧 switch 分支的 r/life/color/spread 逐字段一致）
const PATTERN_DEFAULTS = {
  ring:   { r:4,   life:4.5, spin:1 },
  fan:    { r:4,   life:4,   spread:.22 },
  spiral: { r:3.5, life:4.5, color:'#cc88ff' },
  homing: { r:4,   life:5,   spread:.6, color:'#aa66ff', turnRate:1.1 },
  aimed:  { r:4,   life:3.6, spread:.16, color:'#8866ff' },
};
function comboPatternOf(info) {
  if (!info) return null;
  if (info.pattern) return info.pattern;
  if (info.kind) return { type: info.kind, n: info.n || 0, spd: info.spd || 0 }; // 兼容 v0.7 kind 写法
  return null;
}
// 生成一次连招弹幕：base 为「朝玩家」的方向角，spd 为已乘狂暴系数的速度
function fireComboPattern(e, spec, base, spd, dmg) {
  const D = PATTERN_DEFAULTS[spec.type] || {};
  const n = spec.n || 0;
  const r = spec.r !== undefined ? spec.r : D.r;
  const life = spec.life !== undefined ? spec.life : D.life;
  const color = spec.color || D.color || e.color;
  const gap = spec.gap || 0;
  const angles = [];
  if (spec.type === 'ring' || spec.type === 'spiral') {
    const spin = spec.type === 'ring' ? (spec.spin !== undefined ? spec.spin : D.spin) : 0;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + (spin ? G.time * spin : 0);
      if (gap > 0 && Math.abs(Math.atan2(Math.sin(a - base), Math.cos(a - base))) < gap / 2) continue; // 缺口 = 安全通道
      angles.push(a);
    }
  } else if (spec.type === 'fan' || spec.type === 'homing' || spec.type === 'aimed') {
    const spread = spec.spread !== undefined ? spec.spread : D.spread;
    if (gap > 0) {
      // 带中央缺口的扇形：子弹分成左右两翼，缺口始终对准玩家（可读安全通道）
      const arc = spec.arc !== undefined ? spec.arc : (n - 1) * spread + gap;
      const side = arc / 2 - gap / 2;       // 每翼张角
      const nL = Math.floor(n / 2), nR = n - nL;
      for (let i = 0; i < nL; i++) angles.push(base - gap / 2 - (i + 0.5) * (side / nL));
      for (let i = 0; i < nR; i++) angles.push(base + gap / 2 + (i + 0.5) * (side / nR));
    } else {
      for (let i = 0; i < n; i++) angles.push(base + (i - (n - 1) / 2) * spread);
    }
  }
  for (const a of angles) {
    const b = { x:e.x, y:e.y, vx:Math.cos(a) * spd, vy:Math.sin(a) * spd, r, fromPlayer:false, life, color, dmg };
    if (spec.type === 'homing') { b.homing = true; b.turnRate = spec.turnRate !== undefined ? spec.turnRate : D.turnRate; }
    pushBullet(b);
  }
  return angles.length;
}
const BOSS_CAST_RECOVERY = 1.5;
// 读条期间伤害减免：前中期减半 → 中后期 75% → 25 层起完全免疫
function bossCastDR(e) {
  if (!e || !e.isBoss || e.castTimer <= 0) return 0;
  const room = G.room || 5;
  if (room <= 10) return .5;
  if (room <= 20) return .75;
  return 1;
}
function startBossCast(e) {
  const cfg = BOSS_CASTS[e.bossType];
  if (!cfg || e.hidden || e.entering || e.transition > 0 || e.invuln) return;
  if (e.bossType === 'abyss' && e.abyssWindow > 0) return;
  const p = G.player;
  // 后期读条略收紧，但保底 1.15s 可读窗口
  const dur = Math.max(1.15, cfg.dur * (G.room >= 25 ? .85 : 1));
  e.castName = cfg.name; e.castDur = dur; e.castTimer = dur; e.castStage = 1; e.castIsCombo = false;
  e.castCd = cfg.cd * (e.phase >= 3 ? .88 : 1) * (e.enraged ? .72 : 1);
  e.castTarget = { x:p.x, y:p.y };
  e.castRecovery = 0;
  showToast(`${e.name} · ${cfg.name}｜${cfg.hint}`);
  spawnRing(e.x, e.y, e.r + 30, '#ffe9a8', dur, 3);
  sfx('boss');
}
function resolveBossCast(e) {
  const p = G.player, cfg = BOSS_CASTS[e.bossType], tgt = e.castTarget || { x:p.x, y:p.y };
  e.castTimer = 0; e.castDur = 0; e.castName = ''; e.castTarget = null; e.castStage = 0; e.castIsCombo = false;
  e.castRecovery = BOSS_CAST_RECOVERY; // 技能结束后 1.5s 破绽期，受伤 +25%
  if (!cfg) return;
  screenFlash(.28, e.color); G.shake = Math.max(G.shake, 9);
  spawnRing(e.x, e.y, 52, e.color, .45, 3);
  const oldX = e.x, oldY = e.y;
  switch (e.bossType) {
    case 'nameless': {
      // 与场上最远的残影/分身换位；无则闪现到玩家侧后方，原位留下减速场
      let shade = null, best = -1;
      for (const o of G.enemies) {
        if (o === e || o.isBoss || o.dead) continue;
        const d = dist(e.x, e.y, o.x, o.y);
        if (d > best) { best = d; shade = o; }
      }
      let nx, ny;
      if (shade && best > 40) { nx = shade.x; ny = shade.y; }
      else { const ang = rnd() * Math.PI * 2; nx = clamp(tgt.x + Math.cos(ang) * 100, OX + 34, OX + ROOM_W * S - 34); ny = clamp(tgt.y + Math.sin(ang) * 90, OY + 34, OY + ROOM_H * S - 34); }
      if (!circleHitsWall(nx, ny, e.r)) { e.x = nx; e.y = ny; }
      G.hazards.push({ type:'rune', x:oldX, y:oldY, r:40, life:2.8, maxLife:2.8, tick:.7, dmg:hazardDmg(), slow:.4 });
      break;
    }
    case 'abyss': {
      const n = abyssMinionCount();
      if (n > 0) {
        const heal = Math.min(8, n * 3);
        e.hp = Math.min(e.maxHp, e.hp + heal);
        for (const o of G.enemies) if (o.type === 'minion' && !o.isAlly) o.damage += 1;
        showToast(`深渊吞噬 · 回复 ${heal} HP`);
      } else {
        // 小怪已清：不回血，但仍放一圈压迫冲击
        spawnRing(e.x, e.y, 70, '#ff44ff', .4, 3);
        if (dist(e.x, e.y, p.x, p.y) < 70 + p.r) hitPlayer(1, e);
      }
      break;
    }
    case 'chaos':
      e.shieldHp = Math.max(e.shieldHp, 2 + e.phase * 2);
      G.hazards.push({ type:'fire', x:tgt.x, y:tgt.y, r:46, life:1.6, maxLife:1.6, tick:.55, dmg:hazardDmg() });
      spawnRing(tgt.x, tgt.y, 46, '#ff8844', .5, 3);
      break;
    case 'night': {
      G.nightDomain = true;
      const ang = Math.atan2(tgt.y - e.y, tgt.x - e.x);
      const nx = clamp(tgt.x + Math.cos(ang) * 95, OX + 34, OX + ROOM_W * S - 34);
      const ny = clamp(tgt.y + Math.sin(ang) * 95, OY + 34, OY + ROOM_H * S - 34);
      if (!circleHitsWall(nx, ny, e.r)) { e.x = nx; e.y = ny; }
      break;
    }
    case 'void': {
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
      const tx = p.x + dx / d * 85, ty = p.y + dy / d * 85;
      if (!circleHitsWall(tx, ty, p.r)) { p.x = tx; p.y = ty; }
      const bx = clamp(tgt.x, OX + 60, OX + ROOM_W * S - 60), by = clamp(tgt.y, OY + 55, OY + ROOM_H * S - 55);
      G.hazards.push({ type:'blackhole', x:bx, y:by, r:56, life:3.8, maxLife:3.8, dmg:hazardDmg() });
      break;
    }
    case 'ember': {
      const dx = tgt.x - e.x, dy = tgt.y - e.y;
      for (let i = 1; i <= 3; i++) {
        const hx = clamp(e.x + dx * (i / 3), OX + 45, OX + ROOM_W * S - 45);
        const hy = clamp(e.y + dy * (i / 3), OY + 40, OY + ROOM_H * S - 40);
        G.hazards.push({ type:'lava', x:hx, y:hy, r:30, life:3.2, maxLife:3.2, tick:.65, dmg:hazardDmg() });
      }
      break;
    }
    case 'frostking':
      G.hazards.push({ type:'rune', x:tgt.x, y:tgt.y, r:46, life:2, maxLife:2, tick:1, dmg:hazardDmg(), freeze:true });
      spawnRing(tgt.x, tgt.y, 46, '#9fe8ff', .5, 3);
      break;
    case 'clock':
      e.shieldHp = Math.max(e.shieldHp, 2);
      G.slowmoTimer = Math.max(G.slowmoTimer, 1.5); G.slowFactor = 1.5;
      showToast('时间回溯 · 弹幕加速');
      break;
    case 'hydra':
      e.hp = Math.min(e.maxHp, e.hp + 2);
      for (let i = 0; i < 2; i++) spawnRoomSummon('swarmlet', e.x + rand(-34, 34), e.y + rand(-34, 34));
      break;
  }
  // v0.7 连招：主技能释放后短暂喘息，立即进入第二段短读条，形成压迫节奏
  if (cfg.combo) {
    e.comboInfo = cfg.combo;
    e.comboTimer = 0.42;
    e.castRecovery = 0; // 连招期间不进入破绽，第二段放完才给
  } else {
    scheduleChaseDash(e); // 无连招的 Boss 释放主技能后直接扑击
  }
}
// v0.7 第二段连招：0.6–0.8s 短读条（同样霸体+减伤），释放后进入破绽
function startComboCast(e) {
  const cb = e.comboInfo, p = G.player;
  if (!cb) return;
  const dur = Math.max(0.6, cb.dur * (G.room >= 25 ? .85 : 1) * (e.enraged ? .9 : 1));
  e.castName = cb.name; e.castDur = dur; e.castTimer = dur;
  e.castTarget = { x:p.x, y:p.y };
  e.castStage = 2; // v0.9：UI 用「连招 · 第二段」标签与扇形预警
  e.castIsCombo = true; // v0.9 修复：派发以本标记为准（startComboCast 会清空 comboInfo，旧判断导致第二段永远走不到 resolveComboCast）
  e.comboInfo = null;
  sfx('boss');
}
function resolveComboCast(e) {
  const p = G.player, tgt = e.castTarget || { x:p.x, y:p.y };
  const info = BOSS_CASTS[e.bossType] && BOSS_CASTS[e.bossType].combo;
  e.castTimer = 0; e.castDur = 0; e.castName = ''; e.castTarget = null; e.castStage = 0; e.castIsCombo = false;
  e.castRecovery = BOSS_CAST_RECOVERY;
  scheduleChaseDash(e); // 连招放完后 Boss 扑击收尾
  const spec = comboPatternOf(info);
  if (!spec) return;
  screenFlash(.22, e.color); G.shake = Math.max(G.shake, 7);
  spawnRing(e.x, e.y, 44, e.color, .35, 3);
  if (spec.type === 'haste') {
    e.hasteTimer = 2.4;
    showToast(spec.toast || '时滞加速 · 弹幕变快');
    return;
  }
  // v0.9：方向锁定到「读条开始时的落点」castTarget，与扇形/落点预警保持一致（旧版用释放瞬间玩家位置，会让预警指向与实际弹幕错位）
  const base = Math.atan2(tgt.y - e.y, tgt.x - e.x), dmg = e.damage || 1;
  const spd = (spec.spd || 0) * (e.enraged ? 1.12 : 1);
  fireComboPattern(e, spec, base, spd, dmg);
}
// v0.7 追击冲刺：阶段 2 起或狂暴时，技能读条结束后 Boss 向玩家锁定点扑击
function scheduleChaseDash(e) {
  if (e.phase < 2 && !e.enraged) return;
  if (e.chaseDash) return;
  const p = G.player;
  const d = dist(e.x, e.y, p.x, p.y);
  if (d < 90) return; // 贴身时不扑
  e.chaseDash = { tx:clamp(p.x, OX + 40, OX + ROOM_W * S - 40), ty:clamp(p.y, OY + 36, OY + ROOM_H * S - 36), tel:.5, dashing:0 };
}
function updateBossChase(e, dt) {
  const cd = e.chaseDash;
  if (!cd) return false;
  if (cd.tel > 0) {
    cd.tel -= dt;
    if (cd.tel <= 0) { cd.dashing = .55; sfx('boom'); }
    return true;
  }
  if (cd.dashing > 0) {
    cd.dashing -= dt;
    const dx = cd.tx - e.x, dy = cd.ty - e.y, d = Math.hypot(dx, dy) || 1;
    const step = 430 * dt;
    const nx = e.x + dx / d * Math.min(step, d), ny = e.y + dy / d * Math.min(step, d);
    if (!circleHitsWall(nx, ny, e.r)) {
      e.x = nx; e.y = ny;
      if (Math.random() < dt * 30) spawnParticles(e.x, e.y, 1, e.color, 'ember');
    }
    const p = G.player;
    if (dist(e.x, e.y, p.x, p.y) < e.r + p.r + 2) { hitPlayer(2, e); cd.dashing = 0; }
    if (cd.dashing <= 0 || d < 12) e.chaseDash = null;
    return true;
  }
  e.chaseDash = null;
  return false;
}
function updateBossCast(e, dt) {
  if (!BOSS_CASTS[e.bossType]) return false;
  // v0.7 追击冲刺优先级最高（阶段 2+/狂暴，技能释放后的扑击）
  if (e.chaseDash && updateBossChase(e, dt)) return e.castTimer > 0;
  // v0.7 连招间隔：主技能放完后的短暂喘息，随即进入第二段短读条
  if (e.comboTimer > 0) {
    e.comboTimer -= dt;
    if (e.comboTimer <= 0) startComboCast(e);
    return true;
  }
  if (e.castRecovery > 0) e.castRecovery = Math.max(0, e.castRecovery - dt);
  if (e.castTimer > 0) {
    e.castTimer -= dt;
    // 霸体读条：不可打断，缓慢逼近保持压迫；技能落点已锁定，靠走位与冲刺无敌帧应对
    bossApproach(e, dt, getEnemySpeedMult(), 70, 26);
    if (e.castTimer <= 0) { if (e.castIsCombo) resolveComboCast(e); else resolveBossCast(e); }
    return e.castTimer > 0;
  }
  e.castCd = (e.castCd || 0) - dt;
  if (e.castCd <= 0) startBossCast(e);
  return e.castTimer > 0;
}
function bossTransition(e, ph) {
  e.phase=ph; if (e.__rec) e.__rec.phases = Math.max(e.__rec.phases, ph); e.transition=.7; e.invuln=true; e.timer=1.0;
  screenFlash(.4,e.color); G.shake=12; spawnRing(e.x,e.y,90,e.color,.6,4);
  spawnParticles(e.x,e.y,30,e.color,'shard'); sfx('boss');
  const cfg=BOSS_MAP[e.bossType];
  showToast(`${e.name} · 第 ${ph} 阶段 ${cfg ? cfg.phases[ph-1] : ''}`);
  if (e.bossType==='abyss') {
    for(let i=0;i<3;i++) spawnAbyssMinion(G.room);
    e.abyssWindow=0; e.abyssPrevMinions=abyssMinionCount();
  }
  if (e.bossType==='chaos') e.shieldHp=4+e.phase*2;
  if (e.bossType==='night' && ph>=2) { for(let i=0;i<2;i++) spawnEnemy('core',G.room); }
  if (e.bossType==='nameless' && ph>=2) { e.darkPlayerId=spawnDarkPlayer(G.room).id; }
  if (e.bossType==='frostking' && ph>=2) { for(let i=0;i<2;i++) spawnRoomSummon('frostling'); }
  if (e.bossType==='hydra' && ph>=2) { for(let i=0;i<2;i++) spawnRoomSummon('swarmlet'); }
  if (e.bossType==='ember' && ph>=2) G.hazards.push({type:'lava',x:rand(OX+60,OX+ROOM_W*S-60),y:rand(OY+50,OY+ROOM_H*S-50),r:40,life:5,maxLife:5,tick:.7,dmg:hazardDmg()});
}
function updateBoss(e, dt) {
  if (e.entering) { e.x += (e.entryTargetX-e.x)*3*dt; if (Math.abs(e.entryTargetX-e.x)<8) e.entering=false; return; }
  if (e.transition>0) { e.transition-=dt; if (e.transition<=0 && e.bossType!=='abyss') e.invuln=false; return; }
  const ratio=e.hp/e.maxHp;
  let want=ratio<.33?3:ratio<.66?2:1;
  if (want>e.phase) { bossTransition(e,want); return; }
  if (e.bossType==='abyss') {
    const minions=G.enemies.filter(x=>x.type==='minion'&&!x.isAlly&&!x.dead).length;
    if (e.abyssWindow>0) {
      // 清空小怪后的输出窗口：Boss 可受伤、不召唤
      e.abyssWindow-=dt; e.invuln=false;
      if (e.abyssWindow<=0) { e.abyssWindow=0; e.invuln=minions>0; }
    } else if (minions===0 && (e.abyssPrevMinions||0)>0) {
      e.abyssWindow=3.5; e.invuln=false;
      e.summonTimer=Math.max(e.summonTimer||0, 1.5); // 窗口结束后再留一点缓冲
    } else {
      e.invuln=minions>0;
      if (!e.summonedAtHalf && ratio<=.5) { e.summonedAtHalf=true; for(let i=0;i<3;i++) spawnAbyssMinion(G.room); }
    }
    e.abyssPrevMinions=minions;
  }
  if (e.bossType==='void' && e.vacating>0) {
    e.vacating-=dt; e.invuln=true;
    if (e.vacating<=0) e.invuln=false;
    return;
  }
  if (e.bossType==='nameless' && e.hidden) {
    if (!G.enemies.find(x=>x.id===e.darkPlayerId)) { e.hidden=false; e.invuln=false; e.enterTimer=.4; }
    return;
  }
  if (updateBossCast(e, dt)) return; // 读条/硬直期间暂停普通弹幕，保证机制可读
  // v0.7 低血狂暴：阶段 2 起血量 <30% 进入狂暴（借鉴 Shattered PD「超载」：移速提升 + 技能加速 + 威压演出）
  if (!e.enraged && e.phase >= 2 && e.hp > 0 && e.hp < e.maxHp * .3 && e.transition <= 0) {
    e.enraged = true;
    e.castCd = Math.min(e.castCd || 0, 3.2);
    screenFlash(.35, '#ff2244'); G.shake = Math.max(G.shake, 14);
    spawnRing(e.x, e.y, 96, '#ff2244', .7, 4);
    spawnParticles(e.x, e.y, 26, '#ff2244', 'shard');
    sfx('boss');
    showToast(`⚠ ${e.name} 狂暴！弹幕加速，压迫升级`);
  }
  if (e.hasteTimer > 0) e.hasteTimer -= dt;
  const spd=getEnemySpeedMult()*(e.enraged?1.35:1)*(G.nightDomain?.72:1), atk=getEnemyAttackRateMult()*(e.enraged?.8:1)*(e.hasteTimer>0?.8:1);
  const fn=BOSS_AI[e.bossType]; if (fn) fn(e,dt,spd,atk);
}
function bossApproach(e,dt,spd,keep,speed) {
  const p=G.player, dx=p.x-e.x, dy=p.y-e.y, d=Math.hypot(dx,dy)||1;
  if (d>keep) { e.x+=dx/d*speed*spd*dt; e.y+=dy/d*speed*spd*dt;
    if (circleHitsWall(e.x,e.y,e.r)) { e.x-=dx/d*speed*spd*dt; e.y-=dy/d*speed*spd*dt; } }
  return {dx,dy,d};
}
const BOSS_AI = {
  abyss(e,dt,spd,atk) {
    const {dx,dy,d}=bossApproach(e,dt,spd,90,28+e.phase*12);
    e.timer-=dt;
    if (e.timer<=0) {
      e.timer=(1.6-.35*e.phase)*atk;
      if (e.phase===1) fireRingB(e,8,115,'#ff44ff',e.damage);
      else if (e.phase===2) { fireAimedB(e,2,165,.25,'#ff88ff'); fireRingB(e,6,105,'#ff44ff',e.damage);
        e.chargeTimer=.45; e.chargeDir={x:dx/d,y:dy/d}; }
      else { fireRingB(e,12,140,'#ff44ff',e.damage); fireAimedB(e,3,180,.22,'#ffffff');
        if (rnd()<.45) { e.chargeTimer=.35; e.chargeDir={x:dx/d,y:dy/d}; } }
    }
    if (e.chargeTimer>0) { e.chargeTimer-=dt; if (e.chargeTimer<=0) e.chargeTime=.3; }
    if (e.chargeTime>0) { e.chargeTime-=dt; e.x+=e.chargeDir.x*400*dt; e.y+=e.chargeDir.y*400*dt;
      if (circleHitsWall(e.x,e.y,e.r)) { e.x-=e.chargeDir.x*400*dt; e.y-=e.chargeDir.y*400*dt; e.chargeTime=0; } }
    if (e.abyssWindow<=0) {
      e.summonTimer-=dt;
      if (e.summonTimer<=0) {
        e.summonTimer=(e.phase===1?5:e.phase===2?4.2:3.6)*atk;
        spawnAbyssMinion(G.room);
      }
    }
  },
  void(e,dt,spd,atk) {
    const {dx,dy,d}=bossApproach(e,dt,spd,120,24+e.phase*12);
    G.gravitySource={x:e.x,y:e.y,force:60+e.phase*32};
    e.vacateTimer-=dt;
    if (e.vacateTimer<=0) {
      e.vacateTimer=9; e.vacating=7; e.invuln=true;
      for(let i=0;i<3;i++) G.hazards.push({type:'blackhole',x:rand(OX+60,OX+ROOM_W*S-60),y:rand(OY+60,OY+ROOM_H*S-60),r:60,life:7,maxLife:7,dmg:hazardDmg()});
      fireRingB(e,10,100,'#aa66ff',e.damage); screenFlash(.3,'#aa66ff'); return;
    }
    e.timer-=dt;
    if (e.timer<=0) {
      e.timer=(1.8-.4*e.phase)*atk;
      const n=e.phase, a=Math.atan2(dy,dx);
      for(let i=0;i<n;i++) G.bullets.push({x:e.x,y:e.y,vx:Math.cos(a+(i-(n-1)/2)*.4)*95,vy:Math.sin(a+(i-(n-1)/2)*.4)*95,r:4,
        fromPlayer:false,life:5.5,color:'#cc88ff',dmg:e.damage,homing:true,turnRate:1.6});
      if (e.phase===3 && rnd()<.35) fireRingB(e,6,95,'#aa66ff',e.damage);
    }
  },
  chaos(e,dt,spd,atk) {
    // 保持距离从 110 收到 64，让冲刺构筑能真正够到 Boss（旋转弹幕仍保留）
    bossApproach(e,dt,spd,64,22+e.phase*8);
    e.spinAngle+=dt*(1.6+e.phase*.45); e.spinTimer-=dt;
    if (e.spinTimer<=0) {
      // 降低弹幕密度/弹速：0.495/0.43/0.365 秒一轮，弹速 100；阶段 3 手臂 3 而非 4
      e.spinTimer=(.56-.065*e.phase)*atk;
      const arms=e.phase>=3?3:1+e.phase;
      for(let i=0;i<arms;i++) enemyBullet(e,e.spinAngle+(i/arms)*Math.PI*2,100,'#ff8844',e.damage);
    }
    e.timer-=dt;
    if (e.timer<=0) { e.timer=(3.2-.6*e.phase)*atk; fireRingB(e,4+e.phase*2,92,'#ffaa44',e.damage);
      if (e.phase>=2 && e.shieldHp<=0) e.shieldHp=2; }
    if (e.shieldHp<=0 && e.phase===3) { e.timer-=.12*dt; }
  },
  night(e,dt,spd,atk) {
    e.teleportTimer-=dt; e.tpBurstTimer-=dt;
    if (e.teleportTimer<=0) {
      e.teleportTimer=(3-.7*e.phase)*atk;
      const p=G.player, a=rnd()*6.28, nx=p.x+Math.cos(a)*105, ny=p.y+Math.sin(a)*105;
      if (!circleHitsWall(nx,ny,e.r)) { spawnParticles(e.x,e.y,12,e.color,'shard'); e.x=nx; e.y=ny; spawnParticles(e.x,e.y,12,e.color,'shard'); e.tpBurstTimer=.45; }
    }
    if (e.tpBurstTimer>0 && e.tpBurstTimer-dt<=0) { fireRingB(e,7+e.phase*3,120,'#4488ff',e.damage); fireAimedB(e,1,190,0,'#ffffff'); }
    e.timer-=dt;
    if (e.timer<=0) { e.timer=(2.4-.5*e.phase)*atk; fireAimedB(e,2+e.phase,135,.18,'#88bbff'); }
  },
  nameless(e,dt,spd,atk) {
    const {dx,dy,d}=bossApproach(e,dt,spd,100,28+e.phase*12);
    e.summonTimer-=dt;
    if (e.summonTimer<=0) { e.summonTimer=(3.2-.7*e.phase)*atk;
      for(let i=0;i<e.phase;i++) spawnAllyShade(e.x+Math.cos(i*2)*34,e.y+Math.sin(i*2)*34,false); }
    e.timer-=dt;
    if (e.timer<=0) { e.timer=(2-.4*e.phase)*atk; fireAimedB(e,2,145,.22,'#ffffff');
      if (e.phase>=2) fireRingB(e,8,110,'#dddddd',e.damage); }
    if (e.phase===3 && rnd()<dt*.5) { e.x=clamp(G.player.x+rand(-120,120),OX+30,OX+ROOM_W*S-30);
      e.y=clamp(G.player.y+rand(-80,80),OY+30,OY+ROOM_H*S-30); spawnParticles(e.x,e.y,10,'#ffffff'); }
  },
  ember(e,dt,spd,atk) {
    const {dx,dy,d}=bossApproach(e,dt,spd,105,24+e.phase*10);
    e.timer-=dt;
    if (e.timer<=0) {
      e.timer=(1.7-.3*e.phase)*atk;
      fireRingB(e,6+e.phase*2,120,'#ff7733',e.damage);
      if (rnd()<.5) G.hazards.push({type:'fire',x:rand(OX+50,OX+ROOM_W*S-50),y:rand(OY+45,OY+ROOM_H*S-45),r:34,life:3.5,maxLife:3.5,tick:.7,dmg:hazardDmg()});
      if (e.phase>=2) { e.chargeTimer=.4; e.chargeDir={x:dx/d,y:dy/d}; }
    }
    if (e.chargeTimer>0) { e.chargeTimer-=dt; if (e.chargeTimer<=0) e.chargeTime=.35; }
    if (e.chargeTime>0) { e.chargeTime-=dt; e.x+=e.chargeDir.x*380*dt; e.y+=e.chargeDir.y*380*dt;
      if (circleHitsWall(e.x,e.y,e.r)) { e.x-=e.chargeDir.x*380*dt; e.y-=e.chargeDir.y*380*dt; e.chargeTime=0; }
      if (rnd()<dt*8) G.hazards.push({type:'lava',x:e.x,y:e.y,r:28,life:2.4,maxLife:2.4,tick:.6,dmg:hazardDmg()}); }
    if (e.phase===3) { e.meteorTimer=(e.meteorTimer||2)-dt; if (e.meteorTimer<=0) { e.meteorTimer=2.2*atk;
      const p=G.player; G.hazards.push({type:'fire',x:p.x,y:p.y,r:46,life:1.4,maxLife:1.4,tick:.4,dmg:2});
      spawnRing(p.x,p.y,46,'#ff7733',.6,3); } }
  },
  frostking(e,dt,spd,atk) {
    bossApproach(e,dt,spd,120,20+e.phase*8);
    e.timer-=dt;
    if (e.timer<=0) {
      e.timer=(1.9-.35*e.phase)*atk;
      fireAimedB(e,3+e.phase*2,125,.16,'#9fe8ff');
      if (e.phase>=2) fireRingB(e,8,90,'#9fe8ff',e.damage);
    }
    e.spinTimer-=dt;
    if (e.spinTimer<=0) { e.spinTimer=(4-.6*e.phase)*atk;
      // 全场冰封预警后冻结玩家附近
      const p=G.player; G.hazards.push({type:'rune',x:p.x,y:p.y,r:42,life:2,maxLife:2,tick:1,dmg:hazardDmg(),freeze:true});
      spawnRing(p.x,p.y,42,'#9fe8ff',.5,3); }
    if (e.phase===3) { e.cloneTimer=(e.cloneTimer||4)-dt; if (e.cloneTimer<=0) { e.cloneTimer=4*atk;
      for(let i=0;i<2;i++) spawnRoomSummon('frostling',e.x+rand(-40,40),e.y+rand(-40,40)); } }
  },
  clock(e,dt,spd,atk) {
    bossApproach(e,dt,spd,130,18+e.phase*8);
    e.spinAngle+=dt*2; e.spinTimer-=dt;
    if (e.spinTimer<=0) { e.spinTimer=(.5-.08*e.phase)*atk;
      const arms=4+e.phase*2;
      for(let i=0;i<arms;i++) enemyBullet(e,e.spinAngle+(i/arms)*Math.PI*2,100,'#ffd477',e.damage); }
    e.timer-=dt;
    if (e.timer<=0) { e.timer=(3.5-.6*e.phase)*atk;
      fireRingB(e,8+e.phase*2,105,'#ffd477',e.damage);
      if (e.phase>=2) { G.slowmoTimer=Math.max(G.slowmoTimer,1.2); G.slowFactor=1.5; showToast('时间加速 · 敌方弹幕变快'); } }
    if (e.phase===3) { e.rewindTimer=(e.rewindTimer||5)-dt; if (e.rewindTimer<=0) { e.rewindTimer=5*atk;
      for (const b of G.bullets) if (!b.fromPlayer) { b.vx*=-1; b.vy*=-1; b.life=3; }
      spawnRing(e.x,e.y,120,'#ffd477',.6,3); } }
  },
  hydra(e,dt,spd,atk) {
    const {dx,dy,d}=bossApproach(e,dt,spd,100,22+e.phase*10);
    e.timer-=dt;
    if (e.timer<=0) { e.timer=(1.6-.25*e.phase)*atk;
      fireAimedB(e,2+e.phase,130,.3,'#8fff9f');
      if (rnd()<.6) G.hazards.push({type:'rune',x:e.x,y:e.y,r:38,life:2.6,maxLife:2.6,tick:.7,dmg:hazardDmg(),poison:true}); }
    e.headTimer-=dt;
    if (e.headTimer<=0) { e.headTimer=(4.5-.6*e.phase)*atk;
      for(let k=0;k<e.phase;k++) { const a=rnd()*6.28;
        spawnEnemy(k===0?'splitter':'swarmlet',G.room,e.x+Math.cos(a)*40,e.y+Math.sin(a)*40); }
      spawnRing(e.x,e.y,60,'#8fff9f',.5,3); }
    if (e.phase===3) { e.spinTimer-=dt; if (e.spinTimer<=0) { e.spinTimer=2.6*atk; fireRingB(e,14,115,'#8fff9f',e.damage); } }
  },
};
