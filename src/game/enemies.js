'use strict';
// ============================================================
//  敌人系统（生成 / AI / 召唤）
//  职责：敌人血量与生成、敌方弹幕工具、敌人/友军更新与 AI、Boss 生成与召唤物管理
//  依赖（全局）：G / BAL / BOSSES / ENEMY_TYPES / ROOM_W / ROOM_H / S / OX / OY / rnd / rand / randInt / pick / dist / lerp / clamp / findFreeSpot / circleHitsWall / getEnemyHpMult / getEnemyDamage / getEnemySpeedMult / getEnemyAttackRateMult / enemyScale / hasCurse / hasSynergy / SPF / AL / AV / SV / CV / CS / CRV / SPV / spellDamage / damageEnemy / killEnemy / hitPlayer / explode / updateBoss(来自 boss.js) / spawnRing / spawnParticles / drawGlow
//  暴露（全局）：enemyHp / spawnEnemy / spawnAllyShade / spawnEnemiesForRoom / enemyBullet / fireRingB / fireAimedB / updateEnemies / updateAlly / moveEnemy / updateEnemyAI / spawnBoss / ABYSS_MINION_CAP / abyssMinionCount / spawnAbyssMinion / ROOM_SUMMON_CAP / SUMMON_TYPES / roomSummonCount / spawnRoomSummon / spawnDarkPlayer
// ============================================================
function enemyHp(base, room) { return Math.max(1, Math.round((base + Math.floor(room/BAL.enemyHpStep)) * enemyScale(room) * getEnemyHpMult())); }
function spawnEnemy(type, roomNum, x, y) {
  const cfg = ENEMY_TYPES[type] || ENEMY_TYPES.patrol;
  if (x == null) {
    let gx, gy, tries=0;
    do { gx=randInt(3,ROOM_W-4); gy=randInt(2,ROOM_H-3); tries++; }
    while ((G.grid[gy]?.[gx] !== 0 || dist(OX+gx*S+S/2, OY+gy*S+S/2, G.player.x, G.player.y) < 78) && tries<100);
    // 尝试用尽时强制找一块空地，绝不把敌人塞进墙/箱子里（否则房间永远清不掉）
    if (G.grid[gy]?.[gx] !== 0) {
      const spot=findFreeSpot(OX+ROOM_W*S*.7, OY+ROOM_H*S/2);
      if (spot) { x=spot.x; y=spot.y; } else { x=OX+gx*S+S/2; y=OY+gy*S+S/2; }
    } else { x=OX+gx*S+S/2; y=OY+gy*S+S/2; }
  } else {
    const gx=Math.floor((x-OX)/S), gy=Math.floor((y-OY)/S);
    if (G.grid[gy]?.[gx] !== 0 || circleHitsWall(x,y,cfg.r)) {
      const spot=findFreeSpot(x,y);
      if (spot) { x=spot.x; y=spot.y; }
    }
  }
  const hp = enemyHp(cfg.hp + (cfg.params.elite?2:0), roomNum);
  const e = { id:rnd(), x, y, r:cfg.r, hp, maxHp:hp, damage:getEnemyDamage(roomNum),
    type, ai:cfg.ai, params:cfg.params, color:cfg.color, elite:!!cfg.params.elite,
    timer:rand(.2,1.6), dir:{x:rnd()<.5?1:-1,y:rnd()<.5?1:-1},
    hitByDash:false, dashCd:0, chargeTimer:0, chargeTime:0, chargeDir:{x:0,y:0}, chargeVel:{x:0,y:0},
    isAlly:false, isBoss:false, shielded:false, shieldHp:cfg.params.shieldHp||0,
    life:999, slowTimer:0, freezeTimer:0, burnTimer:0, vulnTimer:0, burnTick:0,
    hidden:false, buried:false, invuln:false, orbitAngle:rand(0,6.28), aimTimer:0,
    healTimer:cfg.params.interval||2, healsLeft:Math.max(2, 8 - Math.floor(roomNum/6)), summonTimer:cfg.params.interval||3, frostDeath:cfg.params.frostDeath||0,
  };
  G.enemies.push(e); return e;
}
function spawnAllyShade(x, y, fast) {
  const e = { id:rnd(), x, y, r:6, hp:1, maxHp:1, damage:1,
    type:'shade', ai:'ally', params:{}, color:'#66ffcc', timer:.8, dir:{x:1,y:0},
    hitByDash:false, dashCd:0, chargeTimer:0, chargeTime:0, dashDir:{x:0,y:0}, dashTime:0,
    isAlly:true, isBoss:false, fast:!!fast,
    life:(G.classId==='guixiu'?12:8) + AV('allyPower')*2 + SV('allyPower')*2 + CV('shadeLife') + CS('shadeLife'),
    slowTimer:0, freezeTimer:0, burnTimer:0, vulnTimer:0 };
  G.enemies.push(e); return e;
}
function spawnEnemiesForRoom(roomNum) {
  // 威胁点预算：数量与种类随房间增长，避免前期过载
  let budget = 4 + roomNum * 2.2;
  let count = Math.min(16, 3 + Math.floor(roomNum*.7));
  if (hasCurse('swarms')) { budget += 3; count++; }
  const pool = [];
  for (const [id,c] of Object.entries(ENEMY_TYPES)) {
    if (c.cost <= 0 || c.params.elite && roomNum < 6) continue;
    const minRoom = { patrol:1, shooter:2, charger:3, splitter:3, turret:6, shield:8, stalker:7, bomber:10,
      orbiter:7, healer:9, hexer:8, mirrorling:11, burrower:9, matriarch:12, leecher:6, heavyturret:13,
      ghost:10, sniper:12, swarmlet:5, crystal:9, puppeteer:14, vortexer:11, frostling:8,
      bombmage:15, phasehound:12, warden:16 }[id] || 4;
    if (roomNum >= minRoom) pool.push(id);
  }
  let tries = 0;
  while (count > 0 && budget > 0 && tries < 60) {
    tries++;
    const id = pick(pool), cfg = ENEMY_TYPES[id];
    if (cfg.cost > budget + 1) continue;
    budget -= cfg.cost; count--;
    spawnEnemy(id, roomNum);
    if (id === 'swarmlet' && roomNum >= 8) for (let i=0;i<2;i++) spawnEnemy('swarmlet', roomNum);
  }
  if (roomNum % 4 === 0 && roomNum >= 12) {
    const elite=['matriarch','warden','bombmage'].filter(t=>roomNum>=({matriarch:12,warden:16,bombmage:15}[t]||99));
    if (elite.length) spawnEnemy(pick(elite), roomNum);
    else spawnEnemy('charger', roomNum);
  }
}

