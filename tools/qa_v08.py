#!/usr/bin/env python3
"""v0.8 QA：跨局确定性回归、每局状态残留、输入缓冲窗口。

背景：v0.7 及之前 startGame() 未重置 hitStop / bossPressure / heartTimer / deathBlastColor，
同一页面连续跑多局时第二局起结果与第一局不一致（hitStop 会缩放 dt），同线程批量模拟因此不可复现。
本脚本用旧版会分歧的五个 (职业, 种子) 作为回归用例，并要求每项 PASS。
"""
import argparse
import asyncio
import json
import pathlib
import sys

from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent

JS_DETERMINISM = r"""
() => {
  const out = { cases: [], reset: {}, buffer: {}, pageErrors: [] };
  // 1) 跨局确定性：先跑一局别的（制造残留），再对同一 (职业, 种子) 连跑两次
  AnomalySim.runOne({ classId: 'wufu', seed: 1002, maxRoom: 30, maxSec: 1200 });
  const cases = [['xiuxian', 1024], ['wufu', 1024], ['wufu', 1025], ['jigong', 1002], ['jigong', 1003]];
  for (const [cls, seed] of cases) {
    const a = AnomalySim.runOne({ classId: cls, seed, maxRoom: 30, maxSec: 1200 });
    const b = AnomalySim.runOne({ classId: cls, seed, maxRoom: 30, maxSec: 1200 });
    out.cases.push({ cls, seed, same: JSON.stringify(a) === JSON.stringify(b), reached: a.reachedRoom });
  }
  out.deterministic = out.cases.every(c => c.same);

  // 2) startGame 必须清零全部跨局计时/演出字段
  AnomalySim.runOne({ classId: 'wufu', seed: 1002, maxRoom: 30, maxSec: 1200 });
  startGame(4242);
  out.reset = {
    hitStop: G.hitStop, bossPressure: G.bossPressure, heartTimer: G.heartTimer,
    deathBlasts: G.deathBlasts, deathBlastColor: G.deathBlastColor,
    shakeDirTime: G.shakeDirTime, dashBufFrame: G.dashBufFrame, ultBufFrame: G.ultBufFrame,
  };
  out.resetOk = G.hitStop === 0 && G.bossPressure === 0 && G.heartTimer === 0
    && !G.deathBlasts && G.deathBlastColor == null
    && G.shakeDirTime === 0 && G.dashBufFrame === -1 && G.ultBufFrame === -1;

  // 3) 输入缓冲：冷却中按冲刺 → 9 帧(150ms)窗口内条件满足时自动释放，方向在按下瞬间冻结
  for (const k in keys) keys[k] = false;
  startGame(4242); G.state = 'play'; G.enemies = []; G.clearTimer = 99;
  let p = G.player;
  p.dashCharges = 1; p.dashTimer = 0.05; p.dashCount = 0;
  p.facing = { x: 1, y: 0 };
  queueDash({ x: p.x + 100, y: p.y });   // 冲刺点向右
  keys['a'] = true;                      // 键位立刻反向，方向应仍为右
  let firedAt = -1;
  for (let i = 0; i < 12; i++) { fixedStep(); if (firedAt < 0 && p.dashCount > 0) firedAt = i; }
  keys['a'] = false;
  out.buffer.dash = { fired: p.dashCount === 1, firedAtFrame: firedAt,
    dirX: +p.dashDir.x.toFixed(3), dirY: +p.dashDir.y.toFixed(3) };
  out.buffer.dashOk = p.dashCount === 1 && firedAt >= 0 && firedAt < 9 && p.dashDir.x > 0.99;

  // 3a) 大招冷却中按下：窗口内就绪则释放一次
  startGame(4243); G.state = 'play'; G.enemies = []; G.clearTimer = 99;
  G.ultCharge = 100; G.ultCd = 0.05; G.ultUses = 0; G.ultCasts = 0;
  queueUlt();
  let uf = -1;
  for (let i = 0; i < 12; i++) { fixedStep(); if (uf < 0 && G.ultCasts > 0) uf = i; }
  out.buffer.ult = { casts: G.ultCasts, firedAtFrame: uf };
  out.buffer.ultOk = G.ultCasts === 1 && uf >= 0 && uf < 9;

  // 3b) 次数用尽 / 能量不足：缓冲不得绕过校验
  startGame(4244); G.state = 'play'; G.enemies = []; G.clearTimer = 99;
  G.ultCharge = 100; G.ultCd = 0; G.ultUses = ULT_MAX_USES; G.ultCasts = 0;
  queueUlt();
  for (let i = 0; i < 12; i++) fixedStep();
  out.buffer.ultExhausted = { casts: G.ultCasts };
  startGame(4245); G.state = 'play'; G.enemies = []; G.clearTimer = 99;
  G.ultCharge = 40; G.ultCd = 0; G.ultUses = 0; G.ultCasts = 0;
  queueUlt();
  for (let i = 0; i < 12; i++) fixedStep();
  out.buffer.ultNotReady = { casts: G.ultCasts, bufFrame: G.ultBufFrame };
  out.buffer.guardOk = out.buffer.ultExhausted.casts === 0 && out.buffer.ultNotReady.casts === 0
    && out.buffer.ultNotReady.bufFrame === -1;

  return out;
}
"""


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", default=str(HERE.parent / "index.html"))
    args = ap.parse_args()
    html = pathlib.Path(args.html).resolve()
    errs = []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page()
        page.on("pageerror", lambda e: errs.append(str(e)))
        await page.goto(html.as_uri())
        await page.wait_for_timeout(400)
        out = await page.evaluate(JS_DETERMINISM)
        out["pageErrors"] = errs
        await browser.close()

    print(json.dumps(out, ensure_ascii=False, indent=1))
    ok = out["deterministic"] and out["resetOk"] and out["buffer"]["dashOk"] \
        and out["buffer"]["ultOk"] and out["buffer"]["guardOk"] and not errs
    print("PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    asyncio.run(main())
