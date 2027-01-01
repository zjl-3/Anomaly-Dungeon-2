'use strict';
// ============================================================
//  常量 / 平衡参数
//  职责：定义画布尺寸、触摸检测、房间网格、墙体类型及全局平衡参数
//  依赖（全局）：navigator / window / matchMedia（浏览器环境）
//  暴露（全局）：CW, CH, SS, IS_TOUCH, S, ROOM_W, ROOM_H, OX, OY, WALL, BREAKABLE, DASH_TIME, JOY_RADIUS, MAX_ANOMALY_LEVEL, MAX_GLOBAL_LEVEL, MAX_SPECIAL_SLOTS, MAX_SPECIAL_LEVEL, BAL
// ============================================================
// ============================================================
//  常量 / 平衡参数
// ============================================================
const CW = 560, CH = 340, SS = 2;         // 逻辑画布 / 超采样倍率
const IS_TOUCH = (typeof navigator !== 'undefined') && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window) && window.matchMedia('(pointer: coarse)').matches;
const S = 26, ROOM_W = 20, ROOM_H = 10;
const OX = (CW - ROOM_W * S) / 2, OY = 48;
const WALL = 1, BREAKABLE = 2;
const DASH_TIME = 0.14, JOY_RADIUS = 55;
const MAX_ANOMALY_LEVEL = 3, MAX_GLOBAL_LEVEL = 4;
const MAX_SPECIAL_SLOTS = 2, MAX_SPECIAL_LEVEL = 3;
const BAL = {
  dashBase: 3, dashDist: 112, dashCd: 0.72, dashInvuln: 0.06,
  moveSpeed: 150, enemyContactInvuln: 1.0,
  dmgCapBase: 26, dmgCapPerRoom: 1.5, pctCap: 2.8,
  bossHitRatio: 0.16,        // Boss 单次受伤不超过最大生命的比例
  // 后期成长：血量线性 + 二次项，避免后期被一刀清场
  enemyHpRoom: 0.05, enemyHpQuad: 0.0045, enemyHpStep: 3,
  bossHpBase: 44, bossHpLv: 36, bossHpQuad: 14,
  enemyDmgStep: 9,           // 每 9 层敌人/Boss 伤害 +1
  enemyRateRoom: 0.03, enemySpeedRoom: 0.015,
  healPerRoom: 3,
};
