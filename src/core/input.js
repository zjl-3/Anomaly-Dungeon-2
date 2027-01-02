'use strict';
// ============================================================
//  输入系统
//  职责：键盘/鼠标/指针事件绑定、移动端虚拟摇杆与按钮、输入读取与冲刺/大招指令入队
//  依赖（全局）：G / CW / CH / JOY_RADIUS / INPUT_OVERRIDE / canvas / getCanvasPos /
//               cancelReward / cancelSpecialReward / togglePause / toggleCodex /
//               cycleClass / CLASS_LIST / selectClass / initAudio / startGame /
//               selectRewardCard / confirmReward / selectSpecialCard / startReplay /
//               buildCodex / returnToTitle / startDash / castUlt
//  暴露（全局）：keys / mouseX / mouseY / joyActive / joyTouchId / joyStartCanvas /
//               joyDX / joyDY / dashBtn / dashPress / dashRelease / ultBtn /
//               ultPress / ultRelease / endJoyPointer / readRawInput / getMoveInput /
//               queueDash / queueUlt / resolveLiveInput / applyResolvedInput / tryDash
// ============================================================
const keys = {};
let mouseX = CW / 2, mouseY = CH / 2;
let joyActive = false, joyTouchId = null, joyStartCanvas = { x: 0, y: 0 }, joyDX = 0, joyDY = 0;
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'escape' || k === 'p') {
    e.preventDefault();
    if (G.state === 'reward') { cancelReward(); return; }
    if (G.state === 'specialReward') { cancelSpecialReward(); return; }
    togglePause(); return;
  }
  if (k === '0' || k === 'backspace') {
    if (G.state === 'reward') { cancelReward(); return; }
    if (G.state === 'specialReward') { cancelSpecialReward(); return; }
  }
  keys[k] = true;
  if (k === 'c') { toggleCodex(); return; }
  if (G.state === 'title') {
    if (k === 'q' || k === 'arrowleft') cycleClass(-1);
    else if (k === 'e' || k === 'arrowright') cycleClass(1);
    else if (k >= '1' && k <= String(CLASS_LIST.length)) selectClass(parseInt(k) - 1);
  }
  if (e.key === ' ') {
    e.preventDefault();
    if (G.state === 'paused') { togglePause(); return; }
    if (G.state === 'title' || G.state === 'dead') { initAudio(); startGame(); return; }
    if (G.state === 'play') queueDash();
  }
  if (k === 'f' && G.state === 'play') { e.preventDefault(); queueUlt(); return; }
  if (G.state === 'reward' && e.key >= '1' && e.key <= '3') selectRewardCard(parseInt(e.key) - 1);
  if (G.state === 'reward' && (e.key === 'Enter' || k === 'f')) { e.preventDefault(); confirmReward(); }
  if (G.state === 'specialReward' && e.key >= '1' && e.key <= '3') selectSpecialCard(parseInt(e.key) - 1);
  if (G.state === 'dead' && k === 'r') { initAudio(); startGame(); }
  if (G.state === 'dead' && k === 't' && G.lastReplay && !G.replaying) { startReplay(G.lastReplay); }
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

