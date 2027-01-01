#!/usr/bin/env python3
"""批量模拟器：用无头 Chromium 驱动「异象地牢·万象纪元」内置的 AnomalySim.runBatch。
用法: python3 run_batch.py --runs 30 --max-room 30 --base-seed 1000 --out results.json
输出: results.json（逐局明细） + results.csv（逐局一行，便于表格分析）
"""
import argparse, asyncio, csv, json, pathlib, sys, time
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent
DEFAULT_HTML = HERE.parent / "index.html"

def to_csv_rows(results):
    rows = []
    for r in results:
        db = r.get("dmgBy") or {}
        total = max(1, r.get("dmgDealt") or 0)
        rows.append({
            "classId": r["classId"], "seed": r["seed"], "completed": int(bool(r["completed"])),
            "dead": int(bool(r["dead"])), "reachedRoom": r["reachedRoom"], "roomsCleared": r["roomsCleared"],
            "deathRoom": r["deathRoom"] if r["deathRoom"] is not None else "",
            "gameSec": r["gameSec"], "timeMin": r["timeMin"], "kills": r["kills"], "classLevel": r["classLevel"],
            "anomalies": r["anomalies"], "synergyCount": r["synergyCount"], "specials": r["specials"], "curses": r["curses"],
            "dmgDealt": r["dmgDealt"], "dmgTaken": r["dmgTaken"],
            "dashPct": round(100 * db.get("dash", 0) / total, 1),
            "bulletPct": round(100 * db.get("bullet", 0) / total, 1),
            "explodePct": round(100 * db.get("explode", 0) / total, 1),
            "allyPct": round(100 * db.get("ally", 0) / total, 1),
            "otherPct": round(100 * db.get("other", 0) / total, 1),
            "dashCount": r["dashCount"], "dashMiss": r["dashMiss"],
            "dashMissPct": round(100 * r["dashMiss"] / max(1, r["dashCount"]), 1),
            "bosses": "|".join(f"{b['room']}:{b['type']}:{'C' if b['cleared'] else 'F'}" for b in r["bosses"]),
        })
    return rows

async def main_async(args):
    html = pathlib.Path(args.html).resolve()
    if not html.exists():
        sys.exit(f"HTML not found: {html}")
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(html.as_uri())
        await page.wait_for_timeout(300)
        classes = [c.strip() for c in args.classes.split(",") if c.strip()]
        all_results = []
        t0 = time.time()
        for ci, cls in enumerate(classes):
            r = await page.evaluate(
                """({cls, runs, baseSeed, maxRoom, maxSec}) =>
                    AnomalySim.runBatch({classes:[cls], runsPerClass:runs, baseSeed, maxRoom, maxSec})""",
                {"cls": cls, "runs": args.runs, "baseSeed": args.base_seed, "maxRoom": args.max_room, "maxSec": args.max_sec},
            )
            all_results.extend(r)
            print(f"[{ci+1}/{len(classes)}] {cls}: {len(r)} runs, {time.time()-t0:.1f}s elapsed", flush=True)
        await browser.close()
    out = pathlib.Path(args.out)
    out.write_text(json.dumps(all_results, ensure_ascii=False, indent=1), encoding="utf-8")
    csv_path = out.with_suffix(".csv")
    rows = to_csv_rows(all_results)
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader(); w.writerows(rows)
    print(f"wrote {out} ({len(all_results)} runs) and {csv_path}")
    if errors:
        print("PAGE ERRORS:", errors[:5])

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", default=str(DEFAULT_HTML))
    ap.add_argument("--classes", default="xiuxian,wufu,guixiu,leifa,jigong,fushi,yingsha")
    ap.add_argument("--runs", type=int, default=30)
    ap.add_argument("--base-seed", type=int, default=1000)
    ap.add_argument("--max-room", type=int, default=30)
    ap.add_argument("--max-sec", type=int, default=1200)
    ap.add_argument("--out", default=str(HERE / "results.json"))
    args = ap.parse_args()
    asyncio.run(main_async(args))
