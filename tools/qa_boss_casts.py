#!/usr/bin/env python3
"""v0.6 QA：Boss 霸体读条（不可打断/分层减伤与免疫/落点锁定/破绽窗）与高层收敛。"""
import argparse, asyncio, json, pathlib, sys
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent

JS = r"""
() => {
  const out = {};
  SIM_MODE = true; INPUT_OVERRIDE = null;
  out.castCoverage = BOSSES.every(b => BOSS_CASTS[b.type] && BOSS_CASTS[b.type].name && BOSS_CASTS[b.type].dur > 0);

  // 1) 9 位 Boss 读条可启动、不可打断、可释放，含分层减伤/免疫
  const casts = {};
  for (let i = 0; i < BOSSES.length; i++) {
    const b = BOSSES[i], room = (i + 1) * 5;
    startGame(4321 + i); G.room = room - 1; generateRoom(room);
    const boss = G.enemies.find(e => e.isBoss);
    if (!boss) { casts[b.type] = { error: 'boss not spawned' }; continue; }
    boss.entering = false; boss.transition = 0; boss.hidden = false; boss.invuln = false;
    boss.abyssWindow = 0; boss.castCd = 0; boss.castRecovery = 0; boss.shieldHp = 0;
    // 深渊小怪在场时 Boss 无敌，先清场以隔离读条减伤（abyssWindow 保持 0 以允许读条）
    for (const m of G.enemies) if (m.type === 'minion' && !m.isAlly) m.dead = true;
    boss.abyssWindow = 0;
    // 探测伤害取远低于单次上限，避免 bossHitRatio 截断掩盖倍率
    const probe = Math.max(4, Math.min(8, Math.floor(Math.ceil(boss.maxHp * BAL.bossHitRatio) / 4)));
    startBossCast(boss);
    const started = boss.castTimer > 0 && boss.castName === BOSS_CASTS[b.type].name;
    const drDuring = bossCastDR(boss);
    const hp0 = boss.hp;
    damageEnemy(boss, probe, false, 'other');
    const taken = hp0 - boss.hp;
    const expected = Math.round(probe * (1 - drDuring));
    const drOk = drDuring >= 1 ? taken === 0 : Math.abs(taken - expected) <= 1;
    // 冲刺与硬控均不能打断
    damageEnemy(boss, probe, false, 'dash');
    ultControl(boss, 1, 2);
    const unbreakable = boss.castTimer > 0 && boss.castName === BOSS_CASTS[b.type].name;
    resolveBossCast(boss);
    const resolved = boss.castTimer === 0 && boss.castName === '' && boss.castRecovery > 0;
    // 释放后破绽：同等伤害应高于常态
    boss.shieldHp = 0; boss.invuln = false;
    const hp1 = boss.hp;
    damageEnemy(boss, probe, false, 'other');
    const recoveryTaken = hp1 - boss.hp;
    const recoveryExpected = Math.round(probe * 1.25);
    const recoveryOk = Math.abs(recoveryTaken - recoveryExpected) <= 1;
    casts[b.type] = { room, probe, started, drDuring, taken, expected, drOk,
                      unbreakable, resolved, recoveryTaken, recoveryExpected, recoveryOk };
  }
  out.casts = casts;

  // 2) 深渊清小怪不会打断读条（只削弱回血）
  startGame(7777); G.room = 9; generateRoom(10);
  const ab = G.enemies.find(e => e.isBoss);
  ab.entering = false; ab.hidden = false; ab.invuln = false; ab.castCd = 0; ab.abyssWindow = 0;
  startBossCast(ab);
  for (const e of G.enemies) if (e.type === 'minion' && !e.isAlly) e.dead = true;
  updateBossCast(ab, 0.016);
  out.abyssClearNoInterrupt = ab.castTimer > 0 && ab.castName === BOSS_CASTS.abyss.name;

  // 3) 落点锁定：读条开始时记录玩家位置，玩家走开后危险区仍落在锁定位置
  startGame(7778); G.room = 14; generateRoom(15);
  const cb = G.enemies.find(e => e.isBoss);
  cb.entering = false; cb.invuln = false; cb.castCd = 0; cb.shieldHp = 0;
  const tx = G.player.x, ty = G.player.y;
  startBossCast(cb);
  G.player.x = tx + 180; G.player.y = ty + 120;
  resolveBossCast(cb);
  const fire = G.hazards.find(h => h.type === 'fire');
  out.lockedTarget = { ok: !!fire && Math.abs(fire.x - tx) < 1 && Math.abs(fire.y - ty) < 1,
                       locked: [tx, ty], actual: fire ? [fire.x, fire.y] : null };

  // 4) 高层召唤上限
  startGame(8888); G.room = 28; generateRoom(29);
  for (const e of G.enemies.slice()) if (SUMMON_TYPES.has(e.type)) e.dead = true;
  let spawned = 0;
  for (let i = 0; i < 40; i++) if (spawnRoomSummon('swarmlet', G.player.x + 60, G.player.y)) spawned++;
  out.summonCap = { cap: ROOM_SUMMON_CAP, count: roomSummonCount(), attempts: spawned,
                    ok: roomSummonCount() === ROOM_SUMMON_CAP && spawned === ROOM_SUMMON_CAP };

  // 5) 治疗随层数衰减 + 次数上限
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
    ok = (r["castCoverage"] and r["abyssClearNoInterrupt"] and r["lockedTarget"]["ok"]
          and r["summonCap"]["ok"] and r["healDecay"]["ok"] and not errs
          and all(v.get("started") and v.get("drOk") and v.get("unbreakable")
                  and v.get("resolved") and v.get("recoveryOk")
                  for v in r["casts"].values()))
    print("PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    asyncio.run(main())
