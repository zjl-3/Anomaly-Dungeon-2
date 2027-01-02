#!/usr/bin/env python3
"""v0.8 性能探针：无头 Chromium 加载游戏，测 600 帧 rAF 帧间隔 / JS 主线程耗时 / 特效峰值数量。

用法：
  python3 tools/perf_probe.py [--html index.html] [--frames 600] [--settle 1500]
                              [--n 12] [--seed 12345] [--json]
"""
import argparse, asyncio, json, pathlib, sys
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent

PROBE_JS = r"""
async ({ frames, settle }) => {
  await new Promise(r => setTimeout(r, settle));
  // 包装 fixedStep / render，统计每帧 JS 主线程耗时（失败则退回 0）
  let jsAcc = 0, wrapped = true;
  const origRender = window.render, origStep = window.fixedStep;
  try {
    if (typeof origRender === 'function') {
      window.render = function () {
        const t0 = performance.now();
        try { return origRender.apply(this, arguments); }
        finally { jsAcc += performance.now() - t0; }
      };
    } else wrapped = false;
    if (typeof origStep === 'function') {
      window.fixedStep = function () {
        const t0 = performance.now();
        try { return origStep.apply(this, arguments); }
        finally { jsAcc += performance.now() - t0; }
      };
    }
  } catch (e) { wrapped = false; }

  const intervals = [], jsTimes = [];
  const peaks = { particles: 0, rings: 0, floaters: 0, motes: 0 };
  let prev = await new Promise(r => requestAnimationFrame(r));
  let jsPrev = jsAcc;
  for (let i = 0; i < frames; i++) {
    const now = await new Promise(r => requestAnimationFrame(r));
    intervals.push(now - prev);
    const dtJs = jsAcc - jsPrev; jsPrev = jsAcc;
    jsTimes.push(dtJs);
    prev = now;
    if (typeof G !== 'undefined') {
      if (G.particles && G.particles.length > peaks.particles) peaks.particles = G.particles.length;
      if (G.rings && G.rings.length > peaks.rings) peaks.rings = G.rings.length;
      if (G.floaters && G.floaters.length > peaks.floaters) peaks.floaters = G.floaters.length;
      if (G.motes && G.motes.length > peaks.motes) peaks.motes = G.motes.length;
    }
  }
  try { if (origRender) window.render = origRender; if (origStep) window.fixedStep = origStep; } catch (e) {}
  return { intervals, jsTimes, peaks, wrapped: wrapped && typeof origRender === 'function' };
}
"""


def pct(sorted_vals, p):
    if not sorted_vals:
        return 0.0
    if len(sorted_vals) == 1:
        return sorted_vals[0]
    k = (len(sorted_vals) - 1) * p
    f = int(k)
    c = min(f + 1, len(sorted_vals) - 1)
    return sorted_vals[f] + (sorted_vals[c] - sorted_vals[f]) * (k - f)


def summarize(res):
    iv = res.get("intervals") or []
    js = res.get("jsTimes") or []
    if not iv:
        return {"fps": 0, "p50": 0, "p95": 0, "p99": 0, "longFrameRatio": 0,
                "jsAvg": 0, "jsP95": 0, "peaks": res.get("peaks", {}), "frames": 0}
    s_iv, s_js = sorted(iv), sorted(js)
    mean_iv = sum(iv) / len(iv)
    return {
        "frames": len(iv),
        "fps": round(1000.0 / mean_iv, 2) if mean_iv > 0 else 0,
        "p50": round(pct(s_iv, 0.50), 2),
        "p95": round(pct(s_iv, 0.95), 2),
        "p99": round(pct(s_iv, 0.99), 2),
        "longFrameRatio": round(sum(1 for x in iv if x > 25) / len(iv), 4),
        "jsAvg": round(sum(js) / len(js), 3),
        "jsP95": round(pct(sorted(s_js), 0.95), 3),
        "peaks": res.get("peaks", {}),
    }


async def main():
    ap = argparse.ArgumentParser(description="v0.8 性能探针")
    ap.add_argument("--html", default=str(HERE.parent / "index.html"))
    ap.add_argument("--frames", type=int, default=600)
    ap.add_argument("--settle", type=int, default=1500, help="开局后等待毫秒数")
    ap.add_argument("--n", type=int, default=12)
    ap.add_argument("--seed", type=int, default=12345)
    ap.add_argument("--json", action="store_true", help="只输出 JSON")
    args = ap.parse_args()

    html = pathlib.Path(args.html).resolve()
    if not html.exists():
        print(f"找不到 {html}", file=sys.stderr)
        sys.exit(2)
    url = f"{html.as_uri()}?autotest&n={args.n}&seed={args.seed}"

    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={"width": 1280, "height": 720})
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        await page.goto(url)
        res = await page.evaluate(PROBE_JS, {"frames": args.frames, "settle": args.settle})
        await browser.close()

    out = summarize(res)
    out["html"] = str(html)
    out["pageErrors"] = len(errs)
    if args.json:
        print(json.dumps(out, ensure_ascii=False))
        return
    pk = out["peaks"]
    print("=== v0.8 perf_probe ===")
    print(f"html: {html}  frames: {out['frames']}  (seed={args.seed}, n={args.n})")
    print(f"均值 FPS      : {out['fps']}")
    print(f"帧间隔 p50    : {out['p50']} ms")
    print(f"帧间隔 p95    : {out['p95']} ms")
    print(f"帧间隔 p99    : {out['p99']} ms")
    print(f"长帧(>25ms)   : {out['longFrameRatio']*100:.2f}%")
    print(f"JS 主线程均值 : {out['jsAvg']} ms  (p95 {out['jsP95']} ms)")
    print(f"峰值数量      : particles={pk.get('particles',0)} rings={pk.get('rings',0)} "
          f"floaters={pk.get('floaters',0)} motes={pk.get('motes',0)}")
    if errs:
        print(f"pageerror: {len(errs)} 条")


if __name__ == "__main__":
    asyncio.run(main())
