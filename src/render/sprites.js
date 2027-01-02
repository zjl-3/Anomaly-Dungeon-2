'use strict';
// ============================================================
//  美术层 I · 离屏纹理 / 像素精灵 / 发光缓存
//  职责：离屏纹理缓存、像素绘制助手、玩家/敌人/Boss 像素精灵绘制
//  依赖（全局）：S / SS / THEMES / ctx / CW / CH / G / CLASSES / rgba / shade / clamp / seeded / bossCastDR / OX / OY / ROOM_W / ROOM_H
//  暴露（全局）：offCanvas / TILE_CACHE / GLOW_CACHE / SPRITE_CACHE / TILE_PX / makeTile / glowSprite / drawGlow / VIGNETTE / SCANLINE / makePosters / P / PL / drawMatrix / roundRect / PLAYER_SPRITES / drawPlayerSprite / drawEnemyArt / drawBossArt
// ============================================================
function offCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const TILE_CACHE = {}, GLOW_CACHE = {}, SPRITE_CACHE = {};
const TILE_PX = S * SS; // 52 物理像素
function makeTile(key, themeIdx, kind, variant) {
  if (TILE_CACHE[key]) return TILE_CACHE[key];
  const t = THEMES[themeIdx], c = offCanvas(TILE_PX, TILE_PX), g = c.getContext('2d');
  const rnd = seeded(themeIdx * 7919 + variant * 131 + (kind === 'wall' ? 77 : kind === 'break' ? 191 : 13));
  const P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  if (kind === 'floor') {
    const grd = g.createLinearGradient(0, 0, TILE_PX, TILE_PX);
    grd.addColorStop(0, t.floor2); grd.addColorStop(1, t.floor);
    g.fillStyle = grd; g.fillRect(0, 0, TILE_PX, TILE_PX);
    // 石缝
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, TILE_PX, 2); g.fillRect(0, 0, 2, TILE_PX);
    g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(2, 2, TILE_PX - 4, 2); g.fillRect(2, 2, 2, TILE_PX - 4);
    // 颗粒 / 磨损
    for (let i = 0; i < 26; i++) {
      const x = rnd() * TILE_PX, y = rnd() * TILE_PX, a = 0.02 + rnd() * 0.07;
      g.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a + 0.04})`;
      g.fillRect(Math.floor(x), Math.floor(y), 2 + Math.floor(rnd() * 4), 2);
    }
    // 裂纹与符文
    if (variant % 3 === 0) {
      g.strokeStyle = `rgba(0,0,0,.32)`; g.lineWidth = 2; g.beginPath();
      let x = 6 + rnd() * 12, y = 6; g.moveTo(x, y);
      for (let i = 0; i < 4; i++) { x += (rnd() - 0.5) * 14; y += 10 + rnd() * 6; g.lineTo(x, y); }
      g.stroke();
      g.strokeStyle = rgba(t.crack, 0.13); g.lineWidth = 1; g.stroke();
    }
    if (variant % 4 === 1) {
      g.strokeStyle = rgba(t.crack, 0.16); g.lineWidth = 1;
      g.strokeRect(TILE_PX / 2 - 7, TILE_PX / 2 - 7, 14, 14);
      g.beginPath(); g.moveTo(TILE_PX / 2 - 3, TILE_PX / 2); g.lineTo(TILE_PX / 2 + 3, TILE_PX / 2);
      g.moveTo(TILE_PX / 2, TILE_PX / 2 - 3); g.lineTo(TILE_PX / 2, TILE_PX / 2 + 3); g.stroke();
    }
  } else if (kind === 'wall') {
    const grd = g.createLinearGradient(0, 0, 0, TILE_PX);
    grd.addColorStop(0, t.wallTop); grd.addColorStop(0.22, t.wall); grd.addColorStop(1, t.edge);
    g.fillStyle = grd; g.fillRect(0, 0, TILE_PX, TILE_PX);
    P(0, 0, TILE_PX, 4, 'rgba(255,255,255,.14)');
    P(0, TILE_PX - 5, TILE_PX, 5, 'rgba(0,0,0,.32)');
    g.fillStyle = 'rgba(0,0,0,.22)';
    g.fillRect(0, TILE_PX / 2 - 1, TILE_PX, 2);
    g.fillRect(TILE_PX / 2 - 1, 0, 2, TILE_PX / 2);
    g.fillRect(variant % 2 ? 10 : 34, TILE_PX / 2, 2, TILE_PX / 2);
    g.fillStyle = 'rgba(255,255,255,.06)';
    g.fillRect(2, 6, TILE_PX / 2 - 4, 2); g.fillRect(TILE_PX / 2 + 2, TILE_PX / 2 + 4, TILE_PX / 2 - 6, 2);
    for (let i = 0; i < 10; i++) {
      g.fillStyle = rnd() > 0.6 ? rgba(t.crack, 0.09) : 'rgba(0,0,0,.12)';
      g.fillRect(Math.floor(rnd() * TILE_PX), Math.floor(rnd() * TILE_PX), 2 + Math.floor(rnd() * 5), 2);
    }
    if (variant % 5 === 0) { g.fillStyle = rgba(t.crack, .35); g.fillRect(TILE_PX / 2 - 2, 8, 4, 4); }
  } else {
    // 可破坏木箱 / 结晶块
    const grd = g.createLinearGradient(0, 0, TILE_PX, TILE_PX);
    grd.addColorStop(0, '#6a5236'); grd.addColorStop(1, '#392b1d');
    g.fillStyle = grd; g.fillRect(0, 0, TILE_PX, TILE_PX);
    g.fillStyle = '#2a2016'; g.fillRect(0, 0, TILE_PX, 3); g.fillRect(0, 0, 3, TILE_PX);
    g.fillStyle = 'rgba(255,220,160,.18)'; g.fillRect(4, 4, TILE_PX - 8, 3);
    g.strokeStyle = '#241a12'; g.lineWidth = 3;
    g.strokeRect(6, 6, TILE_PX - 12, TILE_PX - 12);
    g.beginPath(); g.moveTo(TILE_PX / 2, 6); g.lineTo(TILE_PX / 2, TILE_PX - 6);
    g.moveTo(6, TILE_PX / 2); g.lineTo(TILE_PX - 6, TILE_PX / 2); g.stroke();
    g.fillStyle = rgba(t.crack, .55);
    for (const [x, y] of [[8,8],[TILE_PX-12,8],[8,TILE_PX-12],[TILE_PX-12,TILE_PX-12]]) g.fillRect(x, y, 4, 4);
    g.fillStyle = 'rgba(255,220,170,.10)'; g.fillRect(TILE_PX / 2 - 3, TILE_PX / 2 - 3, 6, 6);
    for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(Math.floor(rnd()*TILE_PX), Math.floor(rnd()*TILE_PX), 4, 2); }
  }
  TILE_CACHE[key] = c; return c;
}
function glowSprite(color) {
  if (GLOW_CACHE[color]) return GLOW_CACHE[color];
  const c = offCanvas(64, 64), g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, rgba(color, 0.95)); grd.addColorStop(0.22, rgba(color, 0.45));
  grd.addColorStop(0.6, rgba(color, 0.12)); grd.addColorStop(1, rgba(color, 0));
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  GLOW_CACHE[color] = c; return c;
}
function drawGlow(x, y, radius, color, alpha) {
  const c = glowSprite(color || '#ffffff');
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(c, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}
let VIGNETTE = null, SCANLINE = null;
function makePosters() {
  VIGNETTE = offCanvas(CW * SS, CH * SS);
  const v = VIGNETTE.getContext('2d');
  const grd = v.createRadialGradient(CW*SS/2, CH*SS/2, 90*SS, CW*SS/2, CH*SS/2, 360*SS);
  grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.65, 'rgba(0,0,0,.12)'); grd.addColorStop(1, 'rgba(0,0,0,.72)');
  v.fillStyle = grd; v.fillRect(0, 0, CW*SS, CH*SS);
  SCANLINE = offCanvas(4, 4); const s = SCANLINE.getContext('2d');
  s.fillStyle = 'rgba(255,255,255,.05)'; s.fillRect(0, 0, 4, 1);
}
makePosters();

// ---- 像素绘制助手 ----
function P(x, y, w, h, col) { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
function PL(x1, y1, x2, y2, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w || 1; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
function drawMatrix(mat, pal, x, y, sc, flip) {
  sc = sc || 1;
  for (let r = 0; r < mat.length; r++) {
    const row = mat[r];
    for (let i = 0; i < row.length; i++) {
      const ch = row[i], col = pal[ch];
      if (!col) continue;
      const px = flip ? (row.length - 1 - i) : i;
      P(x + px * sc, y + r * sc, sc, sc, col);
    }
  }
}
function roundRect(x, y, w, h, r, col, stroke) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  if (col) { ctx.fillStyle = col; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}

// ---- 职业精灵（12×14 像素矩阵） ----
const PLAYER_SPRITES = {
  xiuxian: { mat:['....2222....','...233332...','..23333332..','..23133132..','..23333332..','...211112...','..11222211..','.1122332211.','.1122332211.','..12233221..','...122221...','...11..11...','..11....11..','..1......1..'], pal:{ '1':'#2b6f80','2':'#aaffee','3':'#e8fffb','4':'#ffe9a8' } },
  wufu:    { mat:['....1111....','...122221...','..12222221..','..12333221..','..12222221..','..11111111..','.1122222211.','112222222211','112233332211','.1122222211.','..11111111..','...11..11...','..11....11..','.11......11.'], pal:{ '1':'#8a4a22','2':'#ffcc88','3':'#fff2d0' } },
  guixiu:  { mat:['...222222...','..22222222..','.2233333322.','.2232332322.','.2233333322.','..22222222..','...211112...','..11222211..','.1122222211.','.1122222211.','..12222221..','...122221...','..11....11..','.1........1.'], pal:{ '1':'#4a2b7a','2':'#cc99ff','3':'#f2e2ff' } },
  leifa:   { mat:['....2222....','...233332...','..23333332..','..23133132..','..23333332..','...211112...','..11222211..','.1122332211.','.1122332211.','..12233221..','...122221...','...11..11...','..11....11..','..1......1..'], pal:{ '1':'#8a7320','2':'#ffe477','3':'#fffbe0' } },
  jigong:  { mat:['...111111...','..12222221..','..12333321..','..12333321..','..12222221..','..11111111..','.1122222211.','.1122332211.','.1122332211.','..12233221..','...122221...','...11..11...','..11....11..','..1......1..'], pal:{ '1':'#7a4526','2':'#ffb47d','3':'#ffe0bf' } },
  fushi:   { mat:['....2222....','...233332...','..23333332..','..23133132..','..23333332..','...211112...','..11222211..','.1122332211.','.1122332211.','..12233221..','...122221...','...11..11...','..11....11..','..1......1..'], pal:{ '1':'#20566a','2':'#8deaff','3':'#e6ffff' } },
  yingsha: { mat:['...111111...','..12222221..','.1223333221.','.1223133221.','.1223333221.','..12222221..','...111111...','..11222211..','.1122332211.','.1122332211.','..12233221..','...122221...','..11....11..','..1......1..'], pal:{ '1':'#6a2148','2':'#ff8fd0','3':'#ffe3f3' } },
};
function drawPlayerSprite(p, x, y) {
  const sp = PLAYER_SPRITES[G.classId] || PLAYER_SPRITES.xiuxian;
  const t = G.time, bob = Math.round(Math.sin(t * 6) * (p.dashTimer > 0 ? 0 : 0.6));
  const flip = p.facing.x < 0;
  // 地面投影
  ctx.globalAlpha = .32; ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(x, y + 9, 7, 2.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  // 职业光晕 + 深色描边（提升像素角色辨识度）
  drawGlow(x, y, 22 + Math.sin(t * 3) * 2, CLASSES[G.classId].color, .4);
  const darkPal = {}; for (const k in sp.pal) darkPal[k] = '#040c18';
  const bx = Math.round(x - 6), by = Math.round(y - 7 + bob);
  for (const [ox, oy] of [[-1,0],[1,0],[0,-1],[0,1]]) drawMatrix(sp.mat, darkPal, bx+ox, by+oy, 1, flip);
  const blink = p.invuln > 0 && Math.floor(t * 18) % 2 === 0;
  if (blink) ctx.globalAlpha = .55;
  drawMatrix(sp.mat, sp.pal, bx, by, 1, flip);
  ctx.globalAlpha = 1;
  // 职业徽记 / 武器
  const c = CLASSES[G.classId].color;
  if (G.classId === 'xiuxian') {
    const a = t * 2.4;
    for (let i = 0; i < 3; i++) {
      const q = a + i * Math.PI * 2 / 3;
      drawGlow(x + Math.cos(q) * 13, y + Math.sin(q) * 10, 6, c, .5);
      P(x + Math.cos(q) * 13 - 1, y + Math.sin(q) * 10 - 1, 2, 2, '#e8fffb');
    }
  } else if (G.classId === 'wufu') { P(x - 10, y - 1, 3, 3, '#ffcc88'); P(x + 7, y - 1, 3, 3, '#ffcc88'); }
  else if (G.classId === 'leifa') { for (let i=0;i<2;i++) PL(x - 9 + i*18, y - 8, x - 7 + i*14, y - 3, rgba(c,.8), 1); }
  else if (G.classId === 'fushi') { ctx.strokeStyle = rgba(c, .6); ctx.lineWidth = 1; ctx.strokeRect(x - 9.5, y - 10.5, 19, 19); }
  else if (G.classId === 'jigong') { P(x - 11, y - 3, 3, 5, c); P(x + 8, y - 3, 3, 5, c); }
  else if (G.classId === 'yingsha') { drawGlow(x, y, 14, c, .18); }
  else if (G.classId === 'guixiu') { drawGlow(x, y - 9, 9, c, .3); }
}

// ---- 敌人像素造型（按 ai 模板 + 类型装饰） ----
function drawEnemyArt(e, x, y) {
  const t = G.time, c = e.color, dark = shade(c, .45), light = shade(c, 1.35);
  const bob = Math.sin(t * 5 + e.id * 30) * 0.8;
  const yy = y + bob;
  // 投影
  ctx.globalAlpha = .3; ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(x, y + e.r - 1, e.r * .8, 2.4, 0, 0, Math.PI*2); ctx.fill(); ctx.globalAlpha = 1;
  if (e.hidden || (e.buried)) { drawGlow(x, y, 12, c, .18); return; }
  P(x-e.r-1, yy-e.r-1, (e.r+1)*2, (e.r+1)*2, 'rgba(4,8,18,.62)');
  if (e.invuln || e.shieldHp > 0) drawGlow(x, y, e.r + 8, '#ffffff', .12);
  const ai = e.ai;
  if (ai === 'static' || e.type === 'core' || e.type === 'crystal') {
    const s = e.type === 'crystal' ? 1 : 0;
    ctx.save(); ctx.translate(x, yy); ctx.rotate(t * (s ? 1.2 : 0.6));
    P(-6,-6,12,12,dark); P(-4,-4,8,8,c); P(-2,-2,4,4,'#ffffff');
    ctx.restore();
    ctx.strokeStyle = rgba(c,.6); ctx.lineWidth=1; ctx.strokeRect(x-8.5, yy-8.5, 17, 17);
    drawGlow(x, yy, 16, c, .35);
  } else if (ai === 'turret' || ai === 'sniper' || ai === 'support' || ai === 'summon') {
    P(x-6, yy-4, 12, 9, dark); P(x-5, yy-3, 10, 7, c);
    P(x-3, yy-7, 6, 4, light); P(x-1, yy-6, 2, 2, '#ffffff');
    P(x-7, yy+4, 14, 2, shade(c,.6));
    if (ai === 'support') { P(x-1, yy-10, 2, 5, '#a8ff9f'); P(x-3, yy-8, 6, 2, '#a8ff9f'); }
    if (ai === 'sniper' && e.aimTimer > 0) { PL(x, yy, G.player.x, G.player.y, 'rgba(255,90,90,.55)', 1); }
    if (ai === 'summon') { drawGlow(x, yy, 14, c, .25); }
  } else if (ai === 'charge' || ai === 'dash' || ai === 'ghost' || ai === 'burrow') {
    ctx.save(); ctx.translate(x, yy); ctx.rotate(Math.atan2(e.dir ? e.dir.y : 0, e.dir ? e.dir.x : 1));
    P(-7,-4,14,8,dark); P(-5,-3,10,6,c);
    P(4,-2,4,4,light); P(5,-1,2,2,'#ffffff');
    P(-8,-5,3,3,shade(c,.7)); P(-8,2,3,3,shade(c,.7));
    ctx.restore();
    if (ai === 'ghost') ctx.globalAlpha = .72;
  } else if (ai === 'wander' || ai === 'splitter' || e.type === 'matriarch') {
    P(x-7, yy-7, 14, 14, dark); P(x-5, yy-5, 10, 10, c); P(x-3, yy-3, 6, 6, light);
    P(x-4, yy-4, 2, 2, '#ffffff'); P(x+2, yy-4, 2, 2, '#ffffff');
    P(x-1, yy+5, 2, 2, dark);
    if (e.type === 'shield' || e.shieldHp > 0) { ctx.strokeStyle='rgba(255,255,255,.75)'; ctx.strokeRect(x-8.5, yy-8.5, 17, 17); }
  } else if (ai === 'bomb') {
    const pulse = 1 + Math.sin(t * (e.chargeTimer > 0 ? 22 : 5)) * .12;
    ctx.save(); ctx.translate(x, yy); ctx.scale(pulse, pulse);
    P(-7,-7,14,14,dark); P(-5,-5,10,10,c); P(-2,-2,4,4,'#fff');
    P(-8,-1,2,2,light); P(6,-1,2,2,light);
    ctx.restore();
    drawGlow(x, yy, 14 + Math.sin(t*8)*2, c, .3);
    if (e.chargeTimer > 0) { ctx.strokeStyle='rgba(255,80,50,.5)'; ctx.lineWidth=1; ctx.beginPath(); ctx.arc(x,yy,(e.params&&e.params.radius)||44, 0, Math.PI*2); ctx.stroke(); }
  } else if (ai === 'orbit' || ai === 'pull' || ai === 'mirror') {
    ctx.save(); ctx.translate(x, yy); ctx.rotate(t * 1.5);
    P(-6,-6,12,12,dark); P(-4,-4,8,8,c); P(-2,-2,4,4,'#fff');
    for (let i=0;i<4;i++) { const a=i*Math.PI/2; P(Math.cos(a)*8-1, Math.sin(a)*8-1, 2,2, light); }
    ctx.restore();
    if (ai === 'pull') { ctx.strokeStyle=rgba(c,.3); ctx.beginPath(); ctx.arc(x,yy,18+Math.sin(t*3)*3,0,Math.PI*2); ctx.stroke(); }
  } else if (ai === 'shadow') {
    P(x-5, yy-7, 10, 12, '#222244'); P(x-4, yy-6, 8, 8, '#444466');
    P(x-3, yy-4, 2, 2, '#ff3333'); P(x+1, yy-4, 2, 2, '#ff3333');
    drawGlow(x, yy, 16, '#8844ff', .3);
  } else {
    // chase / shoot / mirror / default 圆形小怪
    P(x-5, yy-5, 10, 10, dark); P(x-4, yy-4, 8, 8, c);
    P(x-3, yy-2, 2, 2, '#ffffff'); P(x+1, yy-2, 2, 2, '#ffffff');
    P(x-2, yy+3, 4, 1, dark);
    if (ai === 'shoot') { P(x+4, yy-1, 3, 2, light); }
    if (e.type === 'leecher') { P(x-1, yy-8, 2, 3, light); }
    if (e.type === 'frostling') { drawGlow(x, yy, 12, '#8deaff', .25); }
  }
  ctx.globalAlpha = 1;
  // 预警圈（v0.9：暗色垫底 + 亮色描边，任意底色可读）
  if (e.chargeTimer > 0 && (ai === 'charge' || ai === 'dash')) {
    warnRing(x, yy, e.r + 7, '#ff6a44', 0.5 + Math.sin(t*26)*.3, 2);
  }
  // 状态图标
  let sx = x - 6;
  if (e.slowTimer > 0 || e.freezeTimer > 0) { P(sx, yy - e.r - 6, 3, 3, '#8deaff'); sx += 5; }
  if (e.burnTimer > 0) { P(sx, yy - e.r - 6, 3, 3, '#ff925e'); sx += 5; }
  if (e.vulnTimer > 0) { P(sx, yy - e.r - 6, 3, 3, '#c07aff'); }
  // 血条
  if (e.maxHp > 1 && !e.isBoss) {
    const w = Math.max(14, e.r * 2), bx = x - w/2, by = yy - e.r - 11;
    P(bx, by, w, 3, 'rgba(0,0,0,.75)');
    P(bx, by, Math.round(w * clamp(e.hp/e.maxHp,0,1)), 3, e.isAlly ? '#66ffcc' : (e.elite ? '#ffcc44' : '#ff5a5a'));
    P(bx, by, Math.round(w * clamp(e.hp/e.maxHp,0,1)), 1, 'rgba(255,255,255,.35)');
  }
}

// ---- v0.9 预警几何助手（纯渲染）：暗色垫底 + 亮色描边 ----
function warnRing(x, y, r, color, alpha, lw) {
  const w = lw || 2, a = clamp(alpha, 0, 1);
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(3,6,13,.82)'; ctx.lineWidth = w + 3.5; ctx.stroke();
  ctx.strokeStyle = rgba(color, a); ctx.lineWidth = w; ctx.stroke();
  ctx.restore();
}
function warnWedge(cx, cy, r, a0, a1, color, alpha, lw) {
  if (a1 - a0 < 0.01) return;
  const w = lw || 2, a = clamp(alpha, 0, 1);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a0, a1); ctx.closePath();
  ctx.fillStyle = 'rgba(4,7,15,.34)'; ctx.fill();
  ctx.fillStyle = rgba(color, .06 + .14 * a); ctx.fill();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(3,6,13,.85)'; ctx.lineWidth = w + 3.5; ctx.stroke();
  ctx.strokeStyle = rgba(color, a); ctx.lineWidth = w; ctx.stroke();
  ctx.restore();
}

// ---- Boss 像素造型 ----
function drawBossArt(e) {
  if (e.hidden || e.buried) return;
  const x = Math.round(e.x), y = Math.round(e.y), t = G.time, c = e.color;
  const R = e.r;
  ctx.globalAlpha = .35; ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(x, y + R*.8, R*.9, 6, 0, 0, Math.PI*2); ctx.fill(); ctx.globalAlpha = 1;
  drawGlow(x, y, R * 2.2, c, .3 + (e.phase - 1) * .08);
  // 阶段环
  ctx.strokeStyle = rgba(c, .35); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, R + 8 + Math.sin(t*2)*2, 0, Math.PI*2); ctx.stroke();
  if (e.phase >= 2) { ctx.strokeStyle = 'rgba(255,180,120,.35)'; ctx.beginPath(); ctx.arc(x, y, R + 13, t, t + Math.PI*1.4); ctx.stroke(); }
  if (e.phase >= 3) { ctx.strokeStyle = 'rgba(255,60,60,.6)'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(x, y, R + 17, -t*1.5, -t*1.5 + Math.PI*.8); ctx.stroke(); }
  ctx.save(); ctx.translate(x, y);
  const hp = shade(c, .55), li = shade(c, 1.4);
  switch (e.bossType) {
    case 'abyss': // 深渊之主：带角王座
      P(-16,-14,32,28,hp); P(-14,-12,28,24,c); P(-12,-20,8,8,c); P(4,-20,8,8,c);
      P(-10,-18,4,4,li); P(6,-18,4,4,li);
      P(-10,-6,7,7,'#fff'); P(3,-6,7,7,'#fff'); P(-8,-4,3,3,'#ff0000'); P(5,-4,3,3,'#ff0000');
      P(-8,8,16,4,hp); for(let i=0;i<4;i++) P(-7+i*4,9,2,2,'#fff');
      break;
    case 'void': // 虚空吞噬者：黑洞之眼
      P(-15,-15,30,30,hp); P(-12,-12,24,24,'#1a0530');
      ctx.fillStyle='#ffffff'; ctx.beginPath(); ctx.arc(0,0,8+Math.sin(t*3),0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#ff44ff'; ctx.beginPath(); ctx.arc(0,0,4,0,Math.PI*2); ctx.fill();
      for(let i=0;i<6;i++){ const a=t*.8+i*Math.PI/3; P(Math.cos(a)*18-2,Math.sin(a)*18-2,4,4,c); }
      break;
    case 'chaos': // 混沌核心：旋转方块
      ctx.rotate(t*.7); P(-14,-14,28,28,hp); P(-10,-10,20,20,c); P(-6,-6,12,12,'#ffeeaa');
      for(let i=0;i<4;i++){ const a=i*Math.PI/2; P(Math.cos(a)*16-2,Math.sin(a)*16-2,4,4,li); }
      break;
    case 'night': // 永夜君王：冠冕
      P(-15,-10,30,24,hp); P(-13,-8,26,20,c);
      P(-12,-20,5,12,'#ffcc44'); P(-3,-24,6,16,'#ffcc44'); P(6,-20,5,12,'#ffcc44');
      P(-9,-2,6,6,'#fff'); P(3,-2,6,6,'#fff'); P(-8,0,3,3,'#ff0000'); P(4,0,3,3,'#ff0000');
      break;
    case 'nameless': // 无名者：空白面具
      P(-14,-14,28,28,'#f6f6f6'); P(-12,-12,24,24,'#dddddd');
      P(-9,-5,6,6,'#222'); P(3,-5,6,6,'#222'); P(-8,-4,2,2,'#ff2222'); P(4,-4,2,2,'#ff2222');
      P(-6,8,12,3,'#bbb');
      ctx.strokeStyle='rgba(255,255,255,'+(.3+Math.sin(t*4)*.2)+')'; ctx.lineWidth=1; ctx.strokeRect(-17,-17,34,34);
      break;
    case 'ember': // 焚天炎魔
      P(-16,-12,32,26,'#8a2a10'); P(-13,-10,26,22,c);
      P(-14,-20,7,10,'#ffb055'); P(6,-20,7,10,'#ffb055');
      P(-9,-4,6,6,'#fff2b0'); P(3,-4,6,6,'#fff2b0'); P(-7,8,14,4,'#5a1c08');
      for(let i=0;i<5;i++){ const a=t*3+i*1.3; drawGlow(Math.cos(a)*15, Math.sin(a)*12-6, 7, '#ff8844', .4); }
      break;
    case 'frostking': // 霜皇
      for(let i=0;i<6;i++){ const a=i*Math.PI/3+t*.2; PL(0,0,Math.cos(a)*20,Math.sin(a)*20,rgba(c,.8),2); }
      P(-13,-13,26,26,'#2a6a8a'); P(-10,-10,20,20,c); P(-5,-5,10,10,'#ffffff');
      P(-8,-4,4,4,'#2266aa'); P(4,-4,4,4,'#2266aa');
      break;
    case 'clock': // 时之械神
      ctx.rotate(Math.sin(t)*.05); P(-15,-15,30,30,'#6a5620'); P(-12,-12,24,24,c);
      ctx.fillStyle='#2a2008'; ctx.beginPath(); ctx.arc(0,0,9,0,Math.PI*2); ctx.fill();
      PL(0,0,Math.cos(t*1.5)*7,Math.sin(t*1.5)*7,'#fff',2);
      PL(0,0,Math.cos(t*.4)*6,Math.sin(t*.4)*6,'#ffdd66',2);
      for(let i=0;i<8;i++){ const a=i*Math.PI/4; P(Math.cos(a)*17-2,Math.sin(a)*17-2,4,4,'#8a7320'); }
      break;
    case 'hydra': // 万相之蛇
      for(let i=0;i<3;i++){ const a=t*.6+i*Math.PI*2/3;
        PL(0,4,Math.cos(a)*20,Math.sin(a)*20-8,hp,6);
        P(Math.cos(a)*20-4,Math.sin(a)*20-12,8,8,c);
        P(Math.cos(a)*20-2,Math.sin(a)*20-10,2,2,'#fff');
      }
      P(-10,-6,20,18,hp); P(-7,-4,14,13,c); P(-4,-2,3,3,'#fff'); P(2,-2,3,3,'#fff');
      break;
  }
  ctx.restore();
  if (e.invuln || e.shieldHp > 0) {
    ctx.strokeStyle='rgba(255,255,255,.75)'; ctx.lineWidth=2; ctx.strokeRect(x-R-3, y-R-3, (R+3)*2, (R+3)*2);
    ctx.fillStyle='#fff'; ctx.font='bold 9px monospace'; ctx.textAlign='center';
    ctx.fillText(e.shieldHp>0 ? '盾 '+e.shieldHp : '无敌', x, y-R-10);
  }
  if (e.enraged) { ctx.strokeStyle='rgba(255,60,60,.85)'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(x,y,R+20+Math.sin(t*10)*2,0,Math.PI*2); ctx.stroke(); }
  if (e.castTimer > 0 && e.castDur > 0) {
    const prog = clamp(1 - e.castTimer / e.castDur, 0, 1);
    const immune = bossCastDR(e) >= 1;
    // 落点预警：读条开始时锁定，玩家靠走位/冲刺无敌帧规避（暗色垫底 + 亮色描边）
    const tg = e.castTarget;
    // 第二段连招是弹幕型 pattern，主技能的落点圈不再适用，避免错误预警
    if (e.castStage !== 2 && tg && (e.bossType === 'chaos' || e.bossType === 'frostking' || e.bossType === 'void')) {
      const rr = e.bossType === 'void' ? 56 : 46;
      ctx.fillStyle = 'rgba(4,7,15,.30)'; ctx.beginPath(); ctx.arc(tg.x, tg.y, rr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba('#ff5c5c', .06 + .12 * prog);
      ctx.beginPath(); ctx.arc(tg.x, tg.y, rr, 0, Math.PI * 2); ctx.fill();
      warnRing(tg.x, tg.y, rr * (1.25 - .25 * prog), '#ff5c5c', .35 + .45 * prog, 2);
    } else if (e.castStage !== 2 && tg && e.bossType === 'ember') {
      const dx = tg.x - e.x, dy = tg.y - e.y;
      for (let i = 1; i <= 3; i++) {
        const hx = clamp(e.x + dx * (i / 3), OX + 45, OX + ROOM_W * S - 45);
        const hy = clamp(e.y + dy * (i / 3), OY + 40, OY + ROOM_H * S - 40);
        warnRing(hx, hy, 30 * (1.2 - .2 * prog), '#ff7733', .25 + .5 * prog, 2);
      }
    } else if (e.castStage !== 2 && tg && (e.bossType === 'night' || e.bossType === 'nameless')) {
      warnRing(tg.x, tg.y, 26 * (1.3 - .3 * prog), '#ffe9a8', .25 + .45 * prog, 2);
    }
    // 扇形连招预警（v0.9）：第二段 fan 读条时朝锁定落点画出扇形；gap>0 时中央留缺角安全通道
    if (e.castStage === 2 && tg && typeof BOSS_CASTS !== 'undefined') {
      const castCfg = BOSS_CASTS[e.bossType];
      const pat = castCfg && castCfg.combo && castCfg.combo.pattern;
      if (pat && pat.type === 'fan') {
        const base = Math.atan2(tg.y - e.y, tg.x - e.x);
        const spread = pat.spread !== undefined ? pat.spread : .22;
        const gap = pat.gap || 0;
        const arc = pat.arc !== undefined ? pat.arc : Math.max(.6, (pat.n - 1) * spread + gap || 1.3);
        // 半径射到房间边界（上限约 300 逻辑像素）
        const dxb = Math.cos(base), dyb = Math.sin(base);
        let reach = 300;
        if (dxb > 1e-4) reach = Math.min(reach, (OX + ROOM_W * S - 10 - e.x) / dxb);
        else if (dxb < -1e-4) reach = Math.min(reach, (OX + 10 - e.x) / dxb);
        if (dyb > 1e-4) reach = Math.min(reach, (OY + ROOM_H * S - 8 - e.y) / dyb);
        else if (dyb < -1e-4) reach = Math.min(reach, (OY + 8 - e.y) / dyb);
        reach = clamp(reach, 50, 300);
        const arcNow = Math.min(arc, Math.max(gap + .16, arc * (.55 + .45 * prog)));
        const alpha = .22 + .5 * prog, fcol = '#ff5c5c';
        if (gap > 0) {
          const half = gap / 2, outer = arcNow / 2;
          if (outer > half + .01) {
            warnWedge(e.x, e.y, reach, base - outer, base - half, fcol, alpha, 2);
            warnWedge(e.x, e.y, reach, base + half, base + outer, fcol, alpha, 2);
          }
          // 安全通道：中央细虚线（向外流动）
          ctx.save();
          ctx.setLineDash([5, 4]); ctx.lineDashOffset = -G.time * 18;
          const r0 = R + 14, r1 = reach - 4;
          ctx.beginPath();
          ctx.moveTo(e.x + Math.cos(base) * r0, e.y + Math.sin(base) * r0);
          ctx.lineTo(e.x + Math.cos(base) * r1, e.y + Math.sin(base) * r1);
          ctx.strokeStyle = 'rgba(3,6,13,.8)'; ctx.lineWidth = 4; ctx.stroke();
          ctx.strokeStyle = rgba('#a8ffea', .45 + .4 * prog); ctx.lineWidth = 1.5; ctx.stroke();
          ctx.restore();
        } else {
          warnWedge(e.x, e.y, reach, base - arcNow / 2, base + arcNow / 2, fcol, alpha, 2);
        }
      }
    }
    // 威压环（技能名与减伤条统一绘制在顶部 Boss 血条下方，避免遮挡）
    warnRing(x, y, R + 32 * (1 - prog * .6), immune ? '#ff3b3b' : '#ffb347', .25 + .55 * prog, immune ? 4 : 3);
  }
  // v0.7 追击冲刺预警：虚线弹道 + 终点红圈（预警 0.5s）→ 冲刺阶段拉出残影轨迹
  if (e.chaseDash) {
    const cd = e.chaseDash;
    if (cd.tel > 0) {
      const prog = clamp(1 - cd.tel / .5, 0, 1);
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(3,6,13,.82)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cd.tx, cd.ty); ctx.stroke();
      ctx.strokeStyle = `rgba(255,70,60,${(.35 + .45 * prog).toFixed(3)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cd.tx, cd.ty); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      warnRing(cd.tx, cd.ty, 26 * (1.4 - .4 * prog), '#ff463c', .5 + .4 * prog, 2.5);
    } else if (cd.dashing > 0) {
      const dx = cd.tx - x, dy = cd.ty - y, d = Math.hypot(dx, dy) || 1;
      ctx.strokeStyle = 'rgba(255,70,60,.5)'; ctx.lineWidth = 3;
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath(); ctx.moveTo(x - dx / d * i * 14, y - dy / d * i * 14);
        ctx.lineTo(x - dx / d * (i * 14 + 12), y - dy / d * (i * 14 + 12)); ctx.stroke();
      }
    }
  }
  if (e.castRecovery > 0) {
    warnRing(x, y, R + 10, '#a8ffea', .5, 2);
  }
}
