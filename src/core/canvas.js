'use strict';
// ============================================================
//  画布
//  职责：获取画布元素、设置超采样尺寸、坐标换算（含竖屏旋转映射）
//  依赖（全局）：CW / CH / SS（constants.js）、document / window
//  暴露（全局）：canvas, ctx, isPortrait, getCanvasPos
//  注意：依赖 DOM 中 id='c' 的 <canvas> 元素，本文件需在 body 底部加载
// ============================================================
// ============================================================
//  画布
// ============================================================
const canvas = document.getElementById('c');
canvas.width = CW * SS; canvas.height = CH * SS;
const ctx = canvas.getContext('2d');
ctx.scale(SS, SS); ctx.imageSmoothingEnabled = false;
function isPortrait() { return window.matchMedia('(orientation: portrait)').matches; }
function getCanvasPos(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (!isPortrait()) return { x: (clientX - rect.left) * (CW / rect.width), y: (clientY - rect.top) * (CH / rect.height) };
  const vx = clientX - rect.left, vy = clientY - rect.top;
  return { x: vy * (CW / rect.height), y: (rect.width - vx) * (CH / rect.width) };
}
