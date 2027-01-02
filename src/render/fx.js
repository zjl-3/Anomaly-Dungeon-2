'use strict';
// ============================================================
//  美术层 II · 特效 / 环境 / 后处理
//  职责：粒子 / 冲击环 / 飘字 / 屏幕闪光等运行时特效与每帧更新
//  依赖（全局）：G / SIM_MODE / rnd / rand / sfx / currentTheme / OX / OY / ROOM_W / ROOM_H / S
//  暴露（全局）：spawnParticles / spawnRing / spawnFloater / screenFlash / updateFx
// ============================================================
// v0.8 对象池：复用粒子/环/飘字/尘埃对象，减少每帧对象分配与 splice 移动
const FX_POOL = { particles: [], rings: [], floaters: [], motes: [] };
function fxAlloc(pool, make) {
  const o = pool.pop();
  if (o) return o;
  return make();
}
function fxMakeParticle() {
  return { x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0, size: 0, color: '#fff', kind: 'spark', rot: 0, spin: 0 };
}
function fxMakeRing() {
  return { x: 0, y: 0, r0: 0, r1: 0, color: '#fff', life: 0, maxLife: 0, width: 0 };
}
function fxMakeFloater() {
  return { x: 0, y: 0, text: '', color: '#ffffff', life: 0, maxLife: 0, big: false, vx: 0 };
}
function fxMakeMote() {
  return { x: 0, y: 0, vy: 0, vx: 0, life: 0, maxLife: 0, size: 0, color: '#fff' };
}
// 预热一小批，避免开局尖峰分配
for (let i = 0; i < 128; i++) FX_POOL.particles.push(fxMakeParticle());
for (let i = 0; i < 16; i++) FX_POOL.rings.push(fxMakeRing());
for (let i = 0; i < 16; i++) FX_POOL.floaters.push(fxMakeFloater());
for (let i = 0; i < 46; i++) FX_POOL.motes.push(fxMakeMote());

function spawnParticles(x, y, n, color, kind) {
  if (SIM_MODE) return;
  const pool = FX_POOL.particles, arr = G.particles;
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, sp = rand(28, kind === 'shard' ? 220 : 150);
    const life = rand(0.22, kind === 'ember' ? 0.8 : 0.58);
    const size = rand(1.5, kind === 'shard' ? 4 : 3);
    const rot = rand(0, 6.28), spin = rand(-8, 8);
    const p = fxAlloc(pool, fxMakeParticle);
    p.x = x; p.y = y; p.vx = Math.cos(a)*sp; p.vy = Math.sin(a)*sp - (kind === 'ember' ? 32 : 0);
    p.life = life; p.maxLife = life; p.size = size; p.color = color; p.kind = kind || 'spark';
    p.rot = rot; p.spin = spin;
    arr.push(p);
  }
}
function spawnRing(x, y, r, color, life, width) {
  if (SIM_MODE) return;
  const o = fxAlloc(FX_POOL.rings, fxMakeRing);
  o.x = x; o.y = y; o.r0 = r * 0.15; o.r1 = r; o.color = color;
  o.life = life || 0.4; o.maxLife = life || 0.4; o.width = width || 3;
  G.rings.push(o);
}
function spawnFloater(x, y, text, color, big) {
  if (SIM_MODE) return;
  const o = fxAlloc(FX_POOL.floaters, fxMakeFloater);
  const vx = rand(-12, 12);
  o.x = x; o.y = y - 8; o.text = text; o.color = color || '#ffffff';
  o.life = 0.75; o.maxLife = 0.75; o.big = !!big; o.vx = vx;
  G.floaters.push(o);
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
  // 原地压缩存活元素（保持顺序、无 splice），死亡对象回池
  const parts = G.particles, ppool = FX_POOL.particles;
  let pw = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= (p.kind === 'ember' ? 0.98 : 0.9); p.vy *= 0.9;
    if (p.kind === 'ember') p.vy -= 30 * dt;
    p.rot += p.spin * dt; p.life -= dt;
    if (p.life > 0) parts[pw++] = p; else ppool.push(p);
  }
  parts.length = pw;
  const rings = G.rings, rpool = FX_POOL.rings;
  let rw = 0;
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i]; r.life -= dt;
    if (r.life > 0) rings[rw++] = r; else rpool.push(r);
  }
  rings.length = rw;
  const flts = G.floaters, fpool = FX_POOL.floaters;
  let fw = 0;
  for (let i = 0; i < flts.length; i++) {
    const f = flts[i]; f.life -= dt; f.y -= 26 * dt; f.x += f.vx * dt;
    if (f.life > 0) flts[fw++] = f; else fpool.push(f);
  }
  flts.length = fw;
  // 环境尘埃
  if (G.motes.length < 46 && rnd() < dt * 22) {
    const m = fxAlloc(FX_POOL.motes, fxMakeMote);
    m.x = rand(OX, OX + ROOM_W*S); m.y = OY + ROOM_H*S; m.vy = rand(-9, -26); m.vx = rand(-6, 6);
    m.life = rand(3, 8); m.maxLife = 8; m.size = rand(0.6, 1.8); m.color = currentTheme().mote;
    G.motes.push(m);
  }
  const motes = G.motes, mpool = FX_POOL.motes;
  let mw = 0;
  for (let i = 0; i < motes.length; i++) {
    const m = motes[i]; m.x += m.vx*dt; m.y += m.vy*dt; m.life -= dt;
    if (m.life > 0) motes[mw++] = m; else mpool.push(m);
  }
  motes.length = mw;
}
