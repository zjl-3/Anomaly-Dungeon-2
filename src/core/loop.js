'use strict';
// ============================================================
//  主循环（loop）
//  职责：fixedStep 固定 60Hz 逻辑步（输入采样/录制/回放喂入）与 requestAnimationFrame 主循环、帧异常兜底
//  依赖（全局）：G / REPLAY / BOT_LIVE / SIM_MODE / FIXED_DT / INPUT_OVERRIDE / botThink / resolveLiveInput / readRawInput / applyReplayEvent / startDash / castUlt / applyResolvedInput / update / render / syncUI / showToast（update/render/syncUI 等定义于其它模块）
//  暴露（全局）：fixedStep / lastTime / frameErrors / acc / handleStepError / loop（并在文件末尾顶层执行 requestAnimationFrame(loop)）
// ============================================================
function fixedStep() {
  // ---- 回放：逐帧喂回录制输入与事件 ----
  if (G.replaying && REPLAY) {
    const rec = REPLAY.rec;
    while (REPLAY.ev < rec.events.length && rec.events[REPLAY.ev].step === REPLAY.idx) {
      applyReplayEvent(rec.events[REPLAY.ev]); REPLAY.ev++;
    }
    const inp = rec.inputs[REPLAY.idx];
    if (inp) {
      INPUT_OVERRIDE = { mx: inp[0], my: inp[1] };
      if (inp[2] || inp[3]) {
        const p = G.player;
        if (G.state === 'play' && p && p.dashCharges > 0 && p.dashTimer <= 0) startDash(inp[2], inp[3]);
      }
      if (inp[4]) castUlt();
    }
    update(FIXED_DT);
    REPLAY.idx++;
    if (REPLAY.idx >= rec.inputs.length) {
      G.replaying = false; REPLAY = null; INPUT_OVERRIDE = null;
      if (G.state === 'play') showToast('回放结束');
    }
    return;
  }
  // ---- 实时：采样输入 → 记录 → 应用 ----
  let inp = { mx: 0, my: 0, dash: null, ult: false };
  if (BOT_LIVE) { const b = botThink(); inp = { mx: b.mx, my: b.my, dash: b.dash, ult: !!b.ult }; }
  else if (G.state === 'play' || G.state === 'bossIntro') inp = resolveLiveInput();
  else { G.dashQueued = false; G.ultQueued = false; G.dashPoint = null; const mv = readRawInput(); inp = { mx: mv.mx, my: mv.my, dash: null, ult: false }; }
  // 输入量化后再同时用于“记录”和“当帧执行”，避免浮点尾差导致回放逐渐漂移
  const qx = Math.round(inp.mx * 1e3) / 1e3, qy = Math.round(inp.my * 1e3) / 1e3;
  const qd = inp.dash ? [Math.round(inp.dash[0] * 1e3) / 1e3, Math.round(inp.dash[1] * 1e3) / 1e3] : null;
  if (G.rec && !SIM_MODE && G.state !== 'dead') {
    G.rec.inputs.push([qx, qy, qd ? qd[0] : 0, qd ? qd[1] : 0, inp.ult ? 1 : 0]);
  }
  applyResolvedInput({ mx: qx, my: qy, dash: qd, ult: inp.ult });
  update(FIXED_DT);
  G.simStep++;
}
// ============================================================
//  主循环：固定 60Hz 逻辑步 + 独立渲染
// ============================================================
let lastTime = performance.now();
let frameErrors = 0;
let acc = 0;
function handleStepError(err) {
  frameErrors++;
  console.error('[异象地牢] 更新异常', err);
  try {
    G.enemies = G.enemies.filter(e => e && isFinite(e.x) && isFinite(e.y) && isFinite(e.hp));
    G.bullets = G.bullets.filter(b => b && isFinite(b.x) && isFinite(b.y));
    if (frameErrors === 1) showToast('已自动修复一次游戏异常');
    if (frameErrors >= 5) {
      G.state = 'paused';
      document.getElementById('pause-stat').textContent = '游戏出现异常，建议重新开始';
      document.getElementById('pause-overlay').classList.add('show');
      frameErrors = 0;
    }
  } catch (e2) {}
}
function loop(t) {
  const dtReal = Math.min((t - lastTime) / 1000, 0.25);
  lastTime = t;
  // 任何一帧异常都不能让主循环停止，否则画面会永久冻结
  try {
    if (!SIM_MODE) {
      acc += dtReal;
      let n = 0;
      while (acc >= FIXED_DT && n < 6) {
        try { fixedStep(); } catch (err) { handleStepError(err); }
        acc -= FIXED_DT; n++;
      }
      if (n >= 6) acc = 0; // 掉帧过久时丢弃积压，避免螺旋追赶
      try { render(); syncUI(); } catch (err) { console.error('[异象地牢] 渲染异常', err); }
    }
  } finally { requestAnimationFrame(loop); }
}
requestAnimationFrame(loop);