canvas.addEventListener('pointerdown', (e) => {
  if (G.state === 'title') {
    e.preventDefault();
    const tpos = getCanvasPos(e.clientX, e.clientY);
    if (tpos.y >= 84 && tpos.y <= 216) {
      const idx = Math.round((tpos.x - CW / 2) / 92 + (CLASS_LIST.length - 1) / 2);
      if (idx >= 0 && idx < CLASS_LIST.length) selectClass(idx);
    } else if (tpos.x < CW * 0.16) cycleClass(-1);
    else if (tpos.x > CW * 0.84) cycleClass(1);
    else { initAudio(); startGame(); }
    return;
  }
  if (G.state === 'dead') { e.preventDefault(); initAudio(); startGame(); return; }
  if (G.state !== 'play') return;
  const pos = getCanvasPos(e.clientX, e.clientY);
  if (e.pointerType === 'mouse') {
    if (e.button === 0) { mouseX = pos.x; mouseY = pos.y; queueDash({ x: pos.x, y: pos.y }); }
    return;
  }
  if (pos.x < CW / 2) {
    if (joyTouchId === null) {
      joyTouchId = e.pointerId; joyStartCanvas = { x: pos.x, y: pos.y };
      joyActive = true; joyDX = 0; joyDY = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    }
  } else { queueDash(); e.preventDefault(); }
}, { passive: false });
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') { const p = getCanvasPos(e.clientX, e.clientY); mouseX = p.x; mouseY = p.y; return; }
  if (e.pointerId !== joyTouchId) return;
  const pos = getCanvasPos(e.clientX, e.clientY);
  const dx = pos.x - joyStartCanvas.x, dy = pos.y - joyStartCanvas.y, d = Math.hypot(dx, dy);
  if (d > 2) { const s = Math.min(d / JOY_RADIUS, 1); joyDX = dx / d * s; joyDY = dy / d * s; }
  else { joyDX = 0; joyDY = 0; }
}, { passive: false });
function endJoyPointer(e) { if (e.pointerId !== joyTouchId) return; joyTouchId = null; joyActive = false; joyDX = 0; joyDY = 0; }
canvas.addEventListener('pointerup', endJoyPointer);
canvas.addEventListener('pointercancel', endJoyPointer);
window.addEventListener('pointerup', endJoyPointer);
window.addEventListener('pointercancel', endJoyPointer);

const dashBtn = document.getElementById('dash-btn');
const dashPress = (e) => { e.preventDefault(); dashBtn.classList.add('active'); initAudio(); queueDash(); };
const dashRelease = (e) => { if (e) e.preventDefault(); dashBtn.classList.remove('active'); };
dashBtn.addEventListener('touchstart', dashPress, { passive: false });
dashBtn.addEventListener('touchend', dashRelease); dashBtn.addEventListener('touchcancel', dashRelease);
dashBtn.addEventListener('mousedown', dashPress); dashBtn.addEventListener('mouseup', dashRelease);
dashBtn.addEventListener('mouseleave', dashRelease);
const ultBtn = document.getElementById('ult-btn');
const ultPress = (e) => { e.preventDefault(); ultBtn.classList.add('active'); initAudio(); queueUlt(); };
const ultRelease = (e) => { if (e) e.preventDefault(); ultBtn.classList.remove('active'); };
ultBtn.addEventListener('touchstart', ultPress, { passive: false });
ultBtn.addEventListener('touchend', ultRelease); ultBtn.addEventListener('touchcancel', ultRelease);
ultBtn.addEventListener('mousedown', ultPress); ultBtn.addEventListener('mouseup', ultRelease);
ultBtn.addEventListener('mouseleave', ultRelease);
document.getElementById('codex-btn').addEventListener('click', (e) => { e.preventDefault(); toggleCodex(); });
document.getElementById('codex-close').addEventListener('click', (e) => { e.preventDefault(); toggleCodex(true); });
document.getElementById('menu-btn').addEventListener('click', (e) => { e.preventDefault(); togglePause(); });
document.getElementById('reward-cancel').addEventListener('click', (e) => { e.preventDefault(); cancelReward(); });
document.getElementById('reward-confirm').addEventListener('click', (e) => { e.preventDefault(); confirmReward(); });
document.getElementById('special-cancel').addEventListener('click', (e) => { e.preventDefault(); cancelSpecialReward(); });
document.getElementById('pause-resume').addEventListener('click', (e) => { e.preventDefault(); togglePause(); });
document.getElementById('pause-restart').addEventListener('click', (e) => { e.preventDefault(); startGame(); });
document.getElementById('pause-title').addEventListener('click', (e) => { e.preventDefault(); returnToTitle(); });
document.getElementById('pause-codex').addEventListener('click', (e) => { e.preventDefault(); toggleCodex(true); buildCodex(); document.getElementById('codex-overlay').classList.add('show'); });
document.getElementById('dead-restart').addEventListener('click', (e) => { e.preventDefault(); initAudio(); startGame(); });
document.getElementById('dead-title').addEventListener('click', (e) => { e.preventDefault(); returnToTitle(); });

