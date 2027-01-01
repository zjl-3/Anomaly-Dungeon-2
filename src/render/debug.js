'use strict';
// ============================================================
//  调试覆盖层 —— 借鉴 emberdeep 的 debug 模式与测试机器人文化
//  用法：游戏地址追加 ?debug=1 后显示实时状态面板。
//  职责：只读快照（FPS / 房间 / 实体计数 / 种子 / 最近异常），便于查找问题。
//  约定：不写入 G、不触碰 rnd() 随机流、不干扰主循环；独立 RAF 驱动。
//  暴露：DebugPanel.tick()（由本文件内的独立渲染循环调用）
// ============================================================
const DebugPanel = (() => {
  const enabled = (typeof location !== 'undefined') && location.search.indexOf('debug') >= 0;
  let el = null;
  let lastError = null;
  let frames = 0, fpsT = performance.now(), fps = 0;
  let rafStarted = false;

  // 捕获全局异常，显示在面板上（配合主循环的 handleStepError 自愈日志）
  window.addEventListener('error', (ev) => { lastError = ev.message; });
  window.addEventListener('unhandledrejection', (ev) => { lastError = 'Promise: ' + ev.reason; });

  function tick() {
    if (!enabled) return;
    frames++;
    const now = performance.now();
    if (now - fpsT >= 500) { fps = Math.round(frames * 1000 / (now - fpsT)); frames = 0; fpsT = now; }
    if (!el) {
      el = document.createElement('pre');
      el.id = 'debug-panel';
      el.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:9999;margin:0;'
        + 'font:10px/1.5 monospace;color:#9f9;background:rgba(0,0,0,.55);'
        + 'padding:4px 6px;pointer-events:none;white-space:pre;';
      document.body.appendChild(el);
    }
    const alive = (G.enemies || []).filter(e => e && !e.dead).length;
    el.textContent = [
      'FPS ' + fps + '   state ' + G.state + '   room ' + G.room + '   seed ' + getSeed(),
      'enemies ' + alive + '   bullets ' + G.bullets.length + '   fx ' + G.fx.length,
      'hp ' + (G.player ? G.player.hp : '-') + '/' + (G.player ? G.player.maxHp : '-') +
        '   sim ' + (SIM_MODE ? 'on' : 'off') + '   cls ' + G.classId,
      lastError ? ('LAST-ERR: ' + lastError) : '',
    ].filter(Boolean).join('\n');
  }

  function start() {
    if (!enabled || rafStarted) return;
    rafStarted = true;
    (function dbgLoop() {
      try { tick(); } catch (e) { /* 面板异常绝不影响游戏 */ }
      requestAnimationFrame(dbgLoop);
    })();
  }
  return { tick, start, get enabled() { return enabled; } };
})();
DebugPanel.start();
