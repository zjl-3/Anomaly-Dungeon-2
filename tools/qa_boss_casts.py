#!/usr/bin/env python3
"""v0.5 QA：Boss 非弹幕读条技能、打断机制与高层召唤/治疗收敛。"""
import argparse, asyncio, json, pathlib, sys
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent

JS = r"""
() => {
  const out = {};
  SIM_MODE = true; INPUT_OVERRIDE = null;
  out.castCoverage = BOSSES.every(b => BOSS_CASTS[b.type] && BOSS_CASTS[b.type].name && BOSS_CASTS[b.type].dur > 0);
  const casts = {};
  for (let i = 0; i < BOSSES.length; i++) {
    const b = BOSSES[i], room = (i + 1) * 5;
    startGame(4321 + i); G.room = room - 1; generateRoom(room);
    const boss = G.enemies.find(e => e.isBoss);
    if (!boss) { casts[b.type] = { error: 'boss not spawned' }; continue; }
    boss.entering = false; boss.transition = 0; boss.hidden = false; boss.invuln = false;
    boss.abyssWindow = 0; boss.castCd = 0; boss.stunTimer = 0;
    startBossCast(boss);
    const started = boss.castTimer > 0 && boss.castName === BOSS_CASTS[b.type].name;
    const canInterrupt = interruptBossCast(boss);
    const interrupted = canInterrupt && boss.castTimer === 0 && boss.stunTimer > 0;
    boss.stunTimer = 0; boss.castCd = 0; boss.invuln = false;
    startBossCast(boss);
    resolveBossCast(boss);
    const resolved = boss.castTimer === 0 && boss.castName === '';
    casts[b.type] = { started, interrupted, resolved };
  }
  out.casts = casts;
  // 冲刺命中打断（实际伤害管线）
  startGame(7777); G.room = 4; generateRoom(5);
  const nb = G.enemies.find(e => e.isBoss);
  nb.entering = false; nb.hidden = false; nb.invuln = false; nb.castCd = 0;
  startBossCast(nb);
  damageEnemy(nb, 1, false, 'dash');
  out.dashInterrupt = nb.castTimer === 0 && nb.stunTimer > 0;
  // 控制型大招打断
  startGame(7778); G.room = 14; generateRoom(15);
  const cb = G.enemies.find(e => e.isBoss);
  cb.entering = false; cb.invuln = false; cb.castCd = 0;
  startBossCast(cb);
  ultControl(cb, 1, 2);
  out.ultInterrupt = cb.castTimer === 0 && cb.stunTimer > 0;
  // 高层召唤上限
  startGame(8888); G.room = 28; generateRoom(29);
  for (const e of G.enemies.slice()) if (SUMMON_TYPES.has(e.type)) e.dead = true;
  let spawned = 0;
  for (let i = 0; i < 40; i++) if (spawnRoomSummon('swarmlet', G.player.x + 60, G.player.y)) spawned++;
  out.summonCap = { cap: ROOM_SUMMON_CAP, count: roomSummonCount(), attempts: spawned,
                    ok: roomSummonCount() === ROOM_SUMMON_CAP && spawned === ROOM_SUMMON_CAP };
  // 治疗随层数衰减 + 次数上限
  startGame(9999);
  const hLow = spawnEnemy('healer', 5), hHigh = spawnEnemy('healer', 30);
  out.healDecay = { lowHeals: hLow.healsLeft, highHeals: hHigh.healsLeft, ok: hHigh.healsLeft < hLow.healsLeft };
  SIM_MODE = false;
  return out;
}
"""

async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", default=str(HERE.parent / "index.html"))
    args = ap.parse_args()
    html = pathlib.Path(args.html).resolve()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(html.as_uri())
        await pg.wait_for_timeout(250)
        r = await pg.evaluate(JS)
        await b.close()
    r["pageErrors"] = errs
    print(json.dumps(r, ensure_ascii=False, indent=1))
    ok = (r["castCoverage"] and r["dashInterrupt"] and r["ultInterrupt"]
          and r["summonCap"]["ok"] and r["healDecay"]["ok"] and not errs
          and all(v.get("started") and v.get("interrupted") and v.get("resolved")
                  for v in r["casts"].values()))
    print("PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    asyncio.run(main())
