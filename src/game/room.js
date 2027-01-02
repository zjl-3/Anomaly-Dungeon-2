'use strict';
// ============================================================
//  房间与奖励流程
//  职责：房间生成与重开、异象/特殊机制奖励选卡 DOM 流程、诅咒施加、开局初始化 startGame
//  依赖（全局）：G / BAL / ANOMALIES / ANOMALY_IDS / SYNERGIES / CLASS_SYNERGIES / SPECIALS / SPECIAL_IDS / CURSE_IDS / CLASS_RULES / CLASSES / MAX_ANOMALY_LEVEL / MAX_GLOBAL_LEVEL / MAX_SPECIAL_LEVEL / MAX_SPECIAL_SLOTS / ROOM_W / ROOM_H / OX / OY / S / WALL / BREAKABLE / SIM_MODE / AL / AV / SV / SPF / hasCurse / applyCurse / applySpecial / clearRewardTimer / checkSynergies / recordEvent / setSeed / RNG_SEED / makePlayer / applyClassPassive / spawnBoss / spawnEnemiesForRoom / addShield / spawnParticles / rnd / randInt / pick / randInt / sfx / screenFlash / showToast / hideAllOverlays / resetInput / BOT_NAV
//  暴露（全局）：recomputeMaxHp / generateRoom / pickAnomalies / synergyHint / showReward / makeCard / showRewardDOM / updateRewardConfirm / hideRewardDOM / selectRewardCard / confirmReward / applyRewards / specialLevel / maxSpecialLevel / specialChoice / showSpecialReward / makeSpecialCard / showSpecialDOM / hideSpecialDOM / showReplaceDOM / finishSpecialReward / selectSpecialCard / doReplace / applySpecial / applyRandomCurses / applyCurse / handleRoomClear / URL_SEED / startGame
// ============================================================
// ============================================================
//  房间 / 奖励流程
// ============================================================
function recomputeMaxHp() {
  const p=G.player;
  if (AL('glass')) { p.maxHp=1; p.hp=Math.min(p.hp,1); return; }
  const base=5+(CLASSES[G.classId].passive.hp||0)+AV('hpMax')+(G.tankBonus||0)-G.curseHpPenalty;
  p.maxHp=Math.max(1,Math.min(20,base));
  p.hp=Math.min(p.hp,p.maxHp);
}
function generateRoom(roomNum) {
  clearRewardTimer();
  G.room=roomNum; G.roomElapsed=0; G.stuckTimer=0;
  G.staleTimer=0; G.lastRoomHp=0; G.decayTick=0; G.decayNotified=false;
  G.roomTempLevelPenalty={};
  if (hasCurse('echoCurse')&&G.anomalies.length) G.roomTempLevelPenalty[pick(G.anomalies)]=1;
  // 地图
  const grid=[]; for(let y=0;y<ROOM_H;y++) grid.push(new Array(ROOM_W).fill(0));
  for(let x=0;x<ROOM_W;x++){grid[0][x]=WALL;grid[ROOM_H-1][x]=WALL;}
  for(let y=0;y<ROOM_H;y++){grid[y][0]=WALL;grid[y][ROOM_W-1]=WALL;}
  const px0=1, py0=Math.floor(ROOM_H/2);
  const n=Math.min(4+Math.floor(roomNum/2),11), occupied=new Set();
  let placed=0,tries=0;
  while(placed<n&&tries<400){
    tries++;
    const x=randInt(1,ROOM_W-2), y=randInt(1,ROOM_H-2), key=x+','+y;
    if (x<=px0+2&&Math.abs(y-py0)<=1) continue;
    if (occupied.has(key)) continue;
    // 避免完全封死通道
    if (rnd()<.25 && occupied.size>0) {
      const near=[...occupied].some(k=>{const[a,b]=k.split(',').map(Number);return Math.abs(a-x)+Math.abs(b-y)===1;});
      if (!near && rnd()<.6) continue;
    }
    occupied.add(key); grid[y][x]=BREAKABLE; placed++;
  }
  G.grid=grid;
  const p=G.player;
  p.x=OX+px0*S+S/2; p.y=OY+py0*S+S/2;
  p.dashTimer=0; p.dashCd=0; p.invuln=.7;
  recomputeMaxHp();
  p.maxDashCharges=1+Math.round(AV('dashCharges')+SV('dashCharges'))+(CLASSES[G.classId].passive.charges||0);
  p.dashCharges=p.maxDashCharges;
  p.echoTimer=0; p.pendingEcho=0; p.pendingEchoDir=null;
  p.returnTimer=0; p.returnPos=null; p.trail=[]; p.burnTrail=[];
  p.maxBounces=Math.round(AV('bounceCnt'))+(G.classId==='wufu'&&G.classLevel>=2?1:0);
  p.contactCd.clear(); p.shieldCharges=0; p.momentumStacks=0; p.dashCount=0; p.rageTimer=0; p.stealTimer=0; p.stealCritUsed=false;
  G.enemies=[]; G.bullets=[]; G.particles=[]; G.mines=[]; G.hazards=[]; G.rings=[];
  G.floaters=[]; G.totems=[]; G.motes=[];
  G.clearTimer=.5; G.slowmoTimer=0; G.slowFactor=1; G.bulletFreeze=0;
  G.gravitySource=null; G.nightDomain=false; G.breakDrops=0; G.roomKills=0;
  G.roomHeals=0; G.cdRefundCount=0; G.bloodriteUsed=false; G.combo=0;
  G.roomIntro=1.8; G.shake=0;
  G.ultUses=0; G.ultCd=0; G.ultQueued=false; p.ultHitCharged=false;
  p.ultCritReady=false; p.ultCritTimer=0; G.turretBoost=0; G.shadeBoost=0;
  // 房间开始效果
  const healCap = BAL.healPerRoom + SV('roomHeal');
  const heal=AV('roomHeal')+SV('roomHeal');
  if (heal>0&&G.roomHeals<healCap) { const h=Math.min(heal,healCap-G.roomHeals); p.hp=Math.min(p.maxHp,p.hp+h); G.roomHeals+=h; }
  if (AL('lifebloom')>=3) addShield(1);
  if (hasCurse('doom')&&p.hp>1) { p.hp--; spawnParticles(p.x,p.y,8,'#ff5555'); }
  if (roomNum%5===0) { spawnBoss(roomNum); G.state='bossIntro'; G.bossIntroTimer=1.8; screenFlash(.7,'#ff2244'); G.hitStop=0; sfx('boss'); }
  else { spawnEnemiesForRoom(roomNum); G.state='play'; }
}

