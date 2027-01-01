#!/usr/bin/env python3
"""P0（暗影化身出生点）与深渊之主小怪上限的不变量校验。
用法: python3 verify_fixes.py [--html ../异象地牢_万象纪元.html]
"""
import argparse, asyncio, json, pathlib
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent

JS = r"""
({seedsBoss, seedsAbyss}) => {
  SIM_MODE = true; INPUT_OVERRIDE = null; G.replaying = false;
  G.classIndex = 0; G.classId = 'xiuxian';
  // 1) 无名者（第 5 层）：每个种子生成 5 层 Boss 房，检查暗影化身是否落在墙/可破坏箱里
  let checked = 0, badSpawn = 0;
  for (let s = 1; s <= seedsBoss; s++) {
    startGame(s); G.room = 4; generateRoom(5); // 无名者现在是第 5 层 Boss
    const dp = G.enemies.find(e => e.type === 'darkPlayer');
    if (!dp) { badSpawn++; continue; }
    checked++;
    if (circleHitsWall(dp.x, dp.y, dp.r)) badSpawn++;
  }
  // 2) 深渊之主：打到第 5 层，统计单局小怪峰值是否超过上限
  let maxMinions = 0, overCap = 0;
  for (let s = 1000; s < 1000 + seedsAbyss; s++) {
    G.classId = 'wufu'; G.classIndex = 1; startGame(s);
    G.room = 9; generateRoom(10); // 第 5 层已改为无名者，深渊之主移到第 10 层
    let i = 0, peak = 0;
    while (G.state !== 'dead' && G.room <= 10 && i < 7200) {
      if (G.state === 'reward') { botPickReward(); i++; continue; }
      if (G.state === 'specialReward') { botPickSpecial(); i++; continue; }
      const n = G.enemies.filter(e => e.type === 'minion' && !e.isAlly).length;
      if (n > peak) peak = n;
      const inp = botThink(); INPUT_OVERRIDE = { mx: inp.mx, my: inp.my };
      if (inp.dash && G.state === 'play' && G.player && G.player.dashCharges > 0 && G.player.dashTimer <= 0)
        startDash(inp.dash[0], inp.dash[1]);
      update(FIXED_DT); i++;
    }
    if (peak > maxMinions) maxMinions = peak;
    if (peak > ABYSS_MINION_CAP) overCap++;
  }
  SIM_MODE = false;
  return { darkPlayerRoomsChecked: checked, darkPlayerBadSpawn: badSpawn,
           abyssRuns: seedsAbyss, maxMinions, abyssOverCap: overCap, cap: ABYSS_MINION_CAP };
}
"""

async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", default=str(HERE.parent / "index.html"))
    ap.add_argument("--seeds-boss", type=int, default=200)
    ap.add_argument("--seeds-abyss", type=int, default=20)
    a = ap.parse_args()
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page()
        await pg.goto(pathlib.Path(a.html).resolve().as_uri()); await pg.wait_for_timeout(200)
        r = await pg.evaluate(JS, {"seedsBoss": a.seeds_boss, "seedsAbyss": a.seeds_abyss})
        await b.close()
    print(json.dumps(r, ensure_ascii=False, indent=1))
    ok = r["darkPlayerBadSpawn"] == 0 and r["abyssOverCap"] == 0
    print("PASS" if ok else "FAIL")
    raise SystemExit(0 if ok else 1)

if __name__ == "__main__":
    asyncio.run(main())
