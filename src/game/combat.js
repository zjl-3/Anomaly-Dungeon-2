'use strict';
// ============================================================
//  战斗结算与主更新
//  职责：碰撞/破墙/移动、伤害结算与死亡处理、子弹/地雷/危险区更新与主循环 update
//  依赖（全局）：G / BAL / ANOMALIES / ROOM_W / ROOM_H / OX / OY / S / BREAKABLE / WALL / MAX_ANOMALY_LEVEL / SIM_MODE / AL / AV / SV / CV / CS / SPF / SPV / hasCurse / hasSynergy / checkSynergies / getExplosionRadius / explodeDamage / spellDamage / finalizeDamage / getDashCooldown / getDashDistance / getTrailColor / bossCastDR / hazardDmg / rnd / rand / randInt / pick / dist / clamp / spawnParticles / spawnRing / spawnFloater / spawnRoomSummon / spawnAllyShade / fireRingB / firePlayerRing / pushBullet / PL / addShield / addUltCharge / gainSpirit / gainPath / sfx / screenFlash / showToast / updatePlayer / updateClassEffects / updateEnemies / updateFx / handleRoomClear / rescueRoom / CLASSES / DASH_TIME
//  暴露（全局）：circleHitsWall / tryBreakWall / handleFragileDrop / giveRandomAnomalyUpgrade / phaseDashEffect / moveEntity / onWallHit / damageEnemy / killEnemy / hitPlayer / playerDie / explode / updateBullets / updateMines / updateHazards / checkWin / update
// ============================================================
// ============================================================
//  碰撞 / 伤害 / 死亡
// ============================================================
function circleHitsWall(x, y, r) {
  const x0=Math.floor((x-r-OX)/S), x1=Math.floor((x+r-OX)/S);
  const y0=Math.floor((y-r-OY)/S), y1=Math.floor((y+r-OY)/S);
  for (let gy=y0;gy<=y1;gy++) for (let gx=x0;gx<=x1;gx++) {
    if (gx<0||gy<0||gx>=ROOM_W||gy>=ROOM_H) return true;
    if (G.grid[gy][gx]!==0) return true;
  }
  return false;
}
function tryBreakWall(x, y, r) {
  const x0=Math.floor((x-r-OX)/S), x1=Math.floor((x+r-OX)/S);
  const y0=Math.floor((y-r-OY)/S), y1=Math.floor((y+r-OY)/S);
  let broke=false;
  for (let gy=y0;gy<=y1;gy++) for (let gx=x0;gx<=x1;gx++) {
    if (gx<0||gy<0||gx>=ROOM_W||gy>=ROOM_H) continue;
    if (G.grid[gy][gx]===BREAKABLE) {
      G.grid[gy][gx]=0;
      const cx=OX+gx*S+S/2, cy=OY+gy*S+S/2;
      spawnParticles(cx,cy,9,'#aa8855','shard');
      if (AL('fragile')>=3) explode(cx,cy,getExplosionRadius(40),explodeDamage(1),true);
      if (hasSynergy('phase_smash')) explode(cx,cy,30,explodeDamage(1),true);
      if (hasSynergy('shatter_fragile')) for (const o of G.enemies) if (!o.isAlly && dist(cx,cy,o.x,o.y)<90) o.shieldHp=0;
      handleFragileDrop(); broke=true;
    }
  }
  return broke;
}
function handleFragileDrop() {
  if (G.breakDrops>=4) return;
  G.breakDrops++;
  const p=G.player, r=rnd();
  if (r<.38) {
    const heal = hasCurse('anemia') && rnd()<.5 ? 0 : 1;
    if (heal && p.hp<p.maxHp && G.roomHeals<BAL.healPerRoom) { p.hp++; G.roomHeals++; spawnParticles(p.x,p.y,6,'#ff5555'); }
  } else if (r<.8) { addShield(1); spawnParticles(p.x,p.y,6,'#66ccff'); }
  else giveRandomAnomalyUpgrade();
}
function giveRandomAnomalyUpgrade() {
  const elig=G.anomalies.filter(id=>(G.anomalyLevels[id]||0)<MAX_ANOMALY_LEVEL);
  if (elig.length) {
    const id=pick(elig); G.anomalyLevels[id]++; screenFlash(.35,ANOMALIES[id].color);
    spawnParticles(G.player.x,G.player.y,14,ANOMALIES[id].color,'shard');
    checkSynergies(true); showToast(`${ANOMALIES[id].name} 升至 Lv${G.anomalyLevels[id]}`);
  } else if (G.player.hp<G.player.maxHp) G.player.hp++;
}
function phaseDashEffect(e) {
  if (hasSynergy('phase_smash')) tryBreakWall(e.x,e.y,e.r);
  e.phaseUsed = true;
  if (AL('phase') >= 2 && !e.phaseRefunded) { e.phaseRefunded = true; e.dashCd = Math.max(0, e.dashCd - getDashCooldown() * .18); }
  if (AL('phase') >= 3 && !e.phaseBoomed) { e.phaseBoomed = true; explode(e.x, e.y, 42, explodeDamage(1), true); }
}
function moveEntity(e, dx, dy, isDash) {
  const steps=isDash?4:1;
  for (let i=0;i<steps;i++) {
    if (isDash && e.dashTimer<=0) break;
    const sx=dx/steps, sy=dy/steps;
    e.x+=sx;
    if (circleHitsWall(e.x,e.y,e.r)) {
      if (isDash && AL('phase')) phaseDashEffect(e);
      else if (isDash && AL('fragile') && tryBreakWall(e.x,e.y,e.r)) {
        if (AL('fragile')<2 && !hasSynergy('fragile_bounce')) e.dashSpeed*=.85;
      } else {
        e.x-=sx;
        if (isDash) onWallHit(e,'x');
      }
    }
    e.y+=sy;
    if (circleHitsWall(e.x,e.y,e.r)) {
      if (isDash && AL('phase')) phaseDashEffect(e);
      else if (isDash && AL('fragile') && tryBreakWall(e.x,e.y,e.r)) { /* 撞碎 */ }
      else { e.y-=sy; if (isDash) onWallHit(e,'y'); }
    }
  }
}
function onWallHit(e, axis) {
  const p=G.player;
  if (AL('bounce') && p.bounceCount < p.maxBounces) {
    if (axis==='x') p.dashDir.x*=-1; else p.dashDir.y*=-1;
    p.bounceCount++; gainPath('wall',1);
    p.dashSpeed=getDashDistance()/DASH_TIME;
    if (hasSynergy('fragile_bounce') && AL('fragile')) p.bounceCount--;
    if (G.classId==='wufu'||G.classLevel>=2&&G.classId==='wufu') p.bounceCount--;
    spawnParticles(p.x,p.y,6,getTrailColor(),'spark');
  } else e.dashTimer=0;
  // 裂界 / 回响壁
  if (AV('wallBoom')>0 || hasSynergy('fracture_bounce')) {
    const rad = getExplosionRadius(38) * (AL('fracture') >= 2 ? 1.4 : 1);
    const bonus = (AL('fracture') >= 3 ? .6 : 0);
    explode(p.x,p.y,rad,explodeDamage(1+AV('wallBoom')+bonus),true);
    spawnRing(p.x,p.y,rad,'#ff9a5c',.3,2);
  }
  if (AV('wallRefund')>0) p.dashCd=Math.max(0,p.dashCd-AV('wallRefund'));
  if (hasSynergy('echoWall_bounce')) p.dashCd=Math.max(0,p.dashCd-.1);
  if (AL('echoWall') >= 3) explode(p.x,p.y,34,explodeDamage(1),true);
  if (hasSynergy('d_wufu_bounce')) explode(p.x,p.y,34,spellDamage(1),true);
}