// ---- 常规异象奖励 ----
function pickAnomalies(n) {
  const r=CLASS_RULES[G.classId]||{};
  const banned=new Set(r.ban||[]), bannedSchools=new Set(r.schools||[]), favored=new Set(r.favored||[]);
  // 职业限制：禁用异象与整系别永远不会出现在选卡里
  const all=ANOMALY_IDS.filter(k=>(G.anomalyLevels[k]||0)<MAX_ANOMALY_LEVEL
    && !banned.has(k) && !bannedSchools.has(ANOMALIES[k].school));
  const normal=all.filter(k=>ANOMALIES[k].tier===0);
  const danger=all.filter(k=>ANOMALIES[k].tier===1);
  const taboo=all.filter(k=>ANOMALIES[k].tier===2);
  let pool=normal.slice();
  if (G.room>=4) pool=pool.concat(danger);
  if (G.room>=9) pool=pool.concat(taboo.filter(()=>rnd()<.5));
  if (pool.length===0) pool=all;
  const picked=[], used=new Set();
  // 一张"可凑联动"的卡，提升联动出现率
  const owned=new Set(G.anomalies);
  const candidates=pool.filter(id=>SYNERGIES.some(s=>(s.requires||[]).includes(id)&&s.requires.some(r=>owned.has(r))&&!s.requires.every(r=>owned.has(r))));
  if (candidates.length&&rnd()<.75) { const c=pick(candidates); picked.push(c); used.add(c); }
  while(picked.length<n&&pool.length>used.size) {
    const rest=pool.filter(k=>!used.has(k));
    if (!rest.length) break;
    // 轻微偏好：同系别已有异象
    const weighted=[];
    for(const id of rest){ weighted.push(id);
      if(favored.has(ANOMALIES[id].school)) weighted.push(id);
      if(G.anomalies.some(o=>ANOMALIES[o].school===ANOMALIES[id].school)) weighted.push(id); }
    const c=pick(weighted); picked.push(c); used.add(c);
  }
  return picked;
}
function synergyHint(id) {
  const s=SYNERGIES.find(s=>(s.requires||[]).includes(id)&&!G.synergies.includes(s.id)&&s.requires.every(r=>r===id||G.anomalies.includes(r)));
  if (s) return '✦ 可激活：' + s.name;
  const c=CLASS_SYNERGIES.find(s=>s.cls===G.classId&&s.req===id&&!G.synergies.includes(s.id));
  if (c) return '✦ 道契：' + c.name;
  return '';
}
function showReward() {
  clearRewardTimer();
  const choices=pickAnomalies(hasCurse('greed')?2:3);
  if (!choices.length) { if (G.player.hp<G.player.maxHp) G.player.hp++; generateRoom(G.room+1); return; }
  G.rewardNeed=1;                       // 每次异象奖励固定三选一
  G.rewardChoices=choices; G.rewardSelected=[]; G.state='reward'; showRewardDOM();
}
function makeCard(id, i, isSpecial) {
  const a=isSpecial?SPECIALS[id]:ANOMALIES[id];
  const card=document.createElement('div');
  card.className='card'; card.style.setProperty('--glow',a.color); card.dataset.index=i;
  const icon=document.createElement('div'); icon.className='card-icon'; icon.textContent=a.icon||'✦'; card.appendChild(icon);
  if (!isSpecial) {
    const cur=G.anomalyLevels[id]||0, nl=Math.min(MAX_ANOMALY_LEVEL,cur+1);
    const lv=document.createElement('div'); lv.className='card-lv'+(cur>0?' up':'');
    lv.textContent=cur>0?`Lv${cur} → Lv${nl}`:`Lv${nl}`; card.appendChild(lv);
    if (a.tier===1||a.tier===2) { const t=document.createElement('div'); t.className='card-tier';
      t.textContent=a.tier===2?'★★ 禁忌':'★ 危险'; card.appendChild(t); }
  } else if (id==='global') { const lv=document.createElement('div'); lv.className='card-lv up'; lv.textContent='Lv'+(G.globalLevel+1); card.appendChild(lv); }
  const name=document.createElement('div'); name.className='card-name'; name.textContent=a.name; card.appendChild(name);
  if (!isSpecial) { const sc=document.createElement('div'); sc.className='card-school'; sc.textContent=a.school+'系'; card.appendChild(sc); }
  const desc=document.createElement('div'); desc.className='card-desc';
  desc.textContent=isSpecial?a.desc:(a.levels[(G.anomalyLevels[id]||0)]||a.levels[2]); card.appendChild(desc);
  if (isSpecial&&id==='global') {
    const c=document.createElement('div'); c.className='card-curses';
    const nx=G.globalLevel+1; c.textContent='附带 '+(nx===1?3:nx===2?3:nx===3?2:2)+' 个随机诅咒'; card.appendChild(c);
  }
  const hint=synergyHint(id);
  if (hint&&!isSpecial) { const h=document.createElement('div'); h.className='card-syn'; h.textContent=hint; card.appendChild(h); }
  const pips=document.createElement('div'); pips.className='card-pips';
  const lv=isSpecial?0:Math.min(3,(G.anomalyLevels[id]||0)+1);
  pips.textContent=isSpecial?'◆ ◆ ◆':('◆'.repeat(lv)+'◇'.repeat(3-lv));
  card.appendChild(pips);
  const handler=(ev)=>{ev.preventDefault(); isSpecial?selectSpecialCard(i):selectRewardCard(i);};
  card.addEventListener('click',handler); card.addEventListener('touchstart',handler,{passive:false});
  return card;
}
function showRewardDOM() {
  if (SIM_MODE) return;
  const ov=document.getElementById('reward-overlay'), box=document.getElementById('reward-cards');
  const rule=CLASS_RULES[G.classId];
  if (rule) ov.querySelector('.sub').textContent =
    `${hasCurse('greed') ? '二选一' : '三选一'} · ${CLASSES[G.classId].name} · 禁 ${rule.schools.join('、')}系 · ${rule.path}途径`;
  box.innerHTML='';
  G.rewardChoices.forEach((id,i)=>box.appendChild(makeCard(id,i,false)));
  document.getElementById('reward-hint').textContent =
    (hasCurse('greed')?'贪婪诅咒：仅 2 张可选 · ':'') +
    '点击卡片选中（再点一次取消选中）· 确认或 Enter 继续 · Esc 跳过';
  updateRewardConfirm();
  ov.classList.add('show');
}
function updateRewardConfirm() {
  const btn=document.getElementById('reward-confirm');
  const ok=G.rewardSelected.length>0;
  btn.disabled=!ok;
  const id=ok?G.rewardChoices[G.rewardSelected[0]]:null;
  btn.textContent=ok?`确认选择 · ${ANOMALIES[id]?ANOMALIES[id].name:id}`:'请先选择一张异象';
}
function hideRewardDOM(){ if (SIM_MODE) return; document.getElementById('reward-overlay').classList.remove('show'); }
function selectRewardCard(i) {
  if (G.state!=='reward'||i<0||i>=G.rewardChoices.length) return;
  const card=document.querySelector(`#reward-cards .card[data-index="${i}"]`);
  const at=G.rewardSelected.indexOf(i);
  // 再点一次已选中的卡片 = 取消选中（可反悔）
  if (at>=0) {
    G.rewardSelected.splice(at,1);
    if (card) card.classList.remove('selected');
    clearRewardTimer(); updateRewardConfirm(); return;
  }
  if (G.rewardSelected.length>0) {
    const old=G.rewardSelected[0];
    const oldCard=document.querySelector(`#reward-cards .card[data-index="${old}"]`);
    if (oldCard) oldCard.classList.remove('selected');
    G.rewardSelected.length=0;
  }
  G.rewardSelected.push(i);
  if (card) card.classList.add('selected');
  sfx('level'); updateRewardConfirm();
}
function confirmReward() {
  if (G.state!=='reward'||!G.rewardSelected.length) return;
  clearRewardTimer(); applyRewards();
}
function applyRewards() {
  clearRewardTimer();
  if (G.state!=='reward') return;
  recordEvent('reward', G.rewardSelected.slice());
  for (const i of G.rewardSelected) {
    const id=G.rewardChoices[i];
    if (!id || !ANOMALIES[id]) continue;
    const cur=G.anomalyLevels[id]||0;
    if (cur===0) { G.anomalyLevels[id]=1; G.anomalies.push(id); }
    else G.anomalyLevels[id]=Math.min(MAX_ANOMALY_LEVEL,cur+1);
  }
  recomputeMaxHp(); checkSynergies(true);
  G.rewardSelected=[]; hideRewardDOM();
  generateRoom(G.room+1);
}

