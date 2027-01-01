'use strict';
// ============================================================
//  种子随机与通用工具函数
//  职责：mulberry32 种子随机数、数学/颜色工具，保证「同种子 + 同输入 = 同结果」
//  依赖（全局）：offCanvas（美术层，rgba() 转换非 # 颜色时使用）、Date / Math
//  暴露（全局）：RNG_STATE, RNG_SEED, setSeed, rnd, getSeed, rand, randInt, pick, dist, clamp, lerp, hexToRgb, COLOR_CACHE, rgba, shade, seeded
// ============================================================
// ---- 种子随机数：所有玩法随机都走这里，保证「同种子 + 同输入 = 同结果」----
// mulberry32：32 位状态，速度快、分布够用；不使用 Math.random
let RNG_STATE = 0x9e3779b9, RNG_SEED = 1;
function setSeed(seed) {
  RNG_SEED = (Number(seed) >>> 0) || 1;
  RNG_STATE = RNG_SEED;
}
function rnd() {
  RNG_STATE = (RNG_STATE + 0x6D2B79F5) >>> 0;
  let t = RNG_STATE;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function getSeed() { return RNG_SEED; }
setSeed((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);

const rand = (a, b) => a + rnd() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[randInt(0, arr.length - 1)];
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function hexToRgb(hex) {
  hex = hex.replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const r = parseInt(hex.slice(0,2),16), g = parseInt(hex.slice(2,4),16), b = parseInt(hex.slice(4,6),16);
  return { r: isNaN(r)?255:r, g: isNaN(g)?255:g, b: isNaN(b)?255:b };
}
const COLOR_CACHE = {};
function rgba(col, a) {
  if (!col || typeof col !== 'string') return `rgba(255,255,255,${a})`;
  let hex = col;
  if (hex[0] !== '#') {
    if (COLOR_CACHE[hex]) hex = COLOR_CACHE[hex];
    else {
      try { const g = offCanvas(1,1).getContext('2d'); g.fillStyle = hex; hex = g.fillStyle; } catch (e) { hex = '#ffffff'; }
      COLOR_CACHE[col] = hex;
    }
  }
  if (hex[0] === '#') { const c = hexToRgb(hex); return `rgba(${c.r},${c.g},${c.b},${a})`; }
  if (hex.indexOf('rgb') === 0) { const p = hex.match(/[\d.]+/g) || [255,255,255]; return `rgba(${p[0]},${p[1]},${p[2]},${a})`; }
  return `rgba(255,255,255,${a})`;
}
function shade(hex, f) {
  const c = hexToRgb(hex);
  return `rgb(${clamp(Math.round(c.r * f),0,255)},${clamp(Math.round(c.g * f),0,255)},${clamp(Math.round(c.b * f),0,255)})`;
}
// 自原文件美术层区块（约 1380 行）搬入：局部种子随机发生器工厂
function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
