'use strict';
// ============================================================
//  启动装配 —— 原单文件版 index.html 末尾的自动化预览入口（原样搬移）
//  用法：?autotest 直接开局并预置 N 个异象（?autotest&n=12），
//        供浏览器控制台驱动 AnomalySim 批量模拟与 QA 脚本复现。
// ============================================================
if (location.search.indexOf('autotest') >= 0) {
  selectClass(0); startGame();
  const ids = Object.keys(ANOMALIES).slice(0, parseInt((location.search.match(/n=(\d+)/) || [])[1] || '8'));
  for (const id of ids) { G.anomalyLevels[id] = 1; G.anomalies.push(id); }
  checkSynergies(false); generateRoom(G.room);
}