// ---- 弹幕工具（敌方） ----
function enemyBullet(e, a, spd, color, dmg, homing) {
  G.bullets.push({ x:e.x, y:e.y, vx:Math.cos(a)*spd, vy:Math.sin(a)*spd, r:homing?4:3,
    fromPlayer:false, life:5.5, color:color||e.color, dmg:dmg||e.damage||1,
    homing:!!homing, turnRate:1.7 });
}
function fireRingB(e, count, speed, color, dmg) {
  for (let i=0;i<count;i++) enemyBullet(e, (i/count)*Math.PI*2 + G.time*.6, speed, color||e.color, dmg||e.damage||1);
  G.shake=Math.max(G.shake,3);
}
function fireAimedB(e, count, speed, spread, color) {
  const p=G.player, a=Math.atan2(p.y-e.y,p.x-e.x);
  for (let i=0;i<count;i++) enemyBullet(e, a+(i-(count-1)/2)*spread, speed, color||e.color, e.damage||1);
}

// ---- 敌人更新 ----
function updateEnemies(dt) {
  const p=G.player;
  // 快照遍历：击杀/分裂会在遍历中修改数组，避免跳过或重复处理敌人
  for (const e of G.enemies.slice()) {
    if (e.dead || G.enemies.indexOf(e) < 0) continue;
    if (e.slowTimer>0) e.slowTimer=Math.max(0,e.slowTimer-dt);
    if (e.freezeTimer>0) {
      e.freezeTimer=Math.max(0,e.freezeTimer-dt);
      if (e.freezeTimer<=0) {
        if (e.frostMarked && AL('frost')>=3) damageEnemy(e, spellDamage(2), false);
        e.frostMarked=false;
        if (SPF('frostbite')) for (const o of G.enemies.slice()) if (!o.isAlly && dist(e.x,e.y,o.x,o.y)<45)
          damageEnemy(o, spellDamage(SPV('shatterDmg')+1), false);
        if (hasSynergy('frost_ember')) { e.burnTimer=1.6; e.burnTick=.45; }
        if (e.dead) continue;
      }
    }
    if (e.vulnTimer>0) e.vulnTimer=Math.max(0,e.vulnTimer-dt);
    if (e.ultVulnTimer>0) e.ultVulnTimer=Math.max(0,e.ultVulnTimer-dt);
    if (e.burnTimer>0) {
      e.burnTimer-=dt; e.burnTick-=dt;
      if (e.burnTick<=0) { e.burnTick=.45; damageEnemy(e, spellDamage(1+AV('burn')*.3), false); }
      if (e.dead) continue;
    }
    const frozen = e.freezeTimer>0;
    let spd = getEnemySpeedMult() * (e.slowTimer>0?.42:1) * (frozen?.08:1);
    const atk = getEnemyAttackRateMult();
    if (e.isBoss) { updateBoss(e,dt); }
    else if (e.isAlly) { updateAlly(e,G.enemies.indexOf(e),dt); continue; }
    else if (!frozen) { updateEnemyAI(e,dt,spd,atk); }
    // 碰撞玩家
    if (e.dead || G.enemies.indexOf(e) < 0) continue;
    if (!e.isAlly && !e.buried && !e.hidden && p.invuln<=0 && p.dashTimer<=0 && dist(e.x,e.y,p.x,p.y)<e.r+p.r) {
      if (SPF('tank') && !p.contactCd.has(e.id)) {
        p.contactCd.set(e.id,.5);
        damageEnemy(e, spellDamage(1+SPV('counter')+CV('counter')+CS('counter')), false);
      }
      hitPlayer(e.damage||1, e);
    }
  }
}
function updateAlly(e, i, dt) {
  e.life-=dt;
  if (e.life<=0) { const k=G.enemies.indexOf(e); if(k>=0) G.enemies.splice(k,1); if (G.classId==='guixiu'&&G.classLevel>=5) explode(e.x,e.y,30,spellDamage(1),true); return; }
  let target=null, bd=1e9;
  for (const o of G.enemies) { if (o.isAlly||o.hidden) continue; const d=dist(e.x,e.y,o.x,o.y); if (d<bd) { bd=d; target=o; } }
  if (!target) return;
  const dx=target.x-e.x, dy=target.y-e.y, d=Math.hypot(dx,dy)||1;
  e.timer-=dt;
  if (e.timer<=0 && e.dashTime<=0) { e.timer=1.1; e.dashDir={x:dx/d,y:dy/d}; e.dashTime=.18; }
  if (e.dashTime>0) {
    e.dashTime-=dt; const s=(e.fast?720:360)*dt;
    e.x+=e.dashDir.x*s; e.y+=e.dashDir.y*s;
    if (circleHitsWall(e.x,e.y,e.r)) { e.x-=e.dashDir.x*s; e.y-=e.dashDir.y*s; e.dashTime=0; }
  } else { e.x+=dx/d*70*dt; e.y+=dy/d*70*dt; }
  for (const o of G.enemies.slice()) {
    if (o.isAlly) continue;
    if (dist(e.x,e.y,o.x,o.y)<e.r+o.r) {
      // v0.8 平衡：鬼修残影伤害 ×1.4（其余职业的残影保持原值，避免连带 buff 影刹/召唤系）
      damageEnemy(o, spellDamage((1.4 + AV('allyPower') + SV('allyPower')) * (G.classId==='guixiu' ? 1.4 : 1) * (e.dmgMult || 1) * (G.shadeBoost > 0 ? 1.5 : 1)), false, 'ally');
      const idx=G.enemies.indexOf(e); if (idx>=0) G.enemies.splice(idx,1);
      break;
    }
  }
}
function moveEnemy(e, vx, vy, ignoreWall) {
  const nx=e.x+vx, ny=e.y+vy;
  if (ignoreWall || !circleHitsWall(nx,ny,e.r)) { e.x=nx; e.y=ny; }
  else { e.dir.x*=-1; e.dir.y*=-1; }
}
function updateEnemyAI(e, dt, spd, atk) {
  const p=G.player, q=e.params||{}, dx=p.x-e.x, dy=p.y-e.y, d=Math.hypot(dx,dy)||1;
  if (!e.dir) e.dir={x:1,y:0};
  e.dir.x=dx/d; e.dir.y=dy/d;
  const S0 = q.speed||50;
  switch (e.ai) {
    case 'static':
      if (e.type==='crystal') { e.timer-=dt; if (e.timer<=0) { e.timer=3.2*atk; fireRingB(e,6,105,'#a8f0ff',1); } }
      break;
    case 'chase':
      moveEnemy(e, dx/d*S0*spd*dt, dy/d*S0*spd*dt);
      if (q.drain && d<24) { e.drainTimer=(e.drainTimer||0)+dt; if (e.drainTimer>=q.drain) { e.drainTimer=0; hitPlayer(1,e); e.hp=Math.min(e.maxHp,e.hp+1); } }
      break;
    case 'shoot':
      if (d < (q.keep||80)) moveEnemy(e, -dx/d*45*spd*dt, -dy/d*45*spd*dt);
      else if (d > (q.keep||80)+40) moveEnemy(e, dx/d*32*spd*dt, dy/d*32*spd*dt);
      e.timer-=dt;
      if (e.timer<=0) { e.timer=(q.interval||1.7)*atk;
        const a=Math.atan2(dy,dx), n=q.bullets||1;
        for(let i=0;i<n;i++) enemyBullet(e,a+(i-(n-1)/2)*(q.spread||0),q.speed||130,q.color||e.color,e.damage); }
      break;
    case 'turret':
      e.timer-=dt;
      if (e.timer<=0) { e.timer=(q.interval||2)*atk;
        const a=rnd()*Math.PI*2, n=q.bullets||3;
        for(let i=0;i<n;i++) enemyBullet(e,a+(i-(n-1)/2)*(q.spread||.3),q.speed||110,q.color||e.color,e.damage);
        spawnRing(e.x,e.y,18,e.color,.25,1);
      }
      break;
    case 'charge':
      if (e.chargeTime>0) {
        e.chargeTime-=dt;
        e.x+=e.chargeDir.x*(q.burst||340)*spd*dt; e.y+=e.chargeDir.y*(q.burst||340)*spd*dt;
        if (circleHitsWall(e.x,e.y,e.r)) { e.x-=e.chargeDir.x*(q.burst||340)*spd*dt; e.y-=e.chargeDir.y*(q.burst||340)*spd*dt; e.chargeTime=0; }
      } else if (e.chargeTimer>0) {
        e.chargeTimer-=dt; if (e.chargeTimer<=0) e.chargeTime=.24;
      } else {
        if (d>48 && d<230) moveEnemy(e, dx/d*S0*spd*dt, dy/d*S0*spd*dt);
        else if (d<=70 && e.dashCd<=0) { e.dashCd=(q.cd||1.5)*atk; e.chargeTimer=q.warn||.36; e.chargeDir={x:dx/d,y:dy/d}; }
      }
      if (e.dashCd>0) e.dashCd-=dt;
      break;
    case 'dash':
      if (e.chargeTime>0) {
        e.chargeTime-=dt; e.x+=e.chargeDir.x*(q.dash||220)*spd*dt; e.y+=e.chargeDir.y*(q.dash||220)*spd*dt;
        if (circleHitsWall(e.x,e.y,e.r)) { e.x-=e.chargeDir.x*(q.dash||220)*spd*dt; e.y-=e.chargeDir.y*(q.dash||220)*spd*dt; e.chargeTime=0; }
      } else {
        e.timer-=dt;
        if (e.timer<=0) { e.timer=(q.cd||1.8)*atk; e.chargeTime=.2; e.chargeDir={x:dx/d,y:dy/d}; }
        else moveEnemy(e, dx/d*S0*spd*dt, dy/d*S0*spd*dt);
      }
      break;
    case 'wander':
      e.timer-=dt;
      if (e.timer<=0) { e.timer=rand(1,2.4)*atk; const a=rnd()*6.28; e.wx=Math.cos(a); e.wy=Math.sin(a); }
      e.wx=e.wx||e.dir.x; e.wy=e.wy||e.dir.y;
      moveEnemy(e, e.wx*S0*spd*dt, e.wy*S0*spd*dt);
      break;
    case 'bomb':
      if (e.chargeTimer>0) {
        e.chargeTimer-=dt;
        if (e.chargeTimer<=0) {
          const rad=q.radius||44;
          spawnRing(e.x,e.y,rad,'#ff6644',.45,4); spawnParticles(e.x,e.y,20,'#ff6644','shard');
          explode(e.x,e.y,rad,1,false);
          if (q.ring) fireRingB(e,q.ring,130,'#ff7a3c',1);
          e.dead=true; killEnemy(e); return;
        }
      } else {
        moveEnemy(e, dx/d*S0*spd*dt, dy/d*S0*spd*dt);
        if (d<32) e.chargeTimer=.6;
      }
      break;
    case 'shadow':
      e.dashCd-=dt;
      if (e.chargeTime>0) { e.chargeTime-=dt; e.x+=e.chargeDir.x*340*spd*dt; e.y+=e.chargeDir.y*340*spd*dt;
        if (circleHitsWall(e.x,e.y,e.r)) { e.x-=e.chargeDir.x*340*spd*dt; e.y-=e.chargeDir.y*340*spd*dt; e.chargeTime=0; } }
      else { if (d>40) moveEnemy(e,dx/d*90*spd*dt,dy/d*90*spd*dt);
        if (e.dashCd<=0&&d<190) { e.dashCd=1.5*atk; e.chargeDir={x:dx/d,y:dy/d}; e.chargeTime=.15; } }
      break;
    case 'orbit':
      e.orbitAngle+=dt*(q.speed||1.1)*spd;
      const tx=p.x+Math.cos(e.orbitAngle)*(q.radius||90), ty=p.y+Math.sin(e.orbitAngle)*(q.radius||90);
      e.x=lerp(e.x,clamp(tx,OX+20,OX+ROOM_W*S-20),Math.min(1,dt*3));
      e.y=lerp(e.y,clamp(ty,OY+20,OY+ROOM_H*S-20),Math.min(1,dt*3));
      e.timer-=dt; if (e.timer<=0) { e.timer=(q.interval||1.5)*atk; fireAimedB(e,q.bullets||1,q.speed||140,0,q.color||e.color); }
      break;
    case 'support':
      moveEnemy(e, -dx/d*S0*spd*dt, -dy/d*S0*spd*dt);
      e.timer-=dt;
      if (e.timer<=0) {
        e.timer=(q.interval||2.6)*atk;
        const heal=Math.max(1, Math.round((q.heal||2) * (1 - Math.max(0, G.room - 10) * .03)));
        if (e.healsLeft==null || e.healsLeft>0) {
          for (const o of G.enemies) if (!o.isAlly&&o!==e&&o.hp<o.maxHp&&dist(e.x,e.y,o.x,o.y)<150) {
            o.hp=Math.min(o.maxHp,o.hp+heal); drawGlow(o.x,o.y,18,'#a8ff9f',.5);
            if (e.healsLeft!=null) e.healsLeft--;
            break;
          }
        }
        spawnRing(e.x,e.y,30,'#a8ff9f',.35,2);
      }
      break;
    case 'burrow':
      if (e.buried) {
        e.buriedTimer=(e.buriedTimer||0)-dt; e.invuln=true;
        if (e.buriedTimer<=0) { e.buried=false; e.invuln=false; spawnParticles(e.x,e.y,12,'#c9a06b');
          e.chargeTime=.3; e.chargeDir={x:dx/d,y:dy/d}; }
      } else if (e.chargeTime>0) {
        e.chargeTime-=dt; moveEnemy(e,e.chargeDir.x*220*dt,e.chargeDir.y*220*dt);
      } else {
        moveEnemy(e,dx/d*S0*spd*dt,dy/d*S0*spd*dt);
        e.burrowTimer=(e.burrowTimer||2.5)-dt;
        if (e.burrowTimer<=0) { e.burrowTimer=3.4*atk; e.buried=true; e.buriedTimer=1.1;
          const a=rnd()*6.28;
          const tx=clamp(p.x+Math.cos(a)*110,OX+20,OX+ROOM_W*S-20);
          const ty=clamp(p.y+Math.sin(a)*90,OY+20,OY+ROOM_H*S-20);
          const spot=findFreeSpot(tx,ty);
          if (spot) { e.x=spot.x; e.y=spot.y; } else { e.x=tx; e.y=ty; }
        }
      }
      break;
    case 'sniper':
      e.aimTimer-=dt;
      if (e.aimTimer>0) { /* 预警线在绘制中处理 */ }
      else if (e.timer<=0) {
        e.timer=(q.interval||2.8)*atk; e.aimTimer=q.warn||.8;
      } else e.timer-=dt;
      if (e.aimTimer>0 && e.aimTimer-dt<=0) enemyBullet(e,Math.atan2(dy,dx),q.speed||340,'#ffd477',e.damage);
      // 缓慢游走
      if (e.aimTimer<=0) moveEnemy(e,-dx/d*24*spd*dt,-dy/d*24*spd*dt);
      break;
    case 'summon':
      moveEnemy(e,-dx/d*S0*spd*dt,-dy/d*S0*spd*dt);
      e.summonTimer-=dt;
      if (e.summonTimer<=0) { e.summonTimer=(q.interval||4.5)*atk;
        for (let k=0;k<(q.count||2);k++) spawnRoomSummon(q.spawn||'swarmlet',e.x+rand(-20,20),e.y+rand(-20,20));
        spawnRing(e.x,e.y,26,e.color,.4,2); }
      break;
    case 'pull':
      moveEnemy(e,dx/d*S0*spd*dt,dy/d*S0*spd*dt);
      if (d<170) { const f=(q.force||38)*dt; p.x=clamp(p.x-dx/d*f,OX+12,OX+ROOM_W*S-12); p.y=clamp(p.y-dy/d*f,OY+12,OY+ROOM_H*S-12); }
      break;
    case 'ghost':
      moveEnemy(e,dx/d*S0*spd*dt,dy/d*S0*spd*dt,true);
      break;
    case 'mirror':
      moveEnemy(e,dx/d*S0*spd*dt,dy/d*S0*spd*dt);
      break;
  }
}
// ============================================================
//  Boss 生成 / 三阶段机制（9 位）
// ============================================================
function spawnBoss(roomNum) {
  const lv=Math.floor(roomNum/5), cfg=BOSSES[(lv-1)%BOSSES.length];
  let hp=Math.round((BAL.bossHpBase + BAL.bossHpLv*lv + BAL.bossHpQuad*lv*lv)*(1+CRV('bossHp')));
  const e = { id:'boss', x:OX+ROOM_W*S+90, y:OY+ROOM_H*S/2, r:24,
    hp, maxHp:hp, damage:getEnemyDamage(roomNum)+1,
    type:'boss', bossType:cfg.type, color:cfg.color, name:cfg.name,
    phase:1, timer:2.0, summonTimer:3, entering:true,
    entryTargetX:OX+ROOM_W*S*.73, hitByDash:false, isBoss:true, isAlly:false,
    chargeTimer:0, chargeTime:0, chargeDir:{x:0,y:0},
    spinAngle:0, spinTimer:0, teleportTimer:3, tpBurstTimer:0,
    invuln:false, hidden:false, shieldHp:0, enraged:false,
    vacateTimer:5, vacating:0, summonedAtHalf:false, darkPlayerId:null,
    abyssWindow:0, abyssPrevMinions:0,
    castCd:5.5, castTimer:0, castDur:0, castName:'', castTarget:null, castRecovery:0, castStage:0, castIsCombo:false,
    comboTimer:0, comboInfo:null, chaseDash:null, hasteTimer:0,
    transition:0, phaseName:'', slowTimer:0, freezeTimer:0, burnTimer:0, vulnTimer:0, burnTick:0 };
  if (cfg.type==='abyss') { e.invuln=true; for(let i=0;i<2;i++) spawnAbyssMinion(roomNum); }
  if (cfg.type==='chaos') e.shieldHp=5+lv;
  if (cfg.type==='night') { for(let i=0;i<3;i++) spawnEnemy('core',roomNum); G.nightDomain=true; }
  if (cfg.type==='nameless') { e.hidden=true; e.darkPlayerId=spawnDarkPlayer(roomNum).id; }
  if (cfg.type==='frostking') { e.cloneIds=[]; }
  if (cfg.type==='hydra') { e.headTimer=4; }
  const brec = { type:cfg.type, name:cfg.name, room:G.room, start:G.time, ttk:null, cleared:false, phases:1, hpMax:hp, failed:false };
  G.bosses.push(brec); G.curBoss = brec; e.__rec = brec;
  G.enemies.push(e); return e;
}
const ABYSS_MINION_CAP = 6;
function abyssMinionCount() { return G.enemies.filter(e => e.type==='minion' && !e.isAlly && !e.dead).length; }
function spawnAbyssMinion(roomNum) {
  if (abyssMinionCount() >= ABYSS_MINION_CAP) return false;
  spawnEnemy('minion', roomNum); return true;
}
// 高层「召唤 + 治疗」拖局收敛：动态召唤物总量上限
const ROOM_SUMMON_CAP = 8;
const SUMMON_TYPES = new Set(['swarmlet','minion','frostling','splitter']);
function roomSummonCount() { return G.enemies.filter(e => SUMMON_TYPES.has(e.type) && !e.isAlly && !e.dead).length; }
function spawnRoomSummon(type, x, y) {
  if (roomSummonCount() >= ROOM_SUMMON_CAP) return null;
  return spawnEnemy(type, G.room, x, y);
}
function spawnDarkPlayer(roomNum) {
  const p=G.player;
  // P0 修复：暗影化身固定出生点可能落在墙/可破坏箱里 → 用最近的空格中心，并兜底校验
  let x=OX+(ROOM_W-4)*S, y=OY+(ROOM_H/2)*S;
  let spot=findFreeSpot(x,y);
  if (spot) { x=spot.x; y=spot.y; }
  if (circleHitsWall(x,y,8)) {
    const s2=findFreeSpot(OX+ROOM_W*S*0.75, OY+ROOM_H*S/2);
    if (s2) { x=s2.x; y=s2.y; }
  }
  const e={ id:rnd(), x, y, r:8, hp:Math.max(4,Math.round(p.maxHp*1.4)), maxHp:Math.max(4,Math.round(p.maxHp*1.4)),
    damage:getEnemyDamage(roomNum), type:'darkPlayer', ai:'shadow', params:{}, color:'#444466',
    timer:1, hitByDash:false, dashCd:0, chargeTime:0, chargeDir:{x:-1,y:0}, dir:{x:-1,y:0}, params:{},
    isAlly:false, isBoss:false, shieldHp:0, slowTimer:0, freezeTimer:0, burnTimer:0, vulnTimer:0, burnTick:0 };
  G.enemies.push(e); return e;
}
