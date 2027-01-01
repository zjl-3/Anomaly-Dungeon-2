'use strict';
// ============================================================
//  UI 流程
//  职责：提示浮层 / 图鉴 / 暂停 / 奖励取消 / 界面同步 / 房间看门狗
//  依赖（全局）：SIM_MODE / G / REPLAY / INPUT_OVERRIDE / keys / joyActive / joyTouchId /
//               joyDX / joyDY / dashBtn / IS_TOUCH / ULT_INFO / ULT_MAX_USES / ULT_COOLDOWN /
//               ULT_GAIN / CLASSES / CLASS_STAGES / CLASS_RULES / classNeed / applyRewards /
//               hideRewardDOM / showSpecialDOM / hideSpecialDOM / generateRoom / ROOM_H / ROOM_W /
//               OX / OY / S / dist / circleHitsWall / killEnemy / ANOMALIES / AL / SYNERGIES /
//               CLASS_SYNERGIES / SPECIAL_SYNERGIES / SPECIALS / specialLevel / CURSES / BAL /
//               getDmgCap / enemyScale / getEnemyDamage / getEnemyAttackRateMult
//  暴露（全局）：toastTimer / showToast / toggleCodex / clearRewardTimer / recordEvent /
//               hideAllOverlays / resetInput / togglePause / returnToTitle / cancelReward /
//               cancelSpecialReward / syncUI / findFreeSpot / rescueRoom / buildCodex
// ============================================================
// ============================================================
//  提示 / 图鉴 UI
// ============================================================
let toastTimer = null;
function showToast(text) {
  if (SIM_MODE) return;
  const el = document.getElementById('toast');
  el.textContent = text; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
}
function toggleCodex(forceClose) {
  const el = document.getElementById('codex-overlay');
  if (forceClose || el.classList.contains('show')) { el.classList.remove('show'); return; }
  if (G.state === 'reward' || G.state === 'specialReward' || G.state === 'paused' || G.state === 'title') return;
  buildCodex(); el.classList.add('show');
}
// ============================================================
//  系统菜单：暂停 / 重新开始 / 返回主界面 / 取消选择
// ============================================================
function clearRewardTimer() { if (G.rewardTimer) { clearTimeout(G.rewardTimer); G.rewardTimer = null; } }
// 记录奖励/机制等"非逐帧"操作，回放时按步号重放
function recordEvent(kind, val) {
  if (G.rec && !SIM_MODE && !G.replaying) G.rec.events.push({ step: G.simStep, kind, val });
}
function hideAllOverlays() {
  hideRewardDOM(); hideSpecialDOM();
  document.getElementById('pause-overlay').classList.remove('show');
  document.getElementById('codex-overlay').classList.remove('show');
  document.getElementById('dead-actions').classList.remove('show');
}
function resetInput() {
  for (const k in keys) keys[k] = false;
  joyActive = false; joyTouchId = null; joyDX = 0; joyDY = 0;
  dashBtn.classList.remove('active');
}
function togglePause() {
  const ov = document.getElementById('pause-overlay');
  document.getElementById('codex-overlay').classList.remove('show');
  if (G.state === 'paused') {
    G.state = G.pausePrevState || 'play';
    ov.classList.remove('show');
    resetInput();
    // 恢复被暂停挂起的"选满自动继续"
    if (G.state === 'reward' && G.rewardTimerSuspended) {
      G.rewardTimerSuspended = false;
      G.rewardTimer = setTimeout(() => { G.rewardTimer = null; if (G.state === 'reward') applyRewards(); }, 320);
    }
    return;
  }
  if (['play','bossIntro','reward','specialReward'].indexOf(G.state) < 0) return;
  clearRewardTimer();
  if (G.state === 'reward' && G.rewardSelected.length >= (G.rewardNeed || 2)) G.rewardTimerSuspended = true;
  G.pausePrevState = G.state;
  G.state = 'paused';
  const pr=CLASS_RULES[G.classId]||{path:'境界'};
  document.getElementById('pause-stat').textContent =
    `第 ${G.room} 层 · ${G.anomalies.length} 异象 / ${G.synergies.length} 联动 · 种子 ${G.seed}\n`+
    `${CLASSES[G.classId].name} ${CLASS_STAGES[G.classLevel-1]} · ${pr.path} ${Math.floor(G.pathProgress||0)}/${classNeed()}`;
  resetInput();
  ov.classList.add('show');
}
function returnToTitle() {
  clearRewardTimer(); hideAllOverlays(); resetInput();
  G.state = 'title'; G.player = null; G.replaying = false; REPLAY = null; INPUT_OVERRIDE = null;
  G.enemies = []; G.bullets = []; G.particles = []; G.mines = []; G.hazards = [];
  G.rings = []; G.floaters = []; G.motes = []; G.totems = [];
  G.gravitySource = null; G.nightDomain = false; G.shake = 0; G.flash = 0;
  G.slowmoTimer = 0; G.slowFactor = 1; G.roomElapsed = 0; G.stuckTimer = 0;
  G.hitStop = 0; G.bossPressure = 0; G.heartTimer = 0; G.deathBlasts = null;
  G.rewardTimerSuspended = false;
}
function cancelReward() {
  if (G.state !== 'reward') return;
  recordEvent('cancelReward');
  clearRewardTimer();
  G.rewardSelected = []; hideRewardDOM(); G.state = 'transition';
  showToast('已放弃本次异象奖励');
  generateRoom(G.room + 1);
}
function cancelSpecialReward() {
  if (G.state !== 'specialReward') return;
  recordEvent('cancelSpecial');
  if (G.specialMode === 'replacePick' && G.specialPrevChoices) {
    G.specialChoices = G.specialPrevChoices.slice();
    G.specialMode = 'normal'; G.pendingReplaceId = null;
    showSpecialDOM(); return;
  }
  G.specialChoices = []; hideSpecialDOM(); G.state = 'transition';
  G.specialMode = 'normal'; G.pendingReplaceId = null;
  showToast('已跳过特殊机制');
  generateRoom(G.room + 1);
}
function syncUI() {
  const dead = G.state === 'dead';
  const da = document.getElementById('dead-actions');
  if (da.classList.contains('show') !== dead) da.classList.toggle('show', dead);
  // 局内才显示操作按钮；标题/结算/暂停/选卡遮罩期间隐藏，避免压住标题与结算面板
  const inGame = G.state === 'play' || G.state === 'bossIntro';
  const disp = inGame ? 'block' : 'none';
  for (const id of ['dash-btn', 'codex-btn', 'menu-btn']) {
    const el = document.getElementById(id);
    if (el && el.style.display !== disp) el.style.display = disp;
  }
  // 移动端专属大招按钮；桌面端隐藏按钮、只留 HUD 能量条 + F 键
  const ub = document.getElementById('ult-btn');
  if (ub) {
    const udisp = (inGame && IS_TOUCH) ? 'flex' : 'none';
    if (ub.style.display !== udisp) ub.style.display = udisp;
    const usedUp = (G.ultUses || 0) >= 2;
    const pct = Math.max(0, Math.min(100, Math.floor(G.ultCharge || 0)));
    const ready = pct >= 100 && !usedUp && (G.ultCd || 0) <= 0;
    ub.classList.toggle('ready', ready && inGame);
    ub.classList.toggle('used', usedUp);
    ub.style.setProperty('--p', usedUp ? 0 : pct);
    const uinfo = (typeof ULT_INFO !== 'undefined' && ULT_INFO[G.classId]) || {};
    ub.style.setProperty('--ucolor', uinfo.color || (CLASSES[G.classId] || {}).color || '#c9a8ff');
    const sub = ub.querySelector('.ub-sub');
    if (sub) sub.textContent = usedUp ? '用尽' : (ready ? '就绪' : pct + '%');
  }
}
// 房间僵局看门狗：敌人若卡进障碍或永久隐形，房间会永远清不掉
function findFreeSpot(nearX, nearY) {
  let best = null, bd = Infinity;
  for (let gy = 1; gy < ROOM_H - 1; gy++) for (let gx = 3; gx < ROOM_W - 1; gx++) {
    if (G.grid[gy][gx] !== 0) continue;
    const x = OX + gx*S + S/2, y = OY + gy*S + S/2;
    const d = (x-nearX)*(x-nearX) + (y-nearY)*(y-nearY);
    if (d < bd && (!G.player || dist(x,y,G.player.x,G.player.y) > 64)) { bd = d; best = { x, y }; }
  }
  return best;
}
function rescueRoom() {
  let fixed = 0;
  for (const e of G.enemies.slice()) {
    if (e.isAlly || e.isBoss) continue;
    const spot = findFreeSpot(e.x, e.y);
    if (e.hidden || e.buried || e.invuln) {
      e.hidden = false; e.buried = false; e.invuln = false;
      e.buriedTimer = 0; e.burrowTimer = 2.5; e.chargeTime = 0;
      fixed++;
    }
    if (circleHitsWall(e.x, e.y, e.r)) {
      if (spot) { e.x = spot.x; e.y = spot.y; fixed++; }
      else { e.hp = 0; killEnemy(e); fixed++; }
    }
  }
  G.stuckTimer = 0;
  if (fixed) showToast('检测到卡住的敌人，已恢复正常');
}