// ---- 伤害结算 ----
function damageEnemy(e, dmg, fromReflect, src) {
  if (e.isAlly || e.invuln || e.hidden || e.buried) return;
  if (fromReflect && e.isBoss && e.bossType==='chaos') return;
  if (e.isBoss && e.bossType==='abyss' && !(e.abyssWindow>0) && G.enemies.some(x=>x.type==='minion'&&!x.isAlly&&!x.dead)) return;
  // 破甲（碎星 Lv1/2 +50%/+100%，破甲 Lv3 完全无视）
  const pierce = Math.min(1, AV('pierceShield') + AV('shieldBreak') + CS('pierceShield') + CV('shieldBreak'));
  let out = dmg;
  if (e.vulnTimer>0) out *= 1 + AV('vuln') + SV('vuln');
  if (e.ultVulnTimer>0) out *= 1.3; // 大招易伤（即使没有厄咒异象也生效）
  // Boss 读条霸体：前中期减伤 50% / 中后期 75% / 25 层起免疫；技能结束后 1.5s 破绽受伤 +25%
  const castDR = bossCastDR(e);
  if (castDR >= 1) { spawnFloater(e.x, e.y - e.r, '免疫', '#ffe9a8'); return; }
  if (castDR > 0) out *= 1 - castDR;
  if (e.castRecovery > 0) out *= 1.25;
  // 暴击
  const crit = clamp(AV('crit')+SV('crit')+CV('crit')+CS('crit'),0,.75);
  let isCrit = rnd()<crit;
  if (G.player && src === 'dash') {
    if (G.player.ultCritReady) { isCrit = true; G.player.ultCritReady = false; G.player.ultCritTimer = 0; }
    else if (G.classId === 'yingsha' && G.player.stealTimer > 0 && !G.player.stealCritUsed) {
      isCrit = true; G.player.stealCritUsed = true;
    }
  }
  if (isCrit) out *= (AL('focus') >= 3 ? 2 : 1.6);
  out = Math.max(1, Math.round(out));
  // 护盾
  if (e.shieldHp>0 && pierce<1) {
    const pf = 1 - pierce;
    const block = e.shieldHp * pf;
    const used = Math.min(block, out);
    e.shieldHp -= used/pf; out -= used;
    G.shake=Math.max(G.shake,2); spawnParticles(e.x,e.y,4,'#ffffff');
    if (e.shieldHp<=0 && AL('shatter')) { explode(e.x,e.y,42,explodeDamage(2),true); showToast('碎星 · 护盾击破'); }
    if (out<=0) { spawnFloater(e.x,e.y,'盾', '#ffffff'); return; }
  }
  // Boss 单次受伤上限（保证战斗节奏）
  if (e.isBoss) out=Math.min(out, Math.ceil(e.maxHp*BAL.bossHitRatio));
  // 反弹弹幕对 Boss 衰减
  if (fromReflect && e.isBoss) out=Math.max(1,Math.round(out*.35));
  e.hp-=out;
  if (!SIM_MODE) { e.hitAt = performance.now(); e.hitCrit = isCrit; }  // 仅渲染层受击白闪时间戳，不参与结算
  G.stats.dmgDealt+=out;
  G.dmgBy[src || 'other'] = (G.dmgBy[src || 'other'] || 0) + out;
  G.shake=Math.max(G.shake,isCrit?6.5:3.2);
  spawnParticles(e.x,e.y,isCrit?9:5,e.color,'spark');
  spawnFloater(e.x+rand(-4,4),e.y-e.r,String(out),isCrit?'#ffd477':'#ffffff',isCrit);
  // 镜妖反击
  if (e.ai==='mirror' && (e.reflectCd||0)<=0) { e.reflectCd=1.2; fireRingB(e,3,120,'#9fffdc',1); }
  if (e.hp<=0) killEnemy(e);
}
function killEnemy(e) {
  e.dead=true;
  const idx=G.enemies.indexOf(e); if (idx>=0) G.enemies.splice(idx,1);
  const p=G.player;
  G.kills++; G.combo++; G.comboTimer=3.2; G.stats.bestCombo=Math.max(G.stats.bestCombo,G.combo);
  spawnParticles(e.x,e.y,e.isBoss?40:14,e.color,'shard');
  spawnRing(e.x,e.y,e.isBoss?70:20,e.color,.35,e.isBoss?4:2);
  sfx(e.isBoss?'boss':'kill');
  gainSpirit(e.isBoss?30:AV('spiritBase')+SV('spiritKill'));
  if (e.isBoss) {
    if (e.__rec) { e.__rec.cleared = true; e.__rec.ttk = Math.max(0, G.time - e.__rec.start); }
    if (G.curBoss === e.__rec) G.curBoss = null;
    // v0.7 死亡演出：慢动作 hit-stop + 连环殉爆 + 白闪，给 Boss「陨落」的分量
    G.hitStop = Math.max(G.hitStop, 0.55);
    G.deathBlasts = [
      { x:e.x, y:e.y, delay:0.12 }, { x:e.x + rand(-26,26), y:e.y + rand(-26,26), delay:0.30 },
      { x:e.x + rand(-34,34), y:e.y + rand(-34,34), delay:0.52 }, { x:e.x + rand(-42,42), y:e.y + rand(-42,42), delay:0.74 },
    ];
    G.deathBlastColor = e.color;
    screenFlash(.9,'#ffffff'); G.shake=18; G.hazards=[]; G.nightDomain=false; G.gravitySource=null;
    showToast(`${e.name} 已陨落`);
  }
  if (e.isAlly) return;
  addUltCharge(e.isBoss ? 10 : 0.9);
  gainPath('kill',1);
  // 死亡效果
  if (e.type==='splitter'||e.type==='matriarch'||(e.params&&e.params.spawn)) {
    const n=(e.params&&e.params.spawn)||(e.type==='matriarch'?3:2);
    for(let i=0;i<n;i++) spawnRoomSummon('swarmlet',e.x+rand(-16,16),e.y+rand(-16,16));
  }
  if (e.type==='crystal') fireRingB(e,10,140,'#a8f0ff',1);
  if (e.frostDeath) for(const o of G.enemies) if(!o.isAlly&&dist(e.x,e.y,o.x,o.y)<70) o.freezeTimer=1;
  if (hasCurse('boom')&&!e.isBoss) G.hazards.push({type:'deathBoom',x:e.x,y:e.y,r:34,life:1,maxLife:1,tick:.5,dmg:hazardDmg()});
  if (hasCurse('static')&&!e.isBoss) fireRingB(e,2,120,'#c9a8ff',1);
  // 链冲（每房间限次，避免无限循环）
  if (AL('chain')>0 && e.hitByDash && G.cdRefundCount<6) {
    G.cdRefundCount++; p.dashCd=0; p.dashCharges=p.maxDashCharges;
    if (AL('chain')>=2 && p.hp<p.maxHp && G.roomHeals<BAL.healPerRoom) { p.hp++; G.roomHeals++; }
    if (AL('chain')>=3) explode(e.x,e.y,38,explodeDamage(1),true);
    if (hasSynergy('chain_double')) p.dashCharges=Math.min(p.maxDashCharges+1,p.dashCharges+1);
  }
  // 冷却返还
  const refund=AV('cdRefund')+SV('cdRefund');
  if (refund>0 && e.hitByDash) p.dashCd=Math.max(0,p.dashCd-refund);
  // 吸血 / 收割
  const healP=AV('healKill')+SV('healKill')+AV('dropChance')+SV('dropChance')+SPV('dropChance');
  if (healP>0 && G.roomHeals<BAL.healPerRoom) {
    let prob=healP*(hasCurse('anemia')?.5:1);
    if (rnd()<Math.min(.85,prob)) { if (p.hp<p.maxHp) { p.hp++; G.roomHeals++; spawnParticles(p.x,p.y,7,'#ff5588'); } }
  }
  // 肉盾
  if (SPF('tank') && G.roomKills<3 && p.maxHp<16) { G.roomKills++; p.maxHp++; p.hp=Math.min(p.maxHp,p.hp+1); }
  // 寄生 / 虫群 / 残影大军
  const allyCap = 10 + (hasSynergy('swarm_parasite') ? 2 : 0);
  const allyN=Math.round(AV('allyCnt')+SV('allyCnt')+CV('allyCnt')+(hasSynergy('d_gui_glass') && p.hp<=1 ? 1 : 0));
  if (allyN>0 && !e.isBoss && G.enemies.filter(x=>x.isAlly).length<allyCap) {
    for(let i=0;i<Math.min(3,allyN);i++) spawnAllyShade(e.x+rand(-14,14),e.y+rand(-14,14),AL('parasite')>=3);
  }
  if (AL('swarm')>0 && rnd()<AV('swarm') && G.enemies.filter(x=>x.isAlly).length<allyCap)
    spawnAllyShade(e.x+rand(-12,12),e.y+rand(-12,12),true);
  // v0.8 平衡：鬼修击杀召影概率 0.5→0.8（仅鬼修，实测 100 局通关率 2%→9%）
  if (G.classId==='guixiu' && G.classLevel>=3 && rnd()<.8 && G.enemies.filter(x=>x.isAlly).length<allyCap)
    spawnAllyShade(e.x+rand(-16,16),e.y+rand(-16,16));
  // 影刹潜行刷新
  if (G.classId==='yingsha'&&G.classLevel>=3) { p.stealTimer=1.5; p.stealCritUsed=false; }
}
function hitPlayer(dmg, source, dirX, dirY) {
  const p=G.player;
  if (p.invuln>0 || p.dashTimer>0 || G.state!=='play') return;
  dmg=Math.max(1,Math.round((dmg||1)*Math.max(.35, 1-AV('armor')-SV('armor')-CV('armor')-(CLASSES[G.classId].passive.armor||0))));
  if (p.shieldCharges>0) {
    p.shieldCharges--; p.invuln=.45; spawnParticles(p.x,p.y,8,'#66ccff','shard');
    spawnRing(p.x,p.y,24,'#66ccff',.3,2);
    if (AL('mirror')>=3 || hasSynergy('mirror_magnet')) {
      firePlayerRing(p.x,p.y,6,220,'#9fffdc',1.5); explode(p.x,p.y,42,explodeDamage(1),true);
    }
  } else {
    p.hp-=dmg; gainPath('takeHit',1); p.invuln=BAL.enemyContactInvuln; G.shake=8; G.stats.dmgTaken+=dmg; addUltCharge(5);
    // v0.7 hit-stop：受击瞬间 0.09s 时间冻结（借鉴 SpaceHuggers 打击反馈），只对实际掉血生效
    G.hitStop = Math.max(G.hitStop, 0.09);
    G.shake = Math.max(G.shake, 10);
    // 记录来袭方向（仅渲染层方向性震屏读取，不参与玩法/随机）
    let sdx = 0, sdy = 0;
    if (source && isFinite(source.x) && isFinite(source.y)) { sdx = p.x - source.x; sdy = p.y - source.y; }
    else if (dirX !== undefined && dirY !== undefined) { sdx = dirX; sdy = dirY; }
    const sdl = Math.hypot(sdx, sdy);
    if (sdl > 0.001) { G.shakeDirX = sdx / sdl; G.shakeDirY = sdy / sdl; G.shakeDirTime = 0.18; }
    else { G.shakeDirX = 0; G.shakeDirY = 0; G.shakeDirTime = 0; }
    spawnParticles(p.x,p.y,12,'#ff6666','spark'); screenFlash(.2,'#ff4444'); sfx('hurt');
    if (AL('berserk')) p.rageTimer=4;
    if (SPF('bloodrite') && G.roomHeals<BAL.healPerRoom && !G.bloodriteUsed) {
      G.bloodriteUsed=true; p.hp=Math.min(p.maxHp,p.hp+1); G.roomHeals++; showToast('血仪 · 回生');
    }
    if (p.hp<=0) playerDie();
  }
  if (source && !source.isAlly && p.reflectCd<=0 && (SPF('tank') || G.classId==='wufu')) {
    p.reflectCd=.5;
    const wufu = G.classId==='wufu';
    const r=spellDamage(1+SPV('counter')+CV('counter')+CS('counter')+(wufu?.5:0));
    damageEnemy(source, source.isBoss?Math.max(1,Math.floor(r*(wufu?.8:.6))):r, false, 'other');
  }
}
function playerDie() {
  G.state='dead';
  if (G.rec) { G.lastReplay = G.rec; G.rec = null; }
  if (G.curBoss && !G.curBoss.cleared) { G.curBoss.failed = true; const b=G.enemies.find(e=>e.isBoss); if (b) G.curBoss.deathHpPct = Math.max(0, b.hp / b.maxHp); }
  spawnParticles(G.player.x,G.player.y,40,'#8ee8ff','shard'); G.shake=16; screenFlash(.5,'#ff4444');
}
function explode(x, y, radius, dmg, allowFriends) {
  spawnParticles(x,y,16,'#ffaa44','shard'); spawnRing(x,y,radius,'#ffaa44',.4,3);
  G.shake=Math.max(G.shake,5); sfx('boom');
  for (const e of G.enemies.slice()) {
    if (e.isAlly) continue;
    if (dist(x,y,e.x,e.y)<radius+e.r) damageEnemy(e,dmg,false,'explode');
  }
}