// ---- Boss 特殊机制奖励 ----
function specialLevel(id) { return id==='global'?G.globalLevel:(G.specialLevels[id]||1); }
function maxSpecialLevel(id) { return id==='global'?MAX_GLOBAL_LEVEL:MAX_SPECIAL_LEVEL; }
function specialChoice(kind, id) {
  const s=SPECIALS[id], lv=specialLevel(id);
  return { kind, id, name:s.name, color:s.color, icon:s.icon,
    kindLabel:kind==='upgrade'?`升级至 Lv${lv+1}`:kind==='replace'?'替换机制':kind==='owned'?`已有 · Lv${lv}`:'新机制',
    desc:kind==='upgrade'?`${s.desc}（Lv${lv} → Lv${lv+1}）`
       :kind==='replace'?`用「${s.name}」换掉一个已有机制`:s.desc };
}
function showSpecialReward() {
  clearRewardTimer();
  G.specialMode='normal'; G.pendingReplaceId=null; G.specialPrevChoices=null;
  const owned=G.specials.slice(), full=owned.length>=MAX_SPECIAL_SLOTS;
  const avail=SPECIAL_IDS.filter(id=>!SPF(id));
  const choices=[], temp=avail.slice();
  // 未满槽位：给新机制
  if (!full) { while(choices.length<3&&temp.length) { const i=randInt(0,temp.length-1); choices.push(specialChoice('new',temp.splice(i,1)[0])); } }
  // 已拥有机制可升级
  for (const id of owned) { if (choices.length>=3) break; if (specialLevel(id)<maxSpecialLevel(id)) choices.push(specialChoice('upgrade',id)); }
  // 满槽位：只能升级或替换
  if (full) { const pool=avail.slice(); while(choices.length<3&&pool.length) { const i=randInt(0,pool.length-1); choices.push(specialChoice('replace',pool.splice(i,1)[0])); } }
  if (!choices.length) { finishSpecialReward(); return; }
  G.specialChoices=choices; G.state='specialReward'; showSpecialDOM();
}
function makeSpecialCard(c, i) {
  if (typeof c==='string') c=specialChoice('owned',c);
  const s=SPECIALS[c.id], lv=specialLevel(c.id), cap=maxSpecialLevel(c.id);
  const card=document.createElement('div');
  card.className='card'; card.style.setProperty('--glow',s.color); card.dataset.index=i;
  const icon=document.createElement('div'); icon.className='card-icon'; icon.textContent=s.icon||'✦'; card.appendChild(icon);
  const kind=document.createElement('div'); kind.className='card-kind'; kind.textContent=c.kindLabel; card.appendChild(kind);
  const lvc=document.createElement('div'); lvc.className='card-lv'+(lv>1?' up':'');
  lvc.textContent=c.kind==='upgrade'?`Lv${lv} → Lv${lv+1}`:`Lv${lv} / ${cap}`; card.appendChild(lvc);
  const name=document.createElement('div'); name.className='card-name'; name.textContent=s.name; card.appendChild(name);
  const desc=document.createElement('div'); desc.className='card-desc'; desc.textContent=c.desc; card.appendChild(desc);
  if (c.id==='global') { const cc=document.createElement('div'); cc.className='card-curses';
    cc.textContent='升级附带 '+(G.globalLevel+1===1?3:G.globalLevel+1===2?3:2)+' 个随机诅咒'; card.appendChild(cc); }
  const pips=document.createElement('div'); pips.className='card-pips';
  pips.textContent='◆'.repeat(Math.min(4,lv))+'◇'.repeat(Math.max(0,cap-lv)); card.appendChild(pips);
  const handler=(ev)=>{ ev.preventDefault(); selectSpecialCard(i); };
  card.addEventListener('click',handler); card.addEventListener('touchstart',handler,{passive:false});
  return card;
}
function showSpecialDOM() {
  if (SIM_MODE) return;
  const ov=document.getElementById('special-overlay'), box=document.getElementById('special-cards');
  box.innerHTML='';
  G.specialChoices.forEach((c,i)=>box.appendChild(makeSpecialCard(c,i)));
  const picking=G.specialMode==='replacePick';
  document.getElementById('special-title').textContent=picking?'选择要替换的机制':'选择特殊机制';
  document.getElementById('special-sub').textContent=picking
    ? `机制已满 ${MAX_SPECIAL_SLOTS} 个 · 点选一个已有机制换掉`
    : (G.specials.length>=MAX_SPECIAL_SLOTS?`机制已满 · 只能升级或替换`:`Boss 奖励 · 最多 ${MAX_SPECIAL_SLOTS} 个机制`);
  document.getElementById('special-hint').textContent=picking
    ? '点击要被替换的机制 · Esc 返回上一页'
    : '点击卡片选择 · 按 Esc / 0 可跳过';
  document.getElementById('special-cancel').textContent=picking?'返回上一页':'跳过（不给特殊机制）';
  ov.classList.add('show');
}
function hideSpecialDOM(){ if (SIM_MODE) return; document.getElementById('special-overlay').classList.remove('show'); }
function showReplaceDOM(newId) {
  G.specialPrevChoices=G.specialChoices.slice();
  G.pendingReplaceId=newId; G.specialMode='replacePick';
  G.specialChoices=G.specials.slice();
  showSpecialDOM();
}
function finishSpecialReward() {
  G.specialMode='normal'; G.pendingReplaceId=null; G.specialChoices=[]; G.specialPrevChoices=null;
  hideSpecialDOM();
  generateRoom(G.room+1);      // Boss 房只给特殊机制，不给普通异象
}
function selectSpecialCard(i) {
  if (G.state!=='specialReward'||i<0||i>=G.specialChoices.length) return;
  recordEvent('special', i);
  if (G.specialMode==='replacePick') {
    const oldId=G.specialChoices[i], newId=G.pendingReplaceId;
    G.state='transition';
    doReplace(newId,oldId); checkSynergies(true);
    finishSpecialReward(); return;
  }
  const c=G.specialChoices[i];
  if (c.kind==='replace') { showReplaceDOM(c.id); return; }
  G.state='transition';
  applySpecial(c.id); checkSynergies(true);
  finishSpecialReward();
}
function doReplace(newId, oldId) {
  if (!newId||!oldId||!SPECIALS[newId]||!SPECIALS[oldId]) return;
  const idx=G.specials.indexOf(oldId); if (idx>=0) G.specials.splice(idx,1);
  if (oldId==='global') G.globalLevel=0;
  if (oldId==='tank') G.tankBonus=Math.max(0,(G.tankBonus||0)-2*(G.specialLevels.tank||1));
  delete G.specialLevels[oldId];
  applySpecial(newId); recomputeMaxHp();
  showToast(`已替换：${SPECIALS[oldId].name} → ${SPECIALS[newId].name}`);
}
function applySpecial(id) {
  if (!SPF(id) && G.specials.length>=MAX_SPECIAL_SLOTS) return;  // 硬性槽位上限
  if (id==='global') {
    if (!SPF('global')) G.specials.push('global');   // 全局也算一个机制槽位
    G.globalLevel=Math.min(MAX_GLOBAL_LEVEL,G.globalLevel+1);
    const nx=G.globalLevel, cnt=nx===1?3:nx===2?3:nx===3?2:2;
    applyRandomCurses(cnt); showToast(`全局 Lv${nx} · ×${getGlobalMult().toFixed(2)}`);
  } else {
    if (!SPF(id)) { G.specials.push(id); G.specialLevels[id]=1; }
    else G.specialLevels[id]=Math.min(MAX_SPECIAL_LEVEL,(G.specialLevels[id]||1)+1);
    if (id==='guard') addShield(1);
    if (id==='tank') { G.tankBonus=(G.tankBonus||0)+2; recomputeMaxHp(); }
  }
  screenFlash(.4,SPECIALS[id].color); sfx('synergy');
}
function applyRandomCurses(count) {
  const avail=CURSE_IDS.filter(id=>!hasCurse(id));
  for(let i=0;i<count&&avail.length;i++) {
    const j=randInt(0,avail.length-1), id=avail[j]; avail.splice(j,1);
    G.curses.push(id); applyCurse(id);
  }
  if (count>0) showToast('☠ 获得 '+count+' 个诅咒');
}
function applyCurse(id) { if (id==='fragile') { G.curseHpPenalty++; recomputeMaxHp(); } }
function handleRoomClear() { gainPath('clear',1); if (G.room%5===0) showSpecialReward(); else showReward(); }

