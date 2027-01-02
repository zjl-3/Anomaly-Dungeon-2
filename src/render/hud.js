'use strict';
// ============================================================
//  渲染 / HUD / 界面演出
//  职责：主渲染流水线 render()、HUD 绘制、大招横幅、摇杆、命中反馈、标题/Boss 登场/死亡界面
//  依赖（全局）：ctx / CW / CH / G / performance / P / roundRect / rgba / shade / clamp / lerp /
//    drawGlow / drawBackdrop / drawTiles / drawFx / drawBullets / drawPostFX /
//    drawBossArt / drawEnemyArt / drawPlayerSprite / currentTheme / THEMES /
//    CLASSES / CLASS_LIST / CLASS_RULES / CLASS_STAGES / PLAYER_SPRITES / drawMatrix /
//    ANOMALIES / AL / SPECIALS / SYNERGY_MAP / CURSES / BOSS_MAP / ULT_INFO / ULT_MAX_USES /
//    CV / IS_TOUCH / joyActive / joyStartCanvas / joyDX / joyDY / JOY_RADIUS /
//    getDashCooldown / classNeed / getGlobalMult / bossCastDR / syncUI
//  暴露（全局）：ULT_BANNER / updateUltBanner / drawUltBanner / render / drawJoystickUI /
//    RV_lastKills / RV_killAt / drawHitFeedback / textGlow / drawUI / getFont /
//    renderTitle / renderBossIntro / renderDead
// ============================================================
// ============================================================
//  渲染 / HUD / 界面演出
// ============================================================
// 大招释放横幅（纯 render 层反馈：读取 G.ultCasts 变化，用 performance.now 控制淡出，不参与玩法/随机）
let ULT_BANNER = { casts: -1, name: '', color: '#ffffff', desc: '', kind: '', until: 0 };
function updateUltBanner() {
  if (G.ultCasts !== ULT_BANNER.casts) {
    if (G.state === 'play' && ULT_BANNER.casts >= 0 && (G.ultCasts || 0) > ULT_BANNER.casts) {
      const u = ULT_INFO[G.classId] || { name: '大招', color: '#ffffff', kind: '', desc: '' };
      ULT_BANNER.name = u.name; ULT_BANNER.color = u.color; ULT_BANNER.kind = u.kind || ''; ULT_BANNER.desc = u.desc || '';
      ULT_BANNER.until = performance.now() + 1200;
    }
    ULT_BANNER.casts = G.ultCasts || 0;
  }
}
function drawUltBanner() {
  if (G.state !== 'play' && G.state !== 'bossIntro') return;
  const now = performance.now();
  if (now >= ULT_BANNER.until) return;
  const remain = Math.max(0, Math.min(1, (ULT_BANNER.until - now) / 1200));
  const alpha = remain > .35 ? 1 : remain / .35;
  const pop = 1 + 0.10 * Math.max(0, 1 - (1 - remain) * 5);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(CW / 2, 158);
  ctx.scale(pop, pop);
  ctx.textAlign = 'center';
  ctx.shadowColor = ULT_BANNER.color; ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 22px monospace';
  ctx.fillText(ULT_BANNER.name, 0, 0);
  ctx.shadowBlur = 0;
  ctx.font = '9px monospace'; ctx.fillStyle = ULT_BANNER.color;
  ctx.fillText('— 大 招 · ' + (ULT_BANNER.kind || '复合') + '型 —', 0, -22);
  if (ULT_BANNER.desc) { ctx.font = '10px monospace'; ctx.fillStyle = '#c8d8f0'; ctx.fillText(ULT_BANNER.desc, 0, 20); }
  ctx.restore();
  ctx.textAlign = 'left';
}
function render() {
  const boss=G.enemies.find(e=>e.isBoss&&!e.hidden);
  drawBackdrop();
  if (G.state==='title') { renderTitle(); syncUI(); return; }
  updateUltBanner();
  const sx=G.shake>0?(Math.random()-.5)*G.shake:0, sy=G.shake>0?(Math.random()-.5)*G.shake:0; // 仅画面抖动，不消耗玩法随机
  // 方向性受击震屏叠加：0.18s 内沿来袭方向短促衰减偏移（纯渲染，不影响玩法与随机流）
  let dsx=0, dsy=0;
  if (G.shakeDirTime>0 && (G.shakeDirX||G.shakeDirY)) {
    const k=Math.max(0,Math.min(1,G.shakeDirTime/0.18)), amp=7*k*k;
    dsx=G.shakeDirX*amp; dsy=G.shakeDirY*amp;
  }
  ctx.save(); ctx.translate(sx+dsx,sy+dsy);
  drawTiles();
  // 玩家光晕
  if (G.player&&G.state!=='dead') drawGlow(G.player.x,G.player.y,58,CLASSES[G.classId].color,.13);
  if (G.player&&CV('auraDmg')>0&&G.classId==='xiuxian') {
    const r=(34+G.classLevel*7)*(G.player.dashTimer>0?1.5:1);
    ctx.strokeStyle=rgba('#aaffee',.25); ctx.lineWidth=1;
    ctx.beginPath(); ctx.arc(G.player.x,G.player.y,r,0,Math.PI*2); ctx.stroke();
  }
  drawFx();
  drawBullets();
  for (const e of G.enemies) if (e.isBoss) drawBossArt(e); else drawEnemyArt(e,Math.round(e.x),Math.round(e.y));
  if (G.player&&G.state!=='dead') drawPlayerSprite(G.player,Math.round(G.player.x),Math.round(G.player.y));
  ctx.restore();
  drawHitFeedback();
  drawPostFX();
  drawUI(); drawJoystickUI(); drawUltBanner();
  if (G.state==='bossIntro') renderBossIntro();
  if (G.state==='dead') renderDead();
}
function drawJoystickUI() {
  if (!joyActive) return;
  const cx=joyStartCanvas.x, cy=joyStartCanvas.y, r=JOY_RADIUS;
  ctx.save();
  drawGlow(cx,cy,r*1.3,'#8ee8ff',.16);
  ctx.fillStyle='rgba(8,18,36,.32)'; ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='rgba(170,238,255,.6)'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.stroke();
  // 四向刻度，明确“这是摇杆”
  ctx.strokeStyle='rgba(170,238,255,.3)'; ctx.lineWidth=1;
  for (let i=0;i<4;i++) {
    const a=i*Math.PI/2, c=Math.cos(a), s=Math.sin(a);
    ctx.beginPath(); ctx.moveTo(cx+c*(r-8), cy+s*(r-8)); ctx.lineTo(cx+c*(r-2), cy+s*(r-2)); ctx.stroke();
  }
  const kx=cx+joyDX*r, ky=cy+joyDY*r;
  drawGlow(kx,ky,26,'#8ee8ff',.38);
  ctx.fillStyle='rgba(150,235,255,.55)'; ctx.beginPath(); ctx.arc(kx,ky,16,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='rgba(228,250,255,.95)'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(kx,ky,16,0,Math.PI*2); ctx.stroke();
  ctx.restore();
}
// ---- 纯渲染层命中/击杀反馈（只读 performance.now 与 G.kills，不碰玩法随机） ----
let RV_lastKills = 0, RV_killAt = 0;
function drawHitFeedback() {
  const now = performance.now();
  for (const e of G.enemies) {
    const age = now - (e.hitAt || 0);
    if (age < 0 || age > 120) continue;
    const k = 1 - age / 120, rr = (e.r || 8) + 6 + (1 - k) * 9;
    ctx.save();
    drawGlow(e.x, e.y, rr + 12, e.hitCrit ? '#ffe9a8' : '#ffffff', .38 * k);
    ctx.strokeStyle = rgba(e.hitCrit ? '#ffe9a8' : '#ffffff', .82 * k);
    ctx.lineWidth = e.hitCrit ? 2 : 1.5;
    ctx.beginPath(); ctx.arc(e.x, e.y, rr, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  if (G.kills < RV_lastKills) RV_lastKills = G.kills; // 新开一局时重置
  if (G.kills > RV_lastKills) { RV_lastKills = G.kills; RV_killAt = now; }
  const kd = now - RV_killAt;
  if (kd >= 0 && kd < 180 && G.state === 'play') {
    const a = (1 - kd / 180) * .2;
    const g = ctx.createRadialGradient(CW/2, CH/2, CH*.34, CW/2, CH/2, CH*.8);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(255,240,200,${a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH);
  }
}
function textGlow(text,x,y,font,color,align,glow) {
  ctx.font=font; ctx.textAlign=align||'left';
  if (glow) { ctx.shadowColor=color; ctx.shadowBlur=glow; }
  ctx.fillStyle=color; ctx.fillText(text,x,y); ctx.shadowBlur=0;
}
function drawUI() {
  const p=G.player; if (!p) return;
  const th=currentTheme();
  // 左上底板（高度随生命行数与大招信息行自适应）
  const hpRows = Math.max(1, Math.ceil(p.maxHp/12));
  roundRect(6,5,158,46+hpRows*11,8,'rgba(6,11,24,.72)',rgba(th.accent,.22));
  // HP 方块
  const maxShow=Math.min(12,p.maxHp);
  for(let i=0;i<p.maxHp;i++){
    const x=13+(i%12)*12, y=12+Math.floor(i/12)*11;
    P(x,y,9,8,i<p.hp?'#ff5a6e':'#2a2a3a');
    if(i<p.hp) P(x+1,y+1,3,2,'rgba(255,255,255,.45)');
  }
  // 冲刺充能
  const dy=12+Math.ceil(maxShow/12)*11+5;
  ctx.fillStyle='#5d6f92'; ctx.font='9px monospace'; ctx.textAlign='left'; ctx.fillText('冲',13,dy+7);
  for(let i=0;i<p.maxDashCharges;i++){
    const x=27+i*13;
    P(x,dy,10,7,i<p.dashCharges?'#66ccff':'#2a2a3a');
    if(i<p.dashCharges) P(x,dy,10,2,'rgba(255,255,255,.5)');
  }
  if (p.dashCd>0&&p.dashCharges===0) {
    const ratio=1-p.dashCd/getDashCooldown();
    P(27,dy+9,Math.min(60,60*ratio),2,'#66ccff');
  }
  if (p.shieldCharges>0) textGlow('⛨×'+p.shieldCharges,150,dy+7,'bold 10px monospace','#8ee8ff','right');
  // 大招：名称 + 状态 + 能量条（满能量呼吸发光；桌面端 F 键提示，移动端另有独立按钮）
  {
    const uinfo = ULT_INFO[G.classId] || { name: '大招', color: CLASSES[G.classId].color };
    const usedUp = (G.ultUses || 0) >= ULT_MAX_USES;
    const pctU = Math.max(0, Math.min(100, Math.floor(G.ultCharge || 0)));
    const ready = pctU >= 100 && !usedUp && (G.ultCd || 0) <= 0;
    const pulse = 0.5 + 0.5 * Math.sin(G.time * 4.4);
    const uy = dy + 19, bx = 13, bw = 137, bh = 6, by = uy + 3;
    const ucol = usedUp ? '#6b7a99' : (ready ? uinfo.color : '#a9bade');
    textGlow('大招·' + uinfo.name, bx, uy, 'bold 9px monospace', ucol, 'left', ready ? 7 : 0);
    if (usedUp) textGlow('本房已用尽', 151, uy, '9px monospace', '#6b7a99', 'right');
    else if (ready) textGlow('F 就绪', 151, uy, 'bold 9px monospace', uinfo.color, 'right', 9);
    else textGlow('F ' + pctU + '%', 151, uy, '9px monospace', '#8fa8cc', 'right');
    roundRect(bx, by, bw, bh, 3, 'rgba(8,14,28,.94)', rgba(ready ? uinfo.color : '#8fa8cc', ready ? .8 : .22));
    const fw = Math.round((bw - 2) * clamp(pctU / 100, 0, 1));
    if (ready && fw > 0) drawGlow(bx + 1 + fw / 2, by + bh / 2, 24, uinfo.color, .10 + .10 * pulse);
    if (fw > 0) roundRect(bx + 1, by + 1, Math.max(2, fw), bh - 2, 2, ready ? uinfo.color : rgba(uinfo.color, .62));
    P(bx + Math.round(bw / 2), by, 1, bh, 'rgba(255,255,255,.16)');
  }
  // 底部信息条（独立深色底板，避免文字压在墙砖上）
  ctx.fillStyle='rgba(3,6,14,.86)'; ctx.fillRect(0, CH-34, CW, 34);
  ctx.fillStyle=rgba(th.accent,.24); ctx.fillRect(0, CH-34, CW, 1);
  // 职业 / 境界进度
  const cls=CLASSES[G.classId], rule=CLASS_RULES[G.classId]||{path:'境界'};
  textGlow(cls.name+' · '+CLASS_STAGES[G.classLevel-1]+' · '+rule.path,12,CH-19,`bold 12px ${getFont()}`,cls.color,'left',6);
  const need=classNeed(), prog=G.classLevel>=5?1:clamp((G.pathProgress||0)/need,0,1);
  roundRect(12,CH-14,96,6,3,'rgba(10,18,32,.9)');
  if (prog > 0.01) roundRect(12,CH-14,Math.max(3,Math.round(96*prog)),6,3,cls.color);
  textGlow(G.classLevel>=5?'境界圆满':`${rule.path} ${Math.floor(G.pathProgress||0)}/${need}`,
    114,CH-8,'9px monospace','#8fb0c8');
  if (G.combo>=2) textGlow(`${G.combo} 连击`,196,CH-12,'bold 10px monospace','#ffd477');
  // 种子（底部条居中，避让右侧冲刺按钮）
  textGlow(`种子 ${G.seed}` + (G.replaying ? ' · 回放中' : ''), CW/2+34, CH-8, '9px monospace', G.replaying ? '#ffd477' : '#56688c', 'center');
  // 右上：房间 / 主题
  textGlow(`第 ${G.room} 层`,CW-10,18,'bold 13px monospace',th.accent,'right',8);
  textGlow(th.name,CW-10,31,'9px monospace','#7185aa','right');
  // 异象图标
  const list=G.anomalies.slice(-14);
  for(let i=0;i<list.length;i++){
    const id=list[i], a=ANOMALIES[id];
    if (!a) continue;
    const x=CW-12-(i+1)*15, y=36, lv=AL(id);
    drawGlow(x+5,y+5,9,a.color,.35);
    P(x,y,10,10,a.color); P(x+1,y+1,8,8,'rgba(10,15,30,.55)');
    P(x+2,y+2,6,6,a.color);
    for(let k=0;k<lv;k++) P(x+k*3,y+11,2,2,'#ffe9a8');
    if(G.roomTempLevelPenalty[id]) { ctx.strokeStyle='#ff4444'; ctx.lineWidth=1; ctx.strokeRect(x-.5,y-.5,11,11); }
  }
  // 联动 / 特殊 / 诅咒（右侧列表收敛：最多 2 机制 + 3 联动 + 2 诅咒，其余折叠为计数，避免遮住战斗区）
  const rEntries=[];
  if (G.globalLevel>0) rEntries.push([`全局 Lv${G.globalLevel} ×${getGlobalMult().toFixed(2)}`,'#ff5588',true]);
  for(const id of G.specials.slice(0,2)) { const sp=SPECIALS[id]; if (sp) rEntries.push([sp.name+(G.specialLevels[id]>1?` Lv${G.specialLevels[id]}`:''), sp.color, false]); }
  if (G.specials.length>2) rEntries.push([`…+${G.specials.length-2} 机制`,'#7f8fb0',false]);
  for(const id of G.synergies.slice(0,3)) { const sy2=SYNERGY_MAP[id]; if(sy2) rEntries.push(['✦ '+sy2.name,'#ffd477',true]); }
  if (G.synergies.length>3) rEntries.push(['…+'+(G.synergies.length-3)+' 联动 (C 图鉴)','#9d8c66',false]);
  for(const id of G.curses.slice(0,2)) { const cu=CURSES[id]; if (cu) rEntries.push(['☠ '+cu.name,'#ff8a8a',false]); }
  if (G.curses.length>2) rEntries.push([`…+${G.curses.length-2} 诅咒`,'#b07a7a',false]);
  if (rEntries.length) {
    const lh=11, bw=124, bx=CW-bw-6, by=53, bh=rEntries.length*lh+7;
    roundRect(bx, by, bw, bh, 6, 'rgba(4,8,18,.55)', 'rgba(120,160,220,.14)');
    let sy=by+11; ctx.textAlign='right';
    for (const [txt,col,bold] of rEntries) { textGlow(txt, CW-10, sy, `${bold?'bold ':''}9px monospace`, col, 'right'); sy+=lh; }
    ctx.textAlign='left';
  }
  // Boss 血条
  const boss=G.enemies.find(e=>e.isBoss&&!e.hidden);
  if (boss) {
    const bx=170,by=8,bw=CW-340,bh=12;
    roundRect(bx,by,bw,bh,6,'rgba(20,4,12,.9)',rgba(boss.color,.7));
    const ratio=clamp(boss.hp/boss.maxHp,0,1);
    const g=ctx.createLinearGradient(bx,0,bx+bw,0);
    g.addColorStop(0,shade(boss.color,.6)); g.addColorStop(1,boss.color);
    ctx.fillStyle=g; roundRect(bx+1,by+1,Math.max(0,(bw-2)*ratio),bh-2,5,ctx.fillStyle);
    P(bx+1,by+1,Math.max(0,(bw-2)*ratio),3,'rgba(255,255,255,.22)');
    for(const q of [.33,.66]) { P(bx+bw*q,by,1,bh,'rgba(255,255,255,.55)'); }
    textGlow(`${boss.name}  ${boss.hp}/${boss.maxHp}${boss.enraged ? '  ⚠ 狂暴' : ''}   ${boss.chaseDash ? '⚡ 扑击' : ''}`,
      CW/2, by+10, 'bold 10px monospace', boss.enraged ? '#ff8899' : '#ffffff', 'center');
    const cfg=BOSS_MAP[boss.bossType];
    // v0.9 阶段条：阶段 x/y + 分段小格（已到达点亮，当前格脉冲高亮）；整行置于 by+25，避开血条文字(by+10)与读条标签
    {
      const pTotal = cfg && cfg.phases ? cfg.phases.length : Math.max(1, boss.phase || 1);
      const pCur = clamp(boss.phase || 1, 1, pTotal);
      const pname = cfg && cfg.phases ? (cfg.phases[pCur - 1] || '') : '';
      const lbl = `阶段 ${pCur}/${pTotal}`;
      const rowY = by + 25, pipW = 10, pipH = 5, pipGap = 3;
      ctx.save();
      ctx.font = 'bold 9px monospace';
      const lw = ctx.measureText(lbl).width;
      ctx.font = '9px monospace';
      const nmW = pname ? ctx.measureText(pname).width : 0;
      const pipsW = pTotal * pipW + (pTotal - 1) * pipGap;
      const contentW = lw + 7 + pipsW + (pname ? 7 + nmW : 0);
      const gx = CW / 2 - contentW / 2;
      roundRect(gx - 6, rowY - 9, contentW + 12, 14, 5, 'rgba(6,10,20,.82)', rgba(boss.color, .3));
      textGlow(lbl, gx, rowY, 'bold 9px monospace', boss.color, 'left');
      let px = gx + lw + 7;
      const pipY = rowY - 5;
      for (let i = 0; i < pTotal; i++) {
        const active = i < pCur, current = i === pCur - 1;
        if (current) {
          const pulse = .5 + .5 * Math.sin(G.time * 7);
          ctx.save();
          ctx.shadowColor = boss.color; ctx.shadowBlur = 5 + 5 * pulse;
          P(px, pipY, pipW, pipH, shade(boss.color, 1.1 + .3 * pulse));
          ctx.restore();
          ctx.strokeStyle = `rgba(255,255,255,${(.55 + .4 * pulse).toFixed(3)})`; ctx.lineWidth = 1;
          ctx.strokeRect(px - .5, pipY - .5, pipW + 1, pipH + 1);
        } else if (active) {
          P(px, pipY, pipW, pipH, boss.color);
          P(px, pipY, pipW, 1, 'rgba(255,255,255,.35)');
          ctx.strokeStyle = rgba(boss.color, .85); ctx.lineWidth = 1;
          ctx.strokeRect(px - .5, pipY - .5, pipW + 1, pipH + 1);
        } else {
          P(px, pipY, pipW, pipH, 'rgba(20,26,42,.92)');
          ctx.strokeStyle = rgba(boss.color, .42); ctx.lineWidth = 1;
          ctx.strokeRect(px - .5, pipY - .5, pipW + 1, pipH + 1);
        }
        px += pipW + pipGap;
      }
      if (pname) textGlow(pname, px - pipGap + 7, rowY, '9px monospace', rgba(boss.color, .88), 'left');
      ctx.restore();
    }
    if (boss.enraged) { // 狂暴：血条燃烧边缘
      ctx.save(); ctx.strokeStyle = `rgba(255,40,50,${(.45 + Math.sin(G.time * 8) * .3).toFixed(3)})`;
      ctx.lineWidth = 2.5; ctx.strokeRect(bx - 3, by - 3, bw + 6, bh + 6); ctx.restore();
    }
    // 霸体读条 / 破绽窗：统一放在顶部血条下方，保证任何位置都清晰可读
    if (boss.castTimer > 0 && boss.castDur > 0) {
      const prog = clamp(1 - boss.castTimer / boss.castDur, 0, 1);
      const dr = bossCastDR(boss), immune = dr >= 1;
      const stage2 = boss.castStage === 2;
      const col = stage2 ? '#ff5c6e' : (immune ? '#ff5c5c' : '#ffe9a8');
      const cw = Math.min(360, bw * .6), cx = CW/2 - cw/2, cy = by + 48;
      if (stage2) {
        // 第二段连招：亮红 + 双线边框 + 脉冲，明确更危险
        const pulse = .55 + .45 * Math.sin(G.time * 12);
        roundRect(cx - 3, cy - 3, cw + 6, 12, 6, 'rgba(30,4,10,.95)', rgba('#ff3d55', .55 + .4 * pulse));
        roundRect(cx - 1, cy - 1, cw + 2, 8, 4, null, rgba('#ffd6da', .62));
        const fw = Math.max(2, cw * prog);
        roundRect(cx, cy, fw, 6, 3, col);
        P(cx + 1, cy + 1, Math.max(0, fw - 2), 1, 'rgba(255,255,255,.4)');
      } else {
        roundRect(cx - 2, cy - 2, cw + 4, 10, 5, 'rgba(8,12,24,.92)', rgba(col, .9));
        ctx.fillStyle = col; roundRect(cx, cy, Math.max(2, cw * prog), 6, 3, col);
      }
      const drTxt = immune ? '霸体 · 伤害免疫' : '霸体 · 减伤 ' + Math.round(dr * 100) + '%';
      const castTxt = stage2 ? `❖ 连招 · 第二段 · ${boss.castName} · ${drTxt}` : `${boss.castName} · ${drTxt}`;
      ctx.save(); ctx.font = 'bold 10px sans-serif';
      const tw = ctx.measureText(castTxt).width;
      ctx.restore();
      // 文字暗底铭牌：浅色主题 / 扇形预警铺底时仍清晰
      roundRect(CW/2 - tw/2 - 7, cy - 16, tw + 14, 12, 4,
        stage2 ? 'rgba(28,4,10,.9)' : 'rgba(5,9,18,.82)', rgba(col, stage2 ? .55 : .28));
      textGlow(castTxt, CW/2, cy - 6, 'bold 10px sans-serif', col, 'center', stage2 ? 6 : 0);
      if (immune) { ctx.strokeStyle = rgba(stage2 ? '#ff2d48' : '#ff3b3b', .35 + .45 * prog); ctx.lineWidth = 3; ctx.strokeRect(bx - 2, by - 2, bw + 4, bh + 4); }
    } else if (boss.castRecovery > 0) {
      const recTxt = `破绽! 受伤 +25% (${boss.castRecovery.toFixed(1)}s)`;
      ctx.save(); ctx.font = 'bold 10px sans-serif';
      const rw = ctx.measureText(recTxt).width;
      ctx.restore();
      roundRect(CW/2 - rw/2 - 7, by + 34, rw + 14, 13, 4, 'rgba(4,16,18,.82)', rgba('#a8ffea', .35));
      textGlow(recTxt, CW/2, by + 44, 'bold 10px sans-serif', '#a8ffea', 'center');
    }
  } else if (G.state==='play') {
    const n=G.enemies.filter(e=>!e.isAlly).length;
    textGlow(`剩余 ${n}`,CW/2,18,'bold 10px monospace','#8fa5c8','center');
  }
  // 新手引导（前 2 房，等房间标题淡出后出现，第 3 房起消失）：放在顶部墙带，避开左上大招面板与右侧列表
  if (G.room <= 2 && G.state === 'play' && G.roomIntro < 0.45) {
    ctx.save();
    ctx.globalAlpha = G.room === 1 ? 1 : .6;
    const gw = 252, gx = 172, gy = 34, gh = 29;
    roundRect(gx, gy, gw, gh, 7, 'rgba(4,9,20,.88)', 'rgba(126,232,255,.26)');
    const g1 = IS_TOUCH ? '① 左半屏滑动移动 ② 右半屏点击冲刺 ③ 「大」大招' : '① WASD 移动 ② 空格/左键 冲刺 ③ F 大招';
    const g2 = '冲刺穿过敌人造成伤害 · 清房后三选一强化';
    textGlow(g1, CW/2, gy+11, '9px monospace', '#c7ecff', 'center');
    textGlow(g2, CW/2, gy+23, '9px monospace', '#8fa8cc', 'center');
    ctx.restore();
  }
}
function getFont(){ return 'monospace'; }

function renderTitle() {
  const t=G.time, th=THEMES[0];
  // 背景符文
  for(let i=0;i<16;i++){
    const x=(i*83+t*9)%CW, y=20+((i*47+t*5)%(CH-30));
    ctx.globalAlpha=.08+Math.sin(t+i)*.04;
    textGlow(['✦','◈','✧','❄','◉','⌁'][i%6],x,y,`${10+(i%3)*4}px monospace`,i%2?'#8ee8ff':'#c9a8ff','center');
  }
  ctx.globalAlpha=1;
  drawGlow(CW/2,44,150,'#5a9fff',.16);
  const g=ctx.createLinearGradient(CW/2-140,0,CW/2+140,0);
  g.addColorStop(0,'#7ee8ff'); g.addColorStop(.5,'#ffffff'); g.addColorStop(1,'#c9a8ff');
  ctx.font='bold 30px monospace'; ctx.textAlign='center'; ctx.shadowColor='#6ac8ff'; ctx.shadowBlur=22;
  ctx.fillStyle=g; ctx.fillText('异 象 地 牢',CW/2,44); ctx.shadowBlur=0;
  textGlow('A N O M A L Y   D U N G E O N · 万 象 纪 元',CW/2,60,'9px monospace','#6d80a8','center');
  // 预览版徽标
  roundRect(10, 10, 84, 18, 6, 'rgba(8,16,32,.85)', 'rgba(126,232,255,.5)');
  textGlow('预览版 v0.3', 52, 23, 'bold 10px monospace', '#8ee8ff', 'center');
  // 职业卡片
  const n=CLASS_LIST.length, gap=78, x0=CW/2-(n-1)*gap/2;
  for(let i=0;i<n;i++){
    const id=CLASS_LIST[i], c=CLASSES[id], cx=x0+i*gap, sel=G.classIndex===i;
    const w=70, h=126, bx=cx-w/2, by=80+(sel?-4:0), hh=h+(sel?8:0);
    drawGlow(cx,by+hh/2,52,c.color,sel?.28:.08);
    roundRect(bx,by,w,hh,8,sel?'rgba(24,38,60,.96)':'rgba(10,15,30,.88)',sel?c.color:'rgba(120,150,200,.3)');
    if (sel) { ctx.strokeStyle=rgba(c.color,.55); ctx.lineWidth=3; ctx.strokeRect(bx-2,by-2,w+4,hh+4); }
    // 精灵
    const sp=PLAYER_SPRITES[id];
    drawMatrix(sp.mat,sp.pal,Math.round(cx-6),by+14,1,false);
    textGlow(c.icon,cx,by+10,'bold 12px monospace',c.color,'center');
    textGlow(c.name,cx,by+46,`bold ${sel?12:11}px monospace`,sel?'#ffffff':'#c3d2e8','center',sel?8:0);
    textGlow(CLASS_STAGES[0]+'起步',cx,by+60,'9px monospace',rgba(c.color,.85),'center');
    // 5 境节点
    for(let k=0;k<5;k++) P(cx-16+k*8,by+68,5,5,k===0?c.color:'rgba(120,140,180,.35)');
    ctx.save();
    ctx.beginPath(); ctx.rect(bx+3,by+80,w-6,28); ctx.clip();
    ctx.font='8px monospace'; ctx.fillStyle='#8a9bb8'; ctx.textAlign='center';
    const bl=c.blurb.replace(/ · /g,'·');
    ctx.fillText(bl.slice(0,6),cx,by+91);
    ctx.fillText(bl.slice(6,12),cx,by+102);
    ctx.restore();
    if (sel) textGlow('▼',cx,by+hh-2,'bold 10px monospace',c.color,'center');
  }
  // 左右箭头
  textGlow('❮',14,145,'bold 16px monospace','#7ea8d8','center',8);
  textGlow('❯',CW-14,145,'bold 16px monospace','#7ea8d8','center',8);
  textGlow('Q / E 或 1-7 切换职业 · 点选卡片查看',CW/2,222,'10px monospace','#6d80a8','center');
  textGlow(IS_TOUCH ? '左半屏滑动移动 · 右半屏冲刺 · 右下大招 · 左下菜单/图鉴' : 'WASD 移动 · 空格 冲刺 · F 大招 · Esc 菜单 · C 图鉴',CW/2,240,'11px monospace','#9fb4d8','center');
  textGlow('新增：7 职业主动大招 · 第 5 层新 Boss · 65 异象 / 90 联动 / 9 Boss',CW/2,258,'9px monospace','#6d80a8','center');
  const rr=CLASS_RULES[G.classId];
  if (rr) textGlow(`${CLASSES[G.classId].name} · 晋升「${rr.path}」 · ${rr.note}`,CW/2,274,'9px monospace','#7f92b8','center');
  const flick=Math.floor(t*3)%2===0;
  if (flick) {
    drawGlow(CW/2,294,70,'#8ee8ff',.18);
    textGlow('点 击 / 空 格 开 始',CW/2,296,'bold 15px monospace','#8ee8ff','center',14);
  }
  ctx.textAlign='left';
}
function renderBossIntro() {
  const t=G.time, prog = clamp(1 - G.bossIntroTimer / 1.8, 0, 1); // 登场进度 0→1
  ctx.fillStyle='rgba(4,4,12,.5)'; ctx.fillRect(0,0,CW,CH);
  const boss=G.enemies.find(e=>e.isBoss);
  // v0.7 登场三连冲击环：随进度依次炸开，压迫感递进
  for (let i = 0; i < 3; i++) {
    const stage = prog * 3 - i * 0.75;
    if (stage > 0 && stage < 1) {
      const rr = 30 + stage * 220, a = (1 - stage) * .55;
      ctx.strokeStyle = `rgba(255,40,60,${a.toFixed(3)})`; ctx.lineWidth = 5 - stage * 3.5;
      ctx.beginPath(); ctx.arc(CW/2, CH/2 + 70, rr, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // 暗角脉冲
  const vp = .32 + Math.sin(prog * Math.PI) * .22;
  const g = ctx.createRadialGradient(CW/2, CH/2, CH*.34, CW/2, CH/2, CH*.85);
  g.addColorStop(0, 'rgba(120,0,16,0)'); g.addColorStop(1, `rgba(120,0,16,${(vp*.8).toFixed(3)})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH);
  if (boss) drawGlow(CW/2,CH/2,110,boss.color,.3);
  ctx.textAlign='center';
  const flick=Math.floor(t*10)%2===0;
  if (flick) { ctx.shadowColor='#ff2244'; ctx.shadowBlur=24; ctx.fillStyle='#ff4466'; ctx.font='bold 46px monospace';
    ctx.fillText('B O S S',CW/2,CH/2-16); ctx.shadowBlur=0; }
  if (boss) {
    // Boss 名字随进度从 0.3 倍弹到 1 倍
    const sc = .3 + Math.min(1, prog * 2.2) * .7 + Math.sin(t * 6) * .02;
    ctx.save(); ctx.translate(CW/2, CH/2+16); ctx.scale(sc, sc);
    textGlow(boss.name, 0, 0, 'bold 20px monospace', boss.color, 'center', 12);
    ctx.restore();
    const cfg=BOSS_MAP[boss.bossType];
    if (cfg) textGlow('「'+cfg.intro.replace(/[「」]/g,'')+'」',CW/2,CH/2+38,'11px monospace','#b9c6dc','center');
    textGlow('三阶段 · '+cfg.phases.join(' / '),CW/2,CH/2+56,'9px monospace','#7a89a8','center');
    if (prog > .55) textGlow('⚠ 它是不可打断的 · 读条期间减伤，25 层后免疫', CW/2, CH/2+76, '9px monospace', '#ffb0a0', 'center');
  }
  ctx.textAlign='left';
}
function renderDead() {
  ctx.fillStyle='rgba(4,6,14,.97)'; ctx.fillRect(0,0,CW,CH);
  drawGlow(CW/2,54,110,'#ff4466',.18);
  ctx.textAlign='center';
  ctx.shadowColor='#ff3355'; ctx.shadowBlur=18; ctx.fillStyle='#ff6677'; ctx.font='bold 28px monospace';
  ctx.fillText('你 死 了',CW/2,58); ctx.shadowBlur=0;
  const rows=[
    ['到达房间',`第 ${G.room} 层 · ${currentTheme().name}`],
    ['击杀 / 最高连击',`${G.kills} / ${G.stats.bestCombo}`],
    ['造成伤害 / 承受',`${G.stats.dmgDealt} / ${G.stats.dmgTaken}`],
    ['异象 / 联动',`${G.anomalies.length} / ${G.synergies.length}`],
    ['特殊 / 全局',`${G.specials.length} / Lv${G.globalLevel}`],
    ['大招释放',`${G.ultCasts||0} 次`],
    ['职业',`${CLASSES[G.classId].name} · ${CLASS_STAGES[G.classLevel-1]} · ${(CLASS_RULES[G.classId]||{}).path||''}途径`],
    ['诅咒',G.curses.length?G.curses.map(c=>CURSES[c].name).join('、'):'无'],
    ['种子',String(G.seed)],
  ];
  rows.forEach((r,i)=>{
    const y=82+i*17;
    textGlow(r[0],CW/2-16,y,'11px monospace','#6f83a8','right');
    textGlow(String(r[1]),CW/2+16,y,'bold 11px monospace',i===7?'#ff8a8a':'#dce8ff','left');
  });
  textGlow('R / 空格 / 点击重开 · T 回放本局',CW/2,242,'bold 11px monospace','#8ee8ff','center',8);
  ctx.textAlign='left';
}