function buildCodex() {
  const body = document.getElementById('codex-body');
  const sec = (title, rows) => `<h3>${title}</h3><div>${rows}</div>`;
  let html = '';
  {
    const u = ULT_INFO[G.classId] || { name:'大招', color:'#c9a8ff', kind:'', desc:'' };
    html += sec('职业大招 · ' + u.name + '（' + (u.kind || '复合') + '型）',
      `<div style="color:${u.color}"><b>${u.desc}</b></div>`
      + `<div style="color:#8a9bb8;margin-top:3px">满能量 100 按 F 释放 · 每房间限 ${ULT_MAX_USES} 次 · 冷却 ${ULT_COOLDOWN} 秒 · 充能系数 ×${(ULT_GAIN[G.classId]||1).toFixed(2)}</div>`);
  }
  html += sec('异象 · 已持有', G.anomalies.length ? G.anomalies.map(id => {
    const a = ANOMALIES[id];
    return `<span class="row" style="color:${a.color}">${a.name} Lv${AL(id)} <small>${a.levels[AL(id)-1]}</small></span>`;
  }).join('') : '<span class="row">尚无</span>');
  const synRows = SYNERGIES.concat(CLASS_SYNERGIES.filter(s => s.cls === G.classId), SPECIAL_SYNERGIES).map(s => {
    const on = G.synergies.includes(s.id);
    const req = (s.requires || (Array.isArray(s.req) ? s.req : s.req ? [s.req] : [])).join(' + ');
    return `<span class="row ${on ? 'on' : ''}">${on ? '✦' : '·'} ${s.name} <small>［${req}］${s.desc}</small></span>`;
  }).join('');
  html += sec('联动图鉴 · 异象 / 道契 / 共鸣（金色为已激活）', synRows);
  html += sec('职业 · ' + CLASSES[G.classId].name + ' ' + CLASS_STAGES[G.classLevel - 1],
    CLASSES[G.classId].lines.map((l, i) => `<span class="row ${i < G.classLevel ? 'on' : ''}">${CLASS_STAGES[i]} <small>${l}</small></span>`).join(''));
  const rule=CLASS_RULES[G.classId];
  if (rule) html += sec('职业规则 · 晋升途径',
    `<div style="margin-bottom:5px">晋升途径：<b style="color:${CLASSES[G.classId].color}">${rule.path}</b> — ${rule.pathDesc}`
    + `（进度 ${Math.floor(G.pathProgress||0)}/${classNeed()}）</div>`
    + `<div>限制：${rule.note}　偏好：${(rule.favored||[]).join('、')}系</div>`
    + `<div style="color:#8a9bb8;margin-top:3px">禁用异象：${(rule.ban||[]).map(id=>ANOMALIES[id]?ANOMALIES[id].name:id).join('、')}</div>`);
  html += sec('特殊机制 / 诅咒', (G.specials.map(id => `<span class="row" style="color:${SPECIALS[id].color}">${SPECIALS[id].name} Lv${specialLevel(id)}</span>`).join('') || '<span class="row">无</span>')
    + (G.curses.map(id => `<span class="row" style="color:#ff8888">☠ ${CURSES[id].name}</span>`).join('') || ''));
  html += `<h3>平衡说明</h3><div>伤害乘区采用加算并设上限，单次伤害上限 ${Math.round(getDmgCap())}，Boss 单次受伤不超过最大生命 ${Math.round(BAL.bossHitRatio*100)}%。当前房间敌人血量 ×${enemyScale(G.room).toFixed(2)}、伤害 ${getEnemyDamage(G.room)} 点、攻击频率 ×${(1/getEnemyAttackRateMult()).toFixed(2)}。</div>`;
  body.innerHTML = html;
}
