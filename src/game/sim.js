'use strict';
// ============================================================
//  模拟与回放（sim）
//  职责：输入录制/回放、自动玩家 bot 寻路决策、批量模拟采集，并暴露 window.AnomalySim 测试入口
//  依赖（全局）：G / CLASS_LIST / selectClass / startGame / showToast / applyRewards / cancelReward / selectSpecialCard / cancelSpecialReward / INPUT_OVERRIDE / startDash / castUlt / FIXED_DT / botThink / resolveLiveInput / readRawInput / SIM_MODE / applyResolvedInput / circleHitsWall / clamp / OX / OY / S / ROOM_W / ROOM_H / dist / getDashDistance / ultReady / AL / ANOMALIES / SYNERGIES / CLASS_SYNERGIES / CLASS_RULES / doReplace / checkSynergies / finishSpecialReward / returnToTitle / setSeed / fixedStep（定义于 core/loop.js）
//  暴露（全局）：REPLAY / BOT_LIVE / applyReplayEvent / startReplay / BOT_DIRS / botLOS / BOT_NAV / botCell / botBFS / botWalkClear / botThink / botRewardScore / botPickReward / botPickSpecial / simRunOne / simRunBatch / window.AnomalySim
// ============================================================
// ============================================================
//  固定步长 / 输入录制 / 回放
// ============================================================
let REPLAY = null;   // {rec, idx, ev}
let BOT_LIVE = false; // 仅测试用：实时帧里用 bot 输入，便于录制/回放一致性校验
function applyReplayEvent(ev) {
  if (ev.kind === 'reward') { if (G.state === 'reward') { G.rewardSelected = (ev.val || []).slice(); applyRewards(); } }
  else if (ev.kind === 'cancelReward') { if (G.state === 'reward') cancelReward(); }
  else if (ev.kind === 'special') { if (G.state === 'specialReward') selectSpecialCard(ev.val); }
  else if (ev.kind === 'cancelSpecial') { if (G.state === 'specialReward') cancelSpecialReward(); }
}
function startReplay(rec) {
  if (!rec || !rec.inputs) return;
  const ci = CLASS_LIST.indexOf(rec.cls);
  if (ci >= 0) selectClass(ci);
  G.lastReplay = rec;
  startGame(rec.seed, true);
  REPLAY = { rec, idx: 0, ev: 0 };
  G.replaying = true;
  acc = 0;
  showToast('回放中 · 同种子同输入');
}
// ============================================================
//  批量模拟：自动玩家（bot）+ 结果采集
// ============================================================
const BOT_DIRS = [[1,0],[0.7071,0.7071],[0,1],[-0.7071,0.7071],[-1,0],[-0.7071,-0.7071],[0,-1],[0.7071,-0.7071]];
// 冲刺直线路径是否被墙/箱子挡住（末端 25% 不检查，避免贴墙目标被误判）
function botLOS(x1, y1, x2, y2) {
  const d = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.ceil(d / 10));
  const end = Math.floor(n * 0.78);
  for (let i = 1; i <= end; i++) {
    const t = i / n;
    if (circleHitsWall(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 4)) return false;
  }
  return true;
}
// ---- 模拟 bot 专用：网格 BFS 绕障（20×10，四邻接；只走空格，不走墙/可破坏箱）----
const BOT_NAV = { path: null, ref: null, tick: 0 };
function botCell(x, y) {
  return [clamp(Math.floor((x - OX) / S), 0, ROOM_W - 1), clamp(Math.floor((y - OY) / S), 0, ROOM_H - 1)];
}
function botBFS(sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  if (G.grid[sy][sx] !== 0 || G.grid[ty][tx] !== 0) return null;
  const W = ROOM_W, H = ROOM_H;
  const prev = new Int16Array(W * H).fill(-1);
  const q = new Int16Array(W * H);
  let qh = 0, qt = 0;
  const start = sy * W + sx, goal = ty * W + tx;
  prev[start] = start; q[qt++] = start;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let found = false;
  while (qh < qt) {
    const cur = q[qh++];
    if (cur === goal) { found = true; break; }
    const cx = cur % W, cy = (cur / W) | 0;
    for (let k = 0; k < 4; k++) {
      const nx = cx + dirs[k][0], ny = cy + dirs[k][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (G.grid[ny][nx] !== 0) continue;
      const nk = ny * W + nx;
      if (prev[nk] !== -1) continue;
      prev[nk] = cur; q[qt++] = nk;
    }
  }
  if (!found) return null;
  const path = [];
  let cur = goal, guard = 0;
  while (cur !== start && guard++ < W * H) {
    const cx = cur % W, cy = (cur / W) | 0;
    path.push({ x: OX + cx * S + S / 2, y: OY + cy * S + S / 2 });
    cur = prev[cur];
  }
  path.reverse();
  return path;
}
// 直线移动是否全程可走（按玩家半径采样；用于判断能否直接接近 / 选最远可见路点）
function botWalkClear(x1, y1, x2, y2, r) {
  const d = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.ceil(d / 8));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (circleHitsWall(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, r)) return false;
  }
  return true;
}
function botThink() {
  const p = G.player;
  if (!p) return { mx: 0, my: 0, dash: null };
  const enemies = G.enemies.filter(e => !e.isAlly && !e.hidden && !e.buried);
  let target = null, best = 1e9, targetLOS = false;
  for (const e of enemies) {
    const los = botLOS(p.x, p.y, e.x, e.y);
    let d = dist(p.x, p.y, e.x, e.y) - (e.isBoss ? 26 : 0) + (e.invuln ? 90 : 0) + (los ? 0 : 38);
    if (d < best) { best = d; target = e; targetLOS = los; }
  }
  let dx = 0, dy = 0, followMode = false;
  if (target) {
    // 视线被墙/箱挡住时：用 BFS 路径绕过去，而不是在角落绕圈
    BOT_NAV.tick = (BOT_NAV.tick || 0) + 1;
    if (BOT_NAV.ref !== target || !BOT_NAV.path || BOT_NAV.tick % 4 === 1) {
      const sc = botCell(p.x, p.y), tc = botCell(target.x, target.y);
      BOT_NAV.path = botBFS(sc[0], sc[1], tc[0], tc[1]);
      BOT_NAV.ref = target;
    }
    const direct = botWalkClear(p.x, p.y, target.x, target.y, p.r + 1);
    let wp = null;
    if (!direct && BOT_NAV.path && BOT_NAV.path.length) {
      while (BOT_NAV.path.length > 1 && dist(p.x, p.y, BOT_NAV.path[0].x, BOT_NAV.path[0].y) < 15) BOT_NAV.path.shift();
      // 取最远一个「可直线走过去」的路点，减少格子折线摆动
      let pick = 0;
      const lim = Math.min(BOT_NAV.path.length, 5);
      for (let k = 0; k < lim; k++) {
        const w = BOT_NAV.path[k];
        if (botWalkClear(p.x, p.y, w.x, w.y, p.r + 1)) pick = k; else break;
      }
      if (pick > 0) BOT_NAV.path.splice(0, pick);
      const w0 = BOT_NAV.path[0];
      if (w0 && dist(p.x, p.y, w0.x, w0.y) >= 2) wp = w0;
    }
    if (wp) {
      const wd = Math.hypot(wp.x - p.x, wp.y - p.y) || 1;
      dx = (wp.x - p.x) / wd * 1.25; dy = (wp.y - p.y) / wd * 1.25;
      followMode = true;
    } else {
      const tx = target.x - p.x, ty = target.y - p.y, d = Math.hypot(tx, ty) || 1;
      const rx = tx / d, ry = ty / d, txo = -ry, tyo = rx; // 顺时针环绕
      const safe = Math.max(24, getDashDistance() - (target.r + p.r + 14));
      let wr = 0, wt = 1;
      if (d > safe * 1.08) wr = 0.9;            // 远了：靠近
      else if (d < 38) wr = -1.1;               // 太近：后撤
      else if (d > safe) wr = 0.15;
      dx += rx * wr + txo * wt; dy += ry * wr + tyo * wt;
    }
  } else {
    BOT_NAV.path = null;
    dx += (OX + ROOM_W * S / 2 - p.x) / 120; dy += (OY + ROOM_H * S / 2 - p.y) / 120;
  }
  let thx = 0, thy = 0, panic = false;
  // 躲敌弹（含 0.25 秒轨迹预判 + 垂直闪避）
  for (const b of G.bullets) {
    if (b.fromPlayer) continue;
    const vx0 = b.vx || 0, vy0 = b.vy || 0, v2 = vx0 * vx0 + vy0 * vy0 || 1;
    // 未来 0.25 秒内与玩家最近距离
    const tImp = ((p.x - b.x) * vx0 + (p.y - b.y) * vy0) / v2;
    const t = Math.max(0, Math.min(0.28, tImp));
    const cx = b.x + vx0 * t, cy = b.y + vy0 * t;
    let bx = p.x - cx, by = p.y - cy, bd = Math.hypot(bx, by) || 1;
    if (bd < 62) {
      if (bd < 20 && t < 0.10) panic = true;
      const w = (62 - bd) / 62 * 3.0;
      thx += bx / bd * w; thy += by / bd * w;
      // 垂直于弹道方向闪避
      const bv = Math.sqrt(v2);
      const nx = -vy0 / bv, ny = vx0 / bv;
      const side = (bx * nx + by * ny) >= 0 ? 1 : -1;
      thx += nx * side * w * 0.8; thy += ny * side * w * 0.8;
    }
  }
  // 躲危险区（熔岩 / 火 / 黑洞 / 符阵等）
  for (const h of G.hazards) {
    if (h.r == null) continue;
    const hd = dist(p.x, p.y, h.x, h.y);
    const safeR = h.r + (h.type === 'blackhole' ? 30 : 18);
    if (hd < safeR) { const w = (safeR - hd) / safeR * 2.6; thx += (p.x - h.x) / (hd || 1) * w; thy += (p.y - h.y) / (hd || 1) * w; }
  }
  // 躲其它敌人贴身
  for (const e of enemies) {
    if (e === target) continue;
    const ed = dist(p.x, p.y, e.x, e.y), rad = e.r + 24;
    if (ed < rad) { const w = (rad - ed) / rad * 1.3; thx += (p.x - e.x) / (ed || 1) * w; thy += (p.y - e.y) / (ed || 1) * w; }
  }
  let vx = dx + thx, vy = dy + thy;
  let vl = Math.hypot(vx, vy);
  if (vl > 1) { vx /= vl; vy /= vl; vl = 1; }
  if (vl < 0.12 && target) { const tx = target.x - p.x, ty = target.y - p.y, d = Math.hypot(tx, ty) || 1; vx = tx / d; vy = ty / d; }
  // 撞墙规避：8 方向打分选最接近意图且不撞墙的方向
  if (circleHitsWall(p.x + vx * 15, p.y + vy * 15, p.r)) {
    let bs = -1e9, bx = vx, by = vy;
    for (const [ax, ay] of BOT_DIRS) {
      if (circleHitsWall(p.x + ax * 17, p.y + ay * 17, p.r)) continue;
      const sc = ax * vx + ay * vy + (ax * thx + ay * thy) * 0.6;
      if (sc > bs) { bs = sc; bx = ax; by = ay; }
    }
    vx = bx; vy = by;
  }
  let dash = null;
  // 紧急情况：用冲刺无敌帧穿过弹幕
  if (panic && p.dashTimer <= 0 && p.dashCharges > 0) {
    if (target && targetLOS) { const tx = target.x - p.x, ty = target.y - p.y, d = Math.hypot(tx, ty) || 1; dash = [tx / d, ty / d]; }
    else { const l = Math.hypot(vx, vy) || 1; dash = [vx / l, vy / l]; }
  }
  if (!dash && target && targetLOS && !target.invuln && p.dashTimer <= 0 && p.dashCharges > 0) {
    const tx = target.x - p.x, ty = target.y - p.y, d = Math.hypot(tx, ty) || 1;
    // 关键：冲刺要有「穿过目标」的余量，避免结束时停在 Boss/怪物身上吃接触伤害
    const safeD = getDashDistance() - (target.r + p.r + 14);
    if (d <= Math.max(22, safeD) && d > 3) dash = [tx / d, ty / d];
  }
  // 大招：能量满、次数/冷却允许时，有可打目标或低血/多敌时释放（纯确定性）
  let useUlt = false;
  if (ultReady()) {
    const liveEnemies = G.enemies.filter(e => !e.isAlly && !e.hidden && !e.buried).length;
    if (target && !target.invuln) useUlt = true;
    else if (p.hp <= 2 || liveEnemies >= 3) useUlt = true;
  }
  // 反转异象会让 updatePlayer 把移动输入取反：bot 提前取反，避免永远走反方向卡在角落
  if (AL('reverse')) { vx = -vx; vy = -vy; }
  return { mx: vx, my: vy, dash, ult: useUlt };
}
function botRewardScore(id) {
  const a = ANOMALIES[id]; if (!a) return -1e9;
  const cur = G.anomalyLevels[id] || 0;
  let score = cur === 0 ? 9 : 7;
  let newSyn = 0;
  for (const s of SYNERGIES) {
    if (!s.requires.includes(id) || G.synergies.includes(s.id)) continue;
    if (s.requires.every(r => r === id || G.anomalies.includes(r))) newSyn++;
  }
  score += newSyn * 65;
  if (cur === 0 && CLASS_SYNERGIES.some(s => s.cls === G.classId && s.req === id)) score += 22;
  score += (a.tier === 2 ? 16 : a.tier === 1 ? 8 : 3) * (cur === 0 ? 1 : 0.4);
  const rule = CLASS_RULES[G.classId] || {};
  if ((rule.favored || []).includes(a.school)) score += 4;
  const same = G.anomalies.filter(o => ANOMALIES[o].school === a.school).length;
  score += Math.min(6, same * 1.2);
  if (id === 'glass' && cur === 0) score -= 8; // bot 操作有限，少选 1 血玻璃
  return score;
}
function botPickReward() {
  let best = 0, bs = -1e9;
  for (let i = 0; i < G.rewardChoices.length; i++) {
    const sc = botRewardScore(G.rewardChoices[i]);
    if (sc > bs) { bs = sc; best = i; }
  }
  G.rewardSelected = [best];
  applyRewards();
}
function botPickSpecial() {
  const choices = G.specialChoices || [];
  if (!choices.length) { finishSpecialReward(); return; }
  const pref = ['ally','guard','tank','charge','arcanum','frostbite','weave','bloodrite','global'];
  let best = 0, bs = -1e9;
  for (let i = 0; i < choices.length; i++) {
    const c = choices[i], pi = pref.indexOf(c.id);
    let sc = c.kind === 'upgrade' ? 60 : c.kind === 'new' ? 40 : 20;
    sc += (pref.length - pi);
    if (c.id === 'global') sc -= 30;
    if (sc > bs) { bs = sc; best = i; }
  }
  const c = choices[best];
  if (c.kind === 'replace') {
    const old = G.specials.slice().sort((a, b) => pref.indexOf(b) - pref.indexOf(a))[0];
    doReplace(c.id, old); checkSynergies(true); finishSpecialReward();
  } else {
    selectSpecialCard(best);
  }
}
function simRunOne(opts) {
  opts = opts || {};
  const classId = opts.classId || CLASS_LIST[0];
  const seed = (opts.seed === undefined ? 1 : opts.seed) >>> 0;
  const maxRoom = opts.maxRoom || 30;
  const maxSec = opts.maxSec || 1500;
  const prevSim = SIM_MODE;
  SIM_MODE = true; REPLAY = null; G.replaying = false; G.lastReplay = null; INPUT_OVERRIDE = null;
  G.classIndex = Math.max(0, CLASS_LIST.indexOf(classId)); G.classId = classId;
  startGame(seed);
  let steps = 0, guard = 0;
  const maxSteps = Math.round(maxSec * 60);
  while (G.state !== 'dead' && G.room <= maxRoom && steps < maxSteps) {
    if (G.state === 'reward') botPickReward();
    else if (G.state === 'specialReward') botPickSpecial();
    if (G.state === 'dead' || G.room > maxRoom) break;
    const inp = botThink();
    INPUT_OVERRIDE = { mx: inp.mx, my: inp.my };
    if (inp.dash && G.state === 'play' && G.player && G.player.dashCharges > 0 && G.player.dashTimer <= 0) startDash(inp.dash[0], inp.dash[1]);
    if (inp.ult) castUlt();
    update(FIXED_DT);
    steps++;
    if (G.state === 'play' && !(G.enemies || []).some(e => !e.isAlly) && G.clearTimer > 4) break; // 异常保护
  }
  const completed = G.room > maxRoom && G.state !== 'dead';
  const dmgTotal = Math.max(1, G.stats.dmgDealt);
  const res = {
    classId, seed, completed, dead: G.state === 'dead',
    reachedRoom: Math.min(G.room, maxRoom), roomsCleared: Math.min(Math.max(0, G.room - 1), maxRoom),
    deathRoom: G.state === 'dead' ? G.room : null,
    steps, gameSec: +(steps / 60).toFixed(1),
    timeMin: +(steps / 3600).toFixed(2),
    timedOut: steps >= maxSteps && G.state !== 'dead' && G.room <= maxRoom,
    kills: G.kills, classLevel: G.classLevel, maxHp: G.player ? G.player.maxHp : 0,
    anomalies: G.anomalies.length, synergyCount: G.synergies.length, specials: G.specials.length, curses: G.curses.length,
    anomalyList: G.anomalies.slice(), synergyList: G.synergies.slice(),
    dmgDealt: G.stats.dmgDealt, dmgTaken: G.stats.dmgTaken,
    dmgBy: Object.assign({}, G.dmgBy),
    dashCount: G.dashStats.count, dashMiss: G.dashStats.miss || 0,
    ultCasts: G.ultCasts || 0, ultByClass: Object.assign({}, G.ultByClass),
    bosses: G.bosses.map(b => ({ type: b.type, name: b.name, room: b.room, cleared: !!b.cleared, failed: !!b.failed,
      ttk: b.ttk == null ? null : +b.ttk.toFixed(1), phases: b.phases, deathHpPct: b.deathHpPct == null ? null : +b.deathHpPct.toFixed(2) })),
  };
  SIM_MODE = prevSim; INPUT_OVERRIDE = null;
  return res;
}
async function simRunBatch(opts) {
  opts = opts || {};
  const classes = opts.classes || CLASS_LIST;
  const runsPerClass = opts.runsPerClass || 10;
  const baseSeed = opts.baseSeed || 1000;
  const maxRoom = opts.maxRoom || 30;
  const maxSec = opts.maxSec || 1500;
  const out = [];
  try {
    for (const c of classes) {
      for (let i = 0; i < runsPerClass; i++) {
        out.push(simRunOne({ classId: c, seed: baseSeed + i, maxRoom, maxSec }));
        if (i % 2 === 1) await new Promise(r => setTimeout(r, 0));
      }
    }
  } finally {
    SIM_MODE = false; INPUT_OVERRIDE = null; REPLAY = null; G.replaying = false;
    try { returnToTitle(); } catch (e) {}
  }
  return out;
}
window.AnomalySim = {
  runOne: simRunOne, runBatch: simRunBatch,
  // 实时帧测试：用 bot 输入走正常固定步与录制流程（n 帧）
  stepBot: (n) => {
    BOT_LIVE = true;
    try {
      for (let i = 0; i < n; i++) {
        if (G.state === 'reward') { botPickReward(); }
        else if (G.state === 'specialReward') { botPickSpecial(); }
        else if (G.state === 'dead' || G.state === 'title') break;
        else fixedStep();
      }
    } finally { BOT_LIVE = false; }
    return { state: G.state, room: G.room, time: +G.time.toFixed(3), seed: G.seed, kills: G.kills,
      dmg: G.stats.dmgDealt, dmgTaken: G.stats.dmgTaken, anomalies: G.anomalies.slice(), synergies: G.synergies.slice(),
      bosses: JSON.parse(JSON.stringify(G.bosses)), ultCasts: G.ultCasts || 0, recSteps: G.rec ? G.rec.inputs.length : 0, recEvents: G.rec ? G.rec.events.length : 0 };
  },
  stepReplay: (n) => {
    for (let i = 0; i < n && G.replaying; i++) fixedStep();
    return { state: G.state, room: G.room, time: +G.time.toFixed(3), seed: G.seed, kills: G.kills,
      dmg: G.stats.dmgDealt, dmgTaken: G.stats.dmgTaken, anomalies: G.anomalies.slice(), synergies: G.synergies.slice(),
      bosses: JSON.parse(JSON.stringify(G.bosses)), ultCasts: G.ultCasts || 0, replaying: G.replaying };
  },
  getSeed: () => G.seed, setSeed,
  getLastReplay: () => G.lastReplay,
  startReplay,
  getMetrics: () => ({
    state: G.state, room: G.room, seed: G.seed, classId: G.classId, simStep: G.simStep,
    dmgBy: Object.assign({}, G.dmgBy), dash: Object.assign({}, G.dashStats),
    bosses: G.bosses, recSteps: G.rec ? G.rec.inputs.length : 0, recEvents: G.rec ? G.rec.events.length : 0,
    anomalies: G.anomalies.slice(), synergies: G.synergies.slice(),
  }),
};
