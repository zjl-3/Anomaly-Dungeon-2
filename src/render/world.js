'use strict';
// ============================================================
//  世界绘制
//  职责：绘制背景/地砖/子弹/特效层/后期处理（扫描线、暗角、Boss 氛围等）
//  依赖（全局）：ctx / CW / CH / G / currentTheme / shade / P / PL / rgba / clamp / lerp /
//    THEMES / ROOM_W / ROOM_H / OX / OY / S / WALL / BREAKABLE / makeTile / drawGlow /
//    SCANLINE / VIGNETTE / hasCurse
//  暴露（全局）：drawBackdrop / drawTiles / drawBullets / drawFx / drawPostFX
// ============================================================
function drawBackdrop() {
  const t = currentTheme();
  const grd = ctx.createRadialGradient(CW/2, CH*.42, 20, CW/2, CH/2, 400);
  grd.addColorStop(0, shade(t.floor2, 1.25)); grd.addColorStop(0.55, t.bg); grd.addColorStop(1, '#020306');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, CW, CH);
  // 缓慢流动的雾带
  ctx.globalAlpha = .5;
  for (let i = 0; i < 3; i++) {
    const w = 240 + i * 90, h = 60 + i * 20;
    const x = (G.time * (6 + i*4) + i*220) % (CW + w) - w;
    const g2 = ctx.createLinearGradient(x, 0, x + w, 0);
    g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(.5, t.fog); g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.fillRect(x, 40 + i*70 + Math.sin(G.time*.4+i)*10, w, h);
  }
  ctx.globalAlpha = 1;
  // 远处星点
  for (let i = 0; i < 30; i++) {
    const x = (i * 97.3 + 21) % CW, y = (i * 53.7 + 11) % (OY - 4);
    ctx.globalAlpha = .15 + Math.sin(G.time*1.5 + i)*.1;
    P(x, y, 1, 1, t.mote);
  }
  ctx.globalAlpha = 1;
}
function drawTiles() {
  const ti = Math.floor((G.room - 1) / 5) % THEMES.length;
  const th = THEMES[ti];
  for (let gy = 0; gy < ROOM_H; gy++) {
    for (let gx = 0; gx < ROOM_W; gx++) {
      const g = G.grid[gy][gx], px = OX + gx*S, py = OY + gy*S;
      const v = (gx * 7 + gy * 13) % 8;
      const kind = g === WALL ? 'wall' : g === BREAKABLE ? 'break' : 'floor';
      ctx.drawImage(makeTile(`${ti}-${kind}-${v}`, ti, kind, v), px, py, S, S);
      if (g === BREAKABLE) drawGlow(px + S/2, py + S/2, 16, th.crack, .06);
    }
  }
  // 房间边框辉光
  ctx.strokeStyle = rgba(th.accent, .35); ctx.lineWidth = 1;
  ctx.strokeRect(OX + .5, OY + .5, ROOM_W*S - 1, ROOM_H*S - 1);
  ctx.strokeStyle = rgba(th.accent, .12); ctx.lineWidth = 4;
  ctx.strokeRect(OX - 2, OY - 2, ROOM_W*S + 4, ROOM_H*S + 4);
  // 四角符文灯
  const pulse = .3 + Math.sin(G.time*2)*.1;
  for (const [cx, cy] of [[OX+10,OY+10],[OX+ROOM_W*S-10,OY+10],[OX+10,OY+ROOM_H*S-10],[OX+ROOM_W*S-10,OY+ROOM_H*S-10]]) {
    drawGlow(cx, cy, 18, th.accent, pulse);
    P(cx-1, cy-1, 2, 2, th.accent);
  }
  // 特殊区域
  if (G.nightDomain) { ctx.fillStyle = 'rgba(0,20,70,.30)'; ctx.fillRect(OX, OY, ROOM_W*S, ROOM_H*S); }
  if (G.gravitySource) {
    const gs = G.gravitySource;
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = rgba('#aa66ff', .25 - i*.05); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(gs.x, gs.y, 38 + i*24 + Math.sin(G.time*2+i)*6, 0, Math.PI*2); ctx.stroke();
    }
    drawGlow(gs.x, gs.y, 30, '#aa66ff', .18);
  }
  // 危险区
  for (const h of G.hazards) {
    const a = clamp(h.life / h.maxLife, 0, 1);
    if (h.type === 'blackhole') {
      drawGlow(h.x, h.y, h.r*1.4, '#aa66ff', .35);
      ctx.fillStyle = 'rgba(20,0,40,.65)'; ctx.beginPath(); ctx.arc(h.x,h.y,h.r*.4,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle = rgba('#c88aff', .7*a); ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(h.x,h.y,h.r,0,Math.PI*2); ctx.stroke();
    } else if (h.type === 'deathBoom' || h.type === 'fire' || h.type === 'rune' || h.type === 'vortex' || h.type === 'lava') {
      const col = h.type==='fire'||h.type==='lava' ? '#ff7733' : h.type==='rune' ? '#8deaff' : h.type==='vortex' ? '#a58cff' : '#ff8844';
      drawGlow(h.x, h.y, h.r*1.1, col, .16 + a*.12);
      ctx.fillStyle = rgba(col, .10*a); ctx.beginPath(); ctx.arc(h.x,h.y,h.r,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle = rgba(col, .35*a); ctx.lineWidth=1;
      ctx.setLineDash([4,4]); ctx.lineDashOffset = -G.time*10;
      ctx.beginPath(); ctx.arc(h.x,h.y,h.r,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]);
      if (h.type === 'fire' || h.type === 'lava') for(let i=0;i<3;i++) drawGlow(h.x+Math.cos(G.time*3+i)*h.r*.5, h.y+Math.sin(G.time*2+i)*h.r*.5, 8, col, .3);
    }
  }
  // 图腾
  for (const t of G.totems) {
    const a = clamp(t.life / t.maxLife, 0, 1);
    drawGlow(t.x, t.y, 15, '#ffe0a0', .28 + Math.sin(G.time*4)*.06);
    P(t.x-4, t.y-6, 8, 12, '#7a5c30'); P(t.x-3, t.y-5, 6, 9, '#ffe0a0');
    P(t.x-1, t.y-3, 2, 2, '#ffffff'); P(t.x-5, t.y+6, 10, 2, '#4a3a1e');
    ctx.globalAlpha = a;
  }
  ctx.globalAlpha = 1;
  // 地雷
  for (const m of G.mines) {
    const flick = Math.floor(G.time*12)%2 === 0;
    drawGlow(m.x, m.y, 13, m.fuse < .6 ? '#ff4444' : '#ff66ff', .35);
    P(m.x-3, m.y-3, 6, 6, m.fuse < .6 ? '#ff4444' : (flick ? '#ffaa44' : '#cc8822'));
    P(m.x-1, m.y-1, 2, 2, '#fff');
    ctx.strokeStyle = rgba('#ff66ff', .45); ctx.lineWidth=1;
    ctx.beginPath(); ctx.arc(m.x,m.y,7,0,Math.PI*2); ctx.stroke();
  }
}
function drawBullets() {
  for (const b of G.bullets) {
    const c = b.color || (b.fromPlayer ? '#8ee8ff' : '#ff6666');
    drawGlow(b.x, b.y, b.r*3.2, c, .32);
    if (b.type === 'qi' || b.type === 'blade') {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vy, b.vx));
      P(-10, -2, 20, 4, c); P(-2, -1, 9, 2, '#ffffff');
      ctx.restore();
    } else if (b.type === 'lightning') {
      const a = Math.atan2(b.vy, b.vx);
      PL(b.x - Math.cos(a)*8, b.y - Math.sin(a)*8, b.x + Math.cos(a)*5, b.y + Math.sin(a)*5, c, 2);
      P(b.x-2, b.y-2, 4, 4, '#fffbe0');
    } else {
      P(b.x-b.r, b.y-b.r, b.r*2, b.r*2, c);
      P(b.x-b.r, b.y-b.r, b.r, b.r, 'rgba(255,255,255,.65)');
      if (b.homing) P(b.x-1, b.y-1, 2, 2, '#ffffff');
      if (b.reflected) { ctx.strokeStyle=rgba(c,.6); ctx.lineWidth=1; ctx.beginPath(); ctx.arc(b.x,b.y,b.r+3,0,Math.PI*2); ctx.stroke(); }
    }
  }
}
function drawFx() {
  // 冲刺拖尾
  const p = G.player;
  if (p) {
    for (let i = 0; i < p.trail.length; i++) {
      const t = p.trail[i], a = t.life / t.maxLife;
      ctx.globalAlpha = a * .5;
      if (i % 2 === 0) drawGlow(t.x, t.y, 10, t.color, a*.35);
      ctx.globalAlpha = a * .8;
      ctx.fillStyle = t.color;
      const w = 5 + a*5;
      ctx.fillRect(Math.round(t.x - w/2), Math.round(t.y - w/2), w, w);
    }
    ctx.globalAlpha = 1;
  }
  // 冲击波环
  for (const r of G.rings) {
    const a = clamp(r.life/r.maxLife,0,1), rad = lerp(r.r1, r.r0, a);
    ctx.globalAlpha = a;
    ctx.strokeStyle = r.color; ctx.lineWidth = r.width * a;
    ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, Math.PI*2); ctx.stroke();
    if (a > .5) { drawGlow(r.x, r.y, rad*1.15, r.color, (a-.5)*.25); }
  }
  ctx.globalAlpha = 1;
  // 环境尘埃
  for (const m of G.motes) { ctx.globalAlpha = clamp(m.life/m.maxLife,0,1)*.55; P(m.x, m.y, m.size, m.size, m.color); }
  ctx.globalAlpha = 1;
  // 粒子
  for (const pt of G.particles) {
    const a = clamp(pt.life/pt.maxLife,0,1);
    ctx.globalAlpha = a;
    if (pt.kind === 'shard' || pt.kind === 'frost') {
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
      P(-pt.size/2, -pt.size/2, pt.size, pt.size*1.6, pt.color);
      ctx.restore();
      drawGlow(pt.x, pt.y, 5, pt.color, a*.35);
    } else if (pt.kind === 'smoke') {
      ctx.fillStyle = 'rgba(160,170,190,.35)'; ctx.beginPath(); ctx.arc(pt.x,pt.y,pt.size*1.6*(2-a),0,Math.PI*2); ctx.fill();
    } else {
      P(pt.x-pt.size/2, pt.y-pt.size/2, pt.size, pt.size, pt.color);
      if (a > .5) drawGlow(pt.x, pt.y, pt.size*2.2, pt.color, a*.28);
    }
  }
  ctx.globalAlpha = 1;
  // 伤害飘字
  ctx.textAlign = 'center';
  for (const f of G.floaters) {
    const a = clamp(f.life/f.maxLife,0,1);
    ctx.globalAlpha = a;
    ctx.font = `bold ${f.big ? 15 : 10}px monospace`;
    ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillText(f.text, f.x+1, f.y+1);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}
