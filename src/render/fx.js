'use strict';
// ============================================================
//  美术层 II · 特效 / 环境 / 后处理
//  职责：粒子 / 冲击环 / 飘字 / 屏幕闪光等运行时特效与每帧更新
//  依赖（全局）：G / SIM_MODE / rnd / rand / sfx / currentTheme / OX / OY / ROOM_W / ROOM_H / S
//  暴露（全局）：spawnParticles / spawnRing / spawnFloater / screenFlash / updateFx
// ============================================================
function spawnParticles(x, y, n, color, kind) {
  if (SIM_MODE) return;
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, sp = rand(28, kind === 'shard' ? 220 : 150);
    const life = rand(0.22, kind === 'ember' ? 0.8 : 0.58);
    G.particles.push({ x, y, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp - (kind === 'ember' ? 32 : 0),
      life, maxLife: life, size: rand(1.5, kind === 'shard' ? 4 : 3), color, kind: kind || 'spark',
      rot: rand(0, 6.28), spin: rand(-8, 8) });
  }
}
function spawnRing(x, y, r, color, life, width) {
  if (SIM_MODE) return;
  G.rings.push({ x, y, r0: r * 0.15, r1: r, color, life: life || 0.4, maxLife: life || 0.4, width: width || 3 });
}
function spawnFloater(x, y, text, color, big) {
  if (SIM_MODE) return;
  G.floaters.push({ x, y: y - 8, text, color: color || '#ffffff', life: 0.75, maxLife: 0.75, big: !!big, vx: rand(-12, 12) });
}
function screenFlash(a, color) { G.flash = Math.max(G.flash, a); G.flashColor = color || '#ffffff'; }

function updateFx(dt) {
  // v0.7 Boss 死亡连环殉爆
  if (G.deathBlasts && G.deathBlasts.length) {
    for (const b of G.deathBlasts) {
      b.delay -= dt;
      if (b.delay <= 0) {
        spawnParticles(b.x, b.y, 16, '#ffaa44', 'shard');
        spawnRing(b.x, b.y, 56, G.deathBlastColor, .4, 4);
        spawnParticles(b.x, b.y, 22, G.deathBlastColor, 'shard');
        G.shake = Math.max(G.shake, 10); sfx('boom');
        b.done = true;
      }
    }
    G.deathBlasts = G.deathBlasts.filter(b => !b.done);
  }
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= (p.kind === 'ember' ? 0.98 : 0.9); p.vy *= 0.9;
    if (p.kind === 'ember') p.vy -= 30 * dt;
    p.rot += p.spin * dt; p.life -= dt;
    if (p.life <= 0) G.particles.splice(i, 1);
  }
  for (let i = G.rings.length - 1; i >= 0; i--) { G.rings[i].life -= dt; if (G.rings[i].life <= 0) G.rings.splice(i, 1); }
  for (let i = G.floaters.length - 1; i >= 0; i--) {
    const f = G.floaters[i]; f.life -= dt; f.y -= 26 * dt; f.x += f.vx * dt;
    if (f.life <= 0) G.floaters.splice(i, 1);
  }
  // 环境尘埃
  if (G.motes.length < 46 && rnd() < dt * 22) {
    G.motes.push({ x: rand(OX, OX + ROOM_W*S), y: OY + ROOM_H*S, vy: rand(-9, -26), vx: rand(-6, 6),
      life: rand(3, 8), maxLife: 8, size: rand(0.6, 1.8), color: currentTheme().mote });
  }
  for (let i = G.motes.length - 1; i >= 0; i--) {
    const m = G.motes[i]; m.x += m.vx*dt; m.y += m.vy*dt; m.life -= dt;
    if (m.life <= 0) G.motes.splice(i, 1);
  }
}
