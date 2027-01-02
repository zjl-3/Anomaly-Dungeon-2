'use strict';
// ============================================================
//  全局状态
//  职责：唯一全局游戏状态对象 G 及模拟/回放开关、固定时间步长
//  依赖（全局）：无（纯数据定义）
//  暴露（全局）：G, SIM_MODE, INPUT_OVERRIDE, FIXED_DT
// ============================================================
// ============================================================
//  全局状态
// ============================================================
const G = {
  state: 'title', room: 1, grid: [], player: null,
  enemies: [], bullets: [], particles: [], mines: [], hazards: [], rings: [], floaters: [], motes: [],
  anomalies: [], anomalyLevels: {}, synergies: [],
  specials: [], specialLevels: {}, globalLevel: 0, curses: [],
  rewardChoices: [], rewardSelected: [], specialChoices: [],
  shake: 0, shakeDirX: 0, shakeDirY: 0, shakeDirTime: 0, time: 0, kills: 0, clearTimer: 0.5,
  pausePrevState: 'play', rewardTimer: null, rewardTimerSuspended: false,
  roomElapsed: 0, stuckTimer: 0, lastEnemyCount: 0,
  staleTimer: 0, lastRoomHp: 0, decayTick: 0, decayNotified: false,
  bossIntroTimer: 0, flash: 0, flashColor: '#ffffff', slowmoTimer: 0, hitStop: 0, bossPressure: 0, heartTimer: 0,
  gravitySource: null, nightDomain: false,
  classIndex: 0, classId: 'xiuxian', classLevel: 1, spirit: 0, auraTimer: 0, pathProgress: 0,
  specialMode: 'normal', pendingReplaceId: null, specialPrevChoices: null,
  breakDrops: 0, roomKills: 0, roomHeals: 0, roomTempLevelPenalty: {},
  theme: 0, roomIntro: 0, lastSynergies: [], banner: null,
  cdRefundCount: 0, totems: [], combo: 0, comboTimer: 0,
  seed: 0, dashQueued: false, dashPoint: null, simStep: 0,
  dashBufFrame: -1, dashBufDx: 0, dashBufDy: 0, ultBufFrame: -1,
  dmgBy: { dash:0, bullet:0, explode:0, ally:0, other:0 }, dashStats: { count:0, hit:0 },
  bosses: [], curBoss: null, rec: null, lastReplay: null, replaying: false,
  ultCharge: 0, ultUses: 0, ultCd: 0, ultQueued: false, ultCasts: 0, ultByClass: {},
  ultCritReady: false, ultCritTimer: 0, turretBoost: 0, shadeBoost: 0,
  stats: { dmgDealt: 0, dmgTaken: 0, bestCombo: 0 },
};
// SIM_MODE = true 时不渲染、不弹 DOM、不播音效，供批量模拟使用
let SIM_MODE = false;
let INPUT_OVERRIDE = null;   // {mx,my}：回放 / 模拟时替代键鼠与摇杆输入
const FIXED_DT = 1 / 60;