function drawPostFX() {
  // 扫描线
  if (SCANLINE) {
    ctx.save(); ctx.globalAlpha = .5;
    const pat = ctx.createPattern(SCANLINE, 'repeat');
    ctx.fillStyle = pat; ctx.fillRect(0, 0, CW, CH); ctx.restore();
  }
  // 暗角
  ctx.save(); ctx.globalAlpha = .55 + (hasCurse('vignette') ? .3 : 0) + (hasCurse('fog') ? .22 : 0);
  ctx.drawImage(VIGNETTE, 0, 0, CW, CH); ctx.restore();
  if (hasCurse('vignette') || hasCurse('fog')) {
    ctx.globalAlpha = (hasCurse('fog') ? .5 : .32) + (hasCurse('vignette') && hasCurse('fog') ? .3 : 0);
    ctx.drawImage(VIGNETTE, 0, 0, CW, CH); ctx.globalAlpha = 1;
  }
  // Boss 房红色氛围（v0.7：威压渐紧，狂暴时边缘红晕加剧）
  const boss = G.enemies.find(e => e.isBoss && !e.hidden);
  if (boss) {
    ctx.fillStyle = rgba(boss.color, .05); ctx.fillRect(0, 0, CW, CH);
    const bp = G.bossPressure || 0;
    if (bp > 0.05) {
      const enrageBoost = boss.enraged ? .55 : 0;
      const pulse = .12 + Math.sin(G.time * (boss.enraged ? 7 : 3.4)) * .05;
      const g = ctx.createRadialGradient(CW/2, CH/2, CH*.42, CW/2, CH/2, CH*.92);
      g.addColorStop(0, 'rgba(160,0,22,0)');
      g.addColorStop(1, `rgba(160,0,22,${Math.min(.5, (bp * .3 + enrageBoost) * pulse * 3).toFixed(3)})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH);
    }
  }
  // 慢速
  if (G.slowmoTimer > 0) { ctx.fillStyle = 'rgba(90,170,255,.07)'; ctx.fillRect(0, 0, CW, CH); }
  // 受伤红边 / 低血量红晕（纯表现层：只读 p.invuln 与 hp，不改玩法数值）
  const p = G.player;
  if (p && G.state !== 'dead') {
    const hitK = clamp((p.invuln - .75) / .25, 0, 1);   // 受击瞬间 1 → 0.25s 内衰减
    const hpRatio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
    const lowK = clamp((0.4 - hpRatio) / 0.4, 0, 1);    // HP<40% 渐强，越低越浓并随心跳脉动
    const pulse = 0.5 + 0.5 * Math.sin(G.time * (5 + lowK * 5));
    const a = hitK * .30 + lowK * (.20 + .12 * pulse);
    if (a > 0.01) {
      const g = ctx.createRadialGradient(CW/2, CH/2, CH*.30, CW/2, CH/2, CH*.86);
      g.addColorStop(0, 'rgba(255,0,20,0)');
      g.addColorStop(.62, `rgba(255,10,30,${(a * .45).toFixed(3)})`);
      g.addColorStop(1, `rgba(215,0,25,${Math.min(.7, a * 1.5).toFixed(3)})`);
      ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH); ctx.restore();
    }
  }
  // 闪光
  if (G.flash > 0) { ctx.fillStyle = rgba(G.flashColor, G.flash * .45); ctx.fillRect(0, 0, CW, CH); }
  // 房间开场横幅
  if (G.roomIntro > 0 && G.state !== 'title') {
    const a = clamp(G.roomIntro, 0, 1);
    ctx.globalAlpha = Math.min(1, a);
    ctx.textAlign = 'center';
    ctx.font = 'bold 11px monospace'; ctx.fillStyle = currentTheme().accent;
    ctx.fillText(`第 ${G.room} 层 · ${currentTheme().name}`, CW/2, CH - 38);
    ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  }
}