const URL_SEED = (() => { try { const v = new URLSearchParams(location.search).get('seed'); return v === null ? null : (parseInt(v, 10) >>> 0); } catch (e) { return null; } })();
function startGame(seedOverride, isReplay) {
  clearRewardTimer(); hideAllOverlays(); resetInput();
  if (!isReplay && window.__REPLAY_START) { isReplay = true; window.__REPLAY_START = false; }
  G.replaying = !!isReplay;
  if (seedOverride !== undefined) setSeed(seedOverride);
  else if (URL_SEED !== null && URL_SEED > 0) setSeed(URL_SEED);
  else setSeed((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
  G.seed = RNG_SEED;
  G.state='play'; G.room=1;
  G.anomalies=[]; G.anomalyLevels={}; G.synergies=[]; G.lastSynergies=[];
  G.specials=[]; G.specialLevels={}; G.globalLevel=0; G.curses=[];
  G.kills=0; G.time=0; G.shake=0; G.flash=0; G.flashColor='#ffffff';
  G.shakeDirX=0; G.shakeDirY=0; G.shakeDirTime=0;
  // v0.8 修复：命中停顿/威压/心跳/殉爆色跨局残留，导致同页连跑结果不可复现（hitStop 会缩放 dt）
  G.hitStop=0; G.bossPressure=0; G.heartTimer=0; G.deathBlasts=null; G.deathBlastColor=null;
  G.roomElapsed=0; G.stuckTimer=0; G.rewardNeed=1; G.rewardTimerSuspended=false;
  G.specialMode='normal'; G.pendingReplaceId=null; G.specialPrevChoices=null;
  G.nightDomain=false; G.classLevel=1; G.spirit=0; G.auraTimer=0; G.pathProgress=0;
  G.curseHpPenalty=0; G.tankBonus=0; G.roomHeals=0; G.cdRefundCount=0;
  G.stats={dmgDealt:0,dmgTaken:0,bestCombo:0};
  G.dmgBy={dash:0,bullet:0,explode:0,ally:0,other:0}; G.dashStats={count:0,hit:0,miss:0};
  G.bosses=[]; G.curBoss=null; G.simStep=0; G.dashQueued=false; G.dashPoint=null;
  G.dashBufFrame=-1; G.dashBufDx=0; G.dashBufDy=0; G.ultBufFrame=-1;
  G.turretTimer=null; G.fuTimer=0; G.shadowTimer=0; G.bloodriteUsed=false; G.bossIntroTimer=0;
  G.ultCharge=0; G.ultUses=0; G.ultCd=0; G.ultQueued=false; G.ultCasts=0; G.ultByClass={};
  G.lastEnemyCount=0; G.banner=null;
  // 彻底清理跨局残留状态，保证同一页面连续跑多局也互不影响
  G.rewardChoices=[]; G.rewardSelected=[]; G.specialChoices=[]; G.specialPrevChoices=null;
  G.specialMode='normal'; G.pendingReplaceId=null; G.bloodCycleUsed=undefined;
  G.pausePrevState='play'; G.theme=0; G.roomIntro=0; G.clearTimer=.5; G.slowmoTimer=0; G.slowFactor=1;
  G.bulletFreeze=0; G.gravitySource=null; G.totems=[]; G.combo=0; G.comboTimer=0;
  G.decayTick=0; G.decayNotified=false; G.staleTimer=0; G.lastRoomHp=0; G.stuckTimer=0;
  G.particles=[]; G.rings=[]; G.floaters=[]; G.motes=[]; G.mines=[]; G.hazards=[];
  G.rec = (SIM_MODE || isReplay) ? null : { v:2, seed:G.seed, cls:G.classId, inputs:[], events:[] };
  G.player=makePlayer(); applyClassPassive(); recomputeMaxHp();
  if (typeof BOT_NAV !== 'undefined') { BOT_NAV.path = null; BOT_NAV.ref = null; BOT_NAV.tick = 0; }
  generateRoom(1);
}
