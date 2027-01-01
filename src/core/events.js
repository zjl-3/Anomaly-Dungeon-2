'use strict';
// ============================================================
//  事件总线 —— 借鉴 lila_rl（纯 ECS + 事件总线）与 emberdeep 的系统解耦思路
//  职责：为跨模块通知提供单向发布/订阅通道（如 boss 入场、层切换、玩家死亡
//        等未来扩展点），表现层与工具层可订阅，玩法核心不依赖订阅结果。
//  约定（确定性红线）：emit 仅做通知，禁止在事件回调内消费 rnd() 改变随机流，
//        禁止借事件改写核心判定结果；事件异常被隔离，不影响主循环。
//  暴露：Events.on(type, fn) / Events.emit(type, payload) / Events.clear(type?)
// ============================================================
const Events = (() => {
  const map = new Map();            // type -> Set<handler>
  return {
    /** 订阅事件，返回取消订阅函数 */
    on(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
      return () => map.get(type) && map.get(type).delete(fn);
    },
    /** 发布事件：逐个调用订阅者，单个回调异常不影响其他订阅者 */
    emit(type, payload) {
      const s = map.get(type);
      if (!s) return;
      for (const fn of s) {
        try { fn(payload); } catch (e) { console.error('[Events] 回调异常:', type, e); }
      }
    },
    /** 清空指定类型（缺省全部） */
    clear(type) { if (type) map.delete(type); else map.clear(); },
  };
})();