// ---- 子弹 / 地雷 / 危险区 / 图腾 ----
function updateBullets(dt) {
  const p=G.player;
  if (G.bulletFreeze>0) G.bulletFreeze-=dt;
  const frozen = G.bulletFreeze>0;
  for (let i=G.bullets.length-1;i>=0;i--) {
    const b=G.bullets[i];
    if (b.homing) {
      let tx,ty;
      if (b.fromPlayer) {
        let t=null,bd=1e9;
        for (const e of G.enemies) { if (e.isAlly||e.hidden) continue; const d=dist(b.x,b.y,e.x,e.y); if (d<bd) {bd=d;t=e;} }
        if (t) { tx=t.x; ty=t.y; }
      } else { tx=p.x; ty=p.y; }
      if (tx!=null) {
        const ta=Math.atan2(ty-b.y,tx-b.x), ca=Math.atan2(b.vy,b.vx);
        let df=ta-ca; while(df>Math.PI)df-=Math.PI*2; while(df<-Math.PI)df+=Math.PI*2;
        const spd=Math.hypot(b.vx,b.vy), na=ca+Math.sign(df)*Math.min(Math.abs(df),(b.turnRate||2.2)*dt);
        b.vx=Math.cos(na)*spd; b.vy=Math.sin(na)*spd;
      }
    }
    const f = (!b.fromPlayer && frozen) ? 0.05 : 1;
    b.x+=b.vx*dt*f; b.y+=b.vy*dt*f; b.life-=dt;
    if (b.life<=0 || circleHitsWall(b.x,b.y,b.r)) { G.bullets.splice(i,1); continue; }
    if (b.fromPlayer) {
      let hit=false;
      for (const e of G.enemies.slice()) {
        if (e.isAlly||e.hidden||e.buried) continue;
        if (dist(b.x,b.y,e.x,e.y)<b.r+e.r) {
          let dmg = b.reflected ? finalizeDamage(b.base||1, AV('bulletPct')*.5) : spellDamage(b.base||1);
          if (b.reflected && e.isBoss && e.bossType==='chaos') dmg=0;
          if (AV('bulletBoom')+SV('bulletBoom')>0 || (b.reflected && hasSynergy('magnet_burst')))
            explode(b.x,b.y,getExplosionRadius(28),explodeDamage(AV('bulletBoom')+SV('bulletBoom')||1),true);
          if (dmg>0) damageEnemy(e,dmg,!!b.reflected,'bullet');
          // 闪电跳跃
          if (b.type==='lightning' && (b.pierce||0)>0) {
            let best=null,bd=1e9;
            for (const o of G.enemies) { if (o.isAlly||o===e||o.hidden) continue; const dd=dist(b.x,b.y,o.x,o.y); if (dd<bd&&dd<110){bd=dd;best=o;} }
            if (best) { damageEnemy(best,spellDamage(b.base*.8),false,'bullet'); PL(b.x,b.y,best.x,best.y,'#ffe477',1); }
          }
          hit=true; break;
        }
      }
      if (hit) { if ((b.pierce||0)>0) b.pierce--; else G.bullets.splice(i,1); }
    } else {
      let hitAlly=false;
      for (const e of G.enemies) {
        if (!e.isAlly) continue;
        if (dist(b.x,b.y,e.x,e.y)<b.r+e.r) { e.hp--; if (e.hp<=0) { const k=G.enemies.indexOf(e); if(k>=0)G.enemies.splice(k,1); } hitAlly=true; break; }
      }
      if (hitAlly) { G.bullets.splice(i,1); continue; }
      if (p.invuln<=0 && p.dashTimer<=0 && dist(b.x,b.y,p.x,p.y)<b.r+p.r) {
        hitPlayer(b.dmg||1,null,b.vx,b.vy); G.bullets.splice(i,1);
      }
    }
  }
}
function updateMines(dt) {
  for (let i=G.mines.length-1;i>=0;i--) {
    const m=G.mines[i]; m.fuse-=dt;
    if (m.fuse<=0) {
      m.exploded=true;
      const r=getExplosionRadius(45)*(AL('mine')>=2?1.4:1), d=explodeDamage(1+AV('mineDmg')+SV('mineDmg'));
      if (hasSynergy('gravity_mine')) for(const e of G.enemies) if(!e.isAlly&&dist(m.x,m.y,e.x,e.y)<100){
        const dx=m.x-e.x,dy=m.y-e.y,dd=Math.hypot(dx,dy)||1; e.x+=dx/dd*24; e.y+=dy/dd*24; }
      explode(m.x,m.y,r,d,true); G.mines.splice(i,1);
    }
  }
}
function updateHazards(dt) {
  const p=G.player;
  for (let i=G.hazards.length-1;i>=0;i--) {
    const h=G.hazards[i]; if (!h) continue;
    h.life-=dt;
    if (h.life<=0) {
      if (h.type==='riftBoom') explode(h.x,h.y,h.r,explodeDamage(1),true);
      if (h.type==='rune' && h.friendly && h.iceBurst) {
        explode(h.x,h.y,h.r,spellDamage(1.6),true);
        for (const e of G.enemies.slice()) if (!e.isAlly && dist(h.x,h.y,e.x,e.y)<h.r+e.r) {
          e.freezeTimer=Math.max(e.freezeTimer||0,1.0); e.slowTimer=Math.max(e.slowTimer||0,1.0);
        }
      }
      G.hazards.splice(i,1); continue;
    }
    if (h.type==='riftBoom') continue;
    if (h.type==='vortex' && h.friendly) {
      h.tick=(h.tick||0)-dt;
      const vt = h.tick<=0;
      if (vt) h.tick=h.tickEvery||.7;
      for (const e of G.enemies.slice()) {
        if (e.isAlly || e.dead) continue;
        if (dist(h.x,h.y,e.x,e.y)<h.r+e.r) {
          const ex=h.x-e.x,ey=h.y-e.y,ed=Math.hypot(ex,ey)||1;
          e.x+=ex/ed*40*dt; e.y+=ey/ed*40*dt;
          if (vt && (h.vortexDmg||0)>0) damageEnemy(e,h.vortexDmg,false,'other');
        }
      }
      if (dist(p.x,p.y,h.x,h.y)<h.r) {
        const dx=h.x-p.x,dy=h.y-p.y,d=Math.hypot(dx,dy)||1;
        p.x+=dx/d*(h.force||30)*dt; p.y+=dy/d*(h.force||30)*dt;
      }
      continue;
    }
    if (h.type==='rune' && h.friendly) {
      h.tick -= dt;
      if (h.tick<=0) {
        h.tick = h.tickEvery || .55;
        for (const e of G.enemies.slice()) {
          if (e.isAlly || e.dead || e.hidden || e.buried) continue;
          if (dist(h.x,h.y,e.x,e.y) < h.r + e.r) {
            e.slowTimer = Math.max(e.slowTimer||0, h.slow || .42);
            if (h.runeHex) e.vulnTimer = Math.max(e.vulnTimer||0, .8);
            if ((h.runeDmg||0) > 0) damageEnemy(e, h.runeDmg, false, 'other');
          }
        }
      }
      continue;
    }
    const inR = dist(p.x,p.y,h.x,h.y)<h.r;
    if (inR) {
      if (h.type==='vortex') {
        const dx=h.x-p.x,dy=h.y-p.y,d=Math.hypot(dx,dy)||1;
        p.x+=dx/d*(h.force||30)*dt; p.y+=dy/d*(h.force||30)*dt;
        for (const e of G.enemies) if(!e.isAlly&&dist(h.x,h.y,e.x,e.y)<h.r) { const ex=h.x-e.x,ey=h.y-e.y,ed=Math.hypot(ex,ey)||1; e.x+=ex/ed*40*dt; e.y+=ey/ed*40*dt; }
      }
      if (h.type==='rune') { p.slowTimer=.4; if (h.freeze) p.freezeTimer=Math.max(p.freezeTimer,.35); }
      if (h.dmg || h.type==='blackhole' || h.type==='deathBoom' || h.type==='fire' || h.type==='lava') {
        h.tick=(h.tick||0)-dt;
        if (h.tick<=0) {
          h.tick=h.type==='blackhole'?.9:.7;
          hitPlayer(h.dmg||1,null,p.x-h.x,p.y-h.y);
          for(const e of G.enemies.slice()) if(!e.isAlly&&dist(h.x,h.y,e.x,e.y)<h.r && h.dmg>1) damageEnemy(e,spellDamage(1),false);
        }
      }
    }
  }
  // 图腾
  for (let i=G.totems.length-1;i>=0;i--) {
    const t=G.totems[i]; t.life-=dt;
    if (t.life<=0) { G.totems.splice(i,1); continue; }
    t.timer-=dt;
    if (t.timer<=0) {
      t.timer=t.rate || (SPF('ally')?.85:1.15);
      let best=null,bd=1e9;
      for(const e of G.enemies){if(e.isAlly)continue;const d=dist(t.x,t.y,e.x,e.y);if(d<bd){bd=d;best=e;}}
      if (best&&bd<160) { const a=Math.atan2(best.y-t.y,best.x-t.x);
        pushBullet({x:t.x,y:t.y,vx:Math.cos(a)*250,vy:Math.sin(a)*250,r:4,color:'#ffe0a0',type:'orb',base:t.dmg||1.6,life:1.1,homing:true}); }
    }
  }
  // 永夜核心检查
  if (G.nightDomain) {
    const cores=G.enemies.filter(e=>e.type==='core'&&!e.isAlly);
    if (cores.length===0) {
      G.nightDomain=false;
      const b=G.enemies.find(e=>e.isBoss&&e.bossType==='night');
      if (b) { b.hp=Math.max(1,Math.floor(b.hp-b.maxHp*.12)); b.enraged=true; screenFlash(.5,'#4488ff'); showToast('永夜领域破碎！'); }
    }
  }
}
function checkWin(dt) {
  if (G.state!=='play') return;
  const left=G.enemies.filter(e=>!e.isAlly);
  if (left.length===0) { G.clearTimer-=dt; if (G.clearTimer<=0) { G.clearTimer=.5; handleRoomClear(); } }
  else G.clearTimer=.5;
}
function update(dt) {
  if (G.state === 'paused') { updateFx(dt); return; }
  if (!SIM_MODE && document.getElementById('codex-overlay').classList.contains('show')) { updateFx(dt); return; }
  G.time+=dt;
  if (G.shake>0) G.shake=Math.max(0,G.shake-dt*30);
  if (G.shakeDirTime>0) G.shakeDirTime=Math.max(0,G.shakeDirTime-dt);
  if (G.flash>0) G.flash=Math.max(0,G.flash-dt*3);
  if (G.roomIntro>0) G.roomIntro-=dt*.8;
  if (G.state==='bossIntro') { G.bossIntroTimer-=dt; updateFx(dt); if (G.bossIntroTimer<=0) G.state='play'; return; }
  if (G.state==='play') {
    // 僵局看门狗：定期检查并解救卡进墙体/隐形的敌人，避免房间永远清不掉
    G.roomElapsed += dt; G.stuckTimer += dt;
    if (G.stuckTimer > 20) rescueRoom();
    // 僵局救济：非 Boss 房若 45 秒敌人总血量毫无下降，让敌人逐渐衰败，避免整局停滞
    const nonBoss = G.enemies.filter(e => !e.isAlly && !e.isBoss);
    const hpSum = nonBoss.reduce((s,e)=>s+Math.max(0,e.hp||0),0);
    const hasBoss = G.enemies.some(e=>e.isBoss);
    // 已进入衰败后不再因掉血重置计时，否则救济会"掉一点血就停"
    if (!G.decayNotified && !hasBoss && hpSum > 0 && hpSum < G.lastRoomHp - .5) G.staleTimer = 0;
    else if (!hasBoss && hpSum > 0) G.staleTimer += dt;
    else G.staleTimer = 0;
    G.lastRoomHp = hpSum;
    if (G.staleTimer > 45) {
      G.decayTick += dt;
      if (G.decayTick >= 1) {
        G.decayTick = 0;
        if (!G.decayNotified) { G.decayNotified = true; showToast('敌人陷入衰败 · 房间即将结束'); }
        for (const e of nonBoss.slice()) {
          if (e.dead || G.enemies.indexOf(e) < 0) continue;
          e.invuln = false; e.hidden = false; e.buried = false;
          damageEnemy(e, Math.max(1, Math.ceil((e.maxHp||e.hp)*.07)), false);
        }
      }
    } else { G.decayTick = 0; }
    let gd=dt;
    if (G.slowmoTimer>0) {
      G.slowmoTimer-=dt;
      const f=G.slowFactor>1?G.slowFactor:(AL('slowmo')?(0.35-AL('slowmo')*.05):.35);
      gd=dt*f;
    }
    // v0.7 hit-stop：玩家受击瞬间时间冻结，强化打击反馈（Boss 死亡慢动作也复用此通道）
    if (G.hitStop > 0) { G.hitStop -= dt; if (G.hitStop > 0) gd = dt * 0.22; }
    // v0.7 威压氛围：Boss 在场时暗角渐紧 + 心跳低音（狂暴时更快）
    const bossAlive = G.enemies.some(e => e.isBoss && !e.dead);
    G.bossPressure = bossAlive ? Math.min(1, G.bossPressure + dt * .8) : Math.max(0, G.bossPressure - dt * 1.6);
    if (bossAlive) {
      const boss = G.enemies.find(e => e.isBoss && !e.dead);
      G.heartTimer -= dt;
      if (G.heartTimer <= 0) {
        G.heartTimer = boss && boss.enraged ? .55 : .82;
        sfx('heart');
      }
    }
    updatePlayer(gd);
    updateClassEffects(gd);
    updateEnemies(gd);
    updateBullets(gd);
    updateMines(gd);
    updateHazards(gd);
    updateFx(dt);
    checkWin(dt);
    if (G.slowmoTimer<=0) G.slowFactor=1;
  } else updateFx(dt);
}
