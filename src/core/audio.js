'use strict';
// ============================================================
//  音频系统
//  职责：AudioContext 初始化、背景音乐循环与音效播放
//  依赖（全局）：SIM_MODE / window
//  暴露（全局）：audioCtx / musicTimer / musicStep / MUSIC_NOTES /
//               initAudio / startMusic / playNote / sfx
// ============================================================
let audioCtx = null, musicTimer = null, musicStep = 0;
const MUSIC_NOTES = [261.63,0,329.63,0,392.00,0,329.63,0, 220.00,0,261.63,0,329.63,0,0,0,
                     196.00,0,246.94,0,293.66,0,246.94,0, 174.61,0,220.00,0,261.63,0,0,0];
function initAudio() {
  if (SIM_MODE) return;
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); startMusic(); } catch (e) {}
}
function startMusic() {
  if (musicTimer) return;
  musicTimer = setInterval(() => {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const f = MUSIC_NOTES[musicStep % MUSIC_NOTES.length];
    if (f > 0) playNote(f, 0.26, 'triangle', 0.035);
    musicStep++;
  }, 260);
}
function playNote(freq, duration, type, volume, slide) {
  if (!audioCtx) return;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type || 'square'; o.frequency.setValueAtTime(freq, audioCtx.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), audioCtx.currentTime + duration);
  g.gain.setValueAtTime(volume || 0.05, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(audioCtx.currentTime); o.stop(audioCtx.currentTime + duration);
}
function sfx(kind) {
  if (SIM_MODE || !audioCtx || audioCtx.state !== 'running') return;
  switch (kind) {
    case 'dash': playNote(520, 0.12, 'sawtooth', 0.035, 2.2); break;
    case 'hit': playNote(180, 0.09, 'square', 0.04, 0.5); break;
    case 'kill': playNote(340, 0.13, 'triangle', 0.045, 1.8); break;
    case 'boom': playNote(90, 0.28, 'sawtooth', 0.06, 0.35); break;
    case 'hurt': playNote(140, 0.24, 'square', 0.06, 0.4); break;
    case 'synergy': playNote(660, 0.16, 'triangle', 0.06, 1.5); setTimeout(() => playNote(990, 0.24, 'triangle', 0.05), 110); break;
    case 'boss': playNote(70, 0.7, 'sawtooth', 0.07, 0.6); break;
    case 'heart': playNote(52, 0.22, 'sine', 0.075, 0.45); setTimeout(() => playNote(46, 0.18, 'sine', 0.055, 0.45), 140); break;
    case 'level': playNote(440, 0.2, 'triangle', 0.05, 2); break;
  }
}
