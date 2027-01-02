#!/usr/bin/env python3
"""批量模拟结果汇总：按职业输出通关率（含 Wilson 95% 置信区间）、超时率、中位到达层、死亡层与 Boss 通过率。

用法:
  python3 tools/sim_summary.py data/results_v08.json
  python3 tools/sim_summary.py a.json --compare b.json   # 并排对比两份结果
"""
import argparse
import json
import math
import statistics as st
import sys
from collections import Counter, defaultdict


def wilson(k, n, z=1.96):
    if n == 0:
        return (0.0, 0.0)
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (max(0.0, c - h) * 100, min(1.0, c + h) * 100)


def summarize(rs):
    by = defaultdict(list)
    for r in rs:
        by[r["classId"]].append(r)
    rows = []
    for c, v in by.items():
        n = len(v)
        win = sum(1 for x in v if x["completed"])
        lo, hi = wilson(win, n)
        rows.append({
            "class": c, "n": n, "win": win, "winPct": win / n * 100, "ci": (lo, hi),
            "timeoutPct": sum(1 for x in v if x.get("timedOut")) / n * 100,
            "deadPct": sum(1 for x in v if x["dead"]) / n * 100,
            "medRoom": st.median([x["roomsCleared"] for x in v]),
            "medDmg": st.median([x["dmgDealt"] for x in v]),
        })
    return rows, by


def print_table(rows, by):
    print(f"{'职业':<10}{'局数':>5}{'通关%':>8}{'95%区间':>16}{'超时%':>7}{'死亡%':>7}{'中位层':>7}{'中位伤害':>10}")
    for r in rows:
        lo, hi = r["ci"]
        print(f"{r['class']:<10}{r['n']:>5}{r['winPct']:>8.1f}{f'[{lo:.1f},{hi:.1f}]':>16}"
              f"{r['timeoutPct']:>7.1f}{r['deadPct']:>7.1f}{r['medRoom']:>7.1f}{r['medDmg']:>10.0f}")
    tot = sum(r["win"] for r in rows)
    n = sum(r["n"] for r in rows)
    print(f"{'合计':<10}{n:>5}{tot / n * 100:>8.1f}{'':>16}{'':>7}{'':>7}    通关 {tot}/{n}")
    print("Boss 层通过率（到达该层为分母）:")
    rooms = sorted({b["room"] for v in by.values() for x in v for b in x["bosses"]})
    for room in rooms:
        arr = [b for v in by.values() for x in v for b in x["bosses"] if b["room"] == room]
        if arr:
            print(f"  第 {room:>2} 层: 到达 {len(arr):>4}  通过率 {sum(1 for b in arr if b['cleared']) / len(arr) * 100:5.1f}%")
    print("死亡层 Top3（各职业）:")
    for c, v in by.items():
        top = Counter(x["deathRoom"] for x in v if x["deathRoom"]).most_common(3)
        print(f"  {c:<9} " + "  ".join(f"第{room}层×{cnt}" for room, cnt in top))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("json")
    ap.add_argument("--compare", default=None, help="另一份结果，做通关率对比")
    args = ap.parse_args()
    rows, by = summarize(json.load(open(args.json)))
    print_table(rows, by)
    if args.compare:
        rows2, _ = summarize(json.load(open(args.compare)))
        m2 = {r["class"]: r for r in rows2}
        print("\n对比（基线 → 当前，通关率）:")
        for r in rows:
            o = m2.get(r["class"])
            if o:
                print(f"  {r['class']:<10} {o['winPct']:5.1f}% → {r['winPct']:5.1f}%  (Δ {r['winPct'] - o['winPct']:+.1f}pp)")


if __name__ == "__main__":
    main()