function readRawInput() {
  if (joyActive && (Math.abs(joyDX) > 0.01 || Math.abs(joyDY) > 0.01)) return { mx: joyDX, my: joyDY };
  let mx = 0, my = 0;
  if (keys['a'] || keys['arrowleft']) mx -= 1;
  if (keys['d'] || keys['arrowright']) mx += 1;
  if (keys['w'] || keys['arrowup']) my -= 1;
  if (keys['s'] || keys['arrowdown']) my += 1;
  const len = Math.hypot(mx, my);
  if (len > 0) { mx /= len; my /= len; }
  return { mx, my };
}
function getMoveInput() {
  if (INPUT_OVERRIDE) return { mx: INPUT_OVERRIDE.mx || 0, my: INPUT_OVERRIDE.my || 0 };
  return readRawInput();
}
// 冲刺不立刻执行，而是挂到下一个固定帧，保证回放/模拟与实时输入逐帧一致
function queueDash(pt) {
  if (G.replaying) return;
  G.dashQueued = true;
  G.dashPoint = pt || null;
}
function queueUlt() {
  if (G.replaying) return;
  G.ultQueued = true;
}
// 冲刺/大招输入缓冲窗口：9 个固定帧 = 150ms（@60Hz），按 G.simStep 帧计数判定，确定性、不依赖真实时间
const INPUT_BUFFER_FRAMES = 9;
function resolveLiveInput() {
  const { mx, my } = readRawInput();
  const p = G.player;
  let dash = null, ult = false;
  // 大招：不可用瞬间按下先入缓冲，窗口内满足 ultReady()（充能/次数/冷却）才释放，不绕过原校验
  if (G.ultQueued) { G.ultQueued = false; G.ultBufFrame = G.simStep; }
  if (G.ultBufFrame >= 0) {
    if (G.simStep - G.ultBufFrame >= INPUT_BUFFER_FRAMES) G.ultBufFrame = -1;
    else if (G.state === 'play' && ultReady()) { ult = true; G.ultBufFrame = -1; }
  }
  // 冲刺：按下瞬间冻结方向/冲刺点入缓冲，dashCharges/dashTimer 条件满足时自动释放
  if (G.dashQueued) {
    G.dashQueued = false;
    if (G.state === 'play' && p) {
      let dx = mx, dy = my;
      if (G.dashPoint) {
        dx = G.dashPoint.x - p.x; dy = G.dashPoint.y - p.y;
        if (Math.hypot(dx, dy) < 10) { dx = p.facing.x; dy = p.facing.y; }
      } else if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
        dx = p.facing.x; dy = p.facing.y;
      }
      const len = Math.hypot(dx, dy) || 1;
      G.dashBufDx = dx / len; G.dashBufDy = dy / len;
      G.dashBufFrame = G.simStep;
    }
    G.dashPoint = null;
  }
  if (G.dashBufFrame >= 0) {
    if (G.simStep - G.dashBufFrame >= INPUT_BUFFER_FRAMES) G.dashBufFrame = -1;
    else if (G.state === 'play' && p && p.dashCharges > 0 && p.dashTimer <= 0) {
      dash = [G.dashBufDx, G.dashBufDy];
      G.dashBufFrame = -1;
    }
  }
  return { mx, my, dash, ult };
}
function applyResolvedInput(inp) {
  INPUT_OVERRIDE = { mx: inp.mx, my: inp.my };
  if (inp.dash) {
    const p = G.player;
    if (G.state === 'play' && p && p.dashCharges > 0 && p.dashTimer <= 0) startDash(inp.dash[0], inp.dash[1]);
  }
  if (inp.ult) castUlt();
}
function tryDash() {   // 兼容旧调用：立即按当前输入冲刺（仅调试/自动测试用）
  if (G.state !== 'play' || !G.player) return;
  const p = G.player;
  if (p.dashCharges <= 0 || p.dashTimer > 0) return;
  const { mx, my } = getMoveInput();
  if (Math.abs(mx) < 0.01 && Math.abs(my) < 0.01) startDash(p.facing.x, p.facing.y);
  else startDash(mx, my);
}
