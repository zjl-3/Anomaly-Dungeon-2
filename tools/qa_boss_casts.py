#!/usr/bin/env python3
"""v0.7 QA：Boss 霸体读条 + 连招第二段 + 追击扑击 + 低血狂暴 + hit-stop + 死亡演出 + 高层收敛。"""
import argparse, asyncio, json, pathlib, sys
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent

JS = r"""
() => {
  const out = {};
  SIM_MODE = true; INPUT_OVERRIDE = null;
  out.castCoverage = BOSSES.every(b => BOSS_CASTS[b.type] && BOSS_CASTS[b.type].name && BOSS_CASTS[b.type].dur > 0);
  out.comboCoverage = BOSSES.every(b => { const c = BOSS_CASTS[b.type]; return c.combo && c.combo.name && c.combo.dur > 0 && c.combo.dur < c.dur; });

  // 1) 9 位 Boss：主读条霸体减伤 → 不可打断 → 主技能 → 连招喘息 → 第二段短读条 → 破绽窗
  const casts = {};
  for (let i = 0; i < BOSSES.length; i++) {
    const b = BOSSES[i], room = (i + 1) * 5;
    startGame(4321 + i); G.room = room - 1; generateRoom(room);
    const boss = G.enemies.find(e => e.isBoss);
    if (!boss) { casts[b.type] = { error: 'boss not spawned' }; continue; }
    boss.entering = false; boss.transition = 0; boss.hidden = false; boss.invuln = false;
    boss.abyssWindow = 0; boss.castCd = 0; boss.castRecovery = 0; boss.shieldHp = 0;
    for (const m of G.enemies) if (m.type === 'minion' && !m.isAlly) m.dead = true;
    boss.abyssWindow = 0;
    const probe = Math.max(4, Math.min(8, Math.floor(Math.ceil(boss.maxHp * BAL.bossHitRatio) / 4)));
    startBossCast(boss);
    const started = boss.castTimer > 0 && boss.castName === BOSS_CASTS[b.type].name;
    const drDuring = bossCastDR(boss);
    const hp0 = boss.hp;
    damageEnemy(boss, probe, false, 'other');
    const taken = hp0 - boss.hp;
    const expected = Math.round(probe * (1 - drDuring));
    const drOk = drDuring >= 1 ? taken === 0 : Math.abs(taken - expected) <= 1;
    damageEnemy(boss, probe, false, 'dash');
    ultControl(boss, 1, 2);
    const unbreakable = boss.castTimer > 0 && boss.castName === BOSS_CASTS[b.type].name;
    resolveBossCast(boss);
    const comboScheduled = boss.comboTimer > 0 && boss.comboInfo === BOSS_CASTS[b.type].combo;
    updateBossCast(boss, 0.5);
    const comboStarted = boss.castTimer > 0 && boss.castName === BOSS_CASTS[b.type].combo.name;
    const comboDr = bossCastDR(boss);
    resolveComboCast(boss);
    const resolved = boss.castTimer === 0 && boss.castName === '' && boss.castRecovery > 0;
    boss.shieldHp = 0; boss.invuln = false;
    const hp1 = boss.hp;
    damageEnemy(boss, probe, false, 'other');
    const recoveryTaken = hp1 - boss.hp;
    const recoveryExpected = Math.round(probe * 1.25);
    const recoveryOk = Math.abs(recoveryTaken - recoveryExpected) <= 1;
    casts[b.type] = { room, started, drDuring, drOk, unbreakable, comboScheduled, comboStarted,
                      comboDr, resolved, recoveryOk };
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

  // 4) 追击扑击：阶段 1 不扑、阶段 2 调度预警 → 预警结束进入冲刺并位移（清空内部格子保证直线通路）
  startGame(5555); G.room = 4; generateRoom(5);
  for (let gy = 1; gy < G.grid.length - 1; gy++)
    for (let gx = 1; gx < G.grid[gy].length - 1; gx++)
      if (G.grid[gy][gx] !== 0) G.grid[gy][gx] = 0;
  const vb = G.enemies.find(e => e.isBoss);
  vb.entering = false; vb.transition = 0; vb.invuln = false; vb.hidden = false;
  vb.castCd = 99; vb.phase = 1; vb.comboInfo = null; vb.comboTimer = 0; vb.castRecovery = 0;
  const px0 = G.player.x, py0 = G.player.y;
  scheduleChaseDash(vb);
  const chasePhase1 = vb.chaseDash === null;
  vb.phase = 2; vb.x = clamp(px0 + 210, OX + 60, OX + ROOM_W * S - 60); vb.y = py0;
  scheduleChaseDash(vb);
  const chasePhase2 = !!vb.chaseDash && vb.chaseDash.tel > 0 && vb.chaseDash.dashing === 0;
  const xBefore = vb.x;
  for (let i = 0; i < 45 && vb.chaseDash; i++) updateBossChase(vb, 0.016);
  const chaseMoved = Math.abs(vb.x - xBefore) > 10;
  vb.chaseDash = null;
  out.chase = { chasePhase1, chasePhase2, chaseMoved, ok: chasePhase1 && chasePhase2 && chaseMoved };

  // 5) 低血狂暴：阶段 2 血量 <30% 先触发阶段转换，转换后狂暴生效并收紧读条冷却
  startGame(6666); G.room = 14; generateRoom(15);
  const eb = G.enemies.find(e => e.isBoss);
  eb.entering = false; eb.invuln = false; eb.hidden = false;
  eb.phase = 2; eb.castCd = 8; eb.castTimer = 0; eb.shieldHp = 0;
  eb.hp = Math.ceil(eb.maxHp * .25);
  updateBoss(eb, 0.016); // 阶段转换优先：want=3 > phase=2
  const transitioned = eb.phase === 3;
  eb.transition = 0; eb.invuln = false; eb.castCd = 8;
  updateBoss(eb, 0.016); // 转换完成后触发狂暴
  const enraged = eb.enraged === true && eb.castCd <= 3.2;
  out.enrage = { transitioned, enraged, castCd: eb.castCd, ok: transitioned && enraged };

  // 6) hit-stop：实际掉血触发时间冻结，无敌帧/护盾不触发
  startGame(99991);
  const hp = G.player;
  hp.shieldCharges = 0; hp.invuln = 0; hp.dashTimer = 0;
  const hpv0 = hp.hp;
  hitPlayer(1, null);
  const hsHit = G.hitStop > 0 && hp.hp < hpv0;
  const hsMark = G.hitStop;
  hp.invuln = 0;
  hitPlayer(1, null);
  const hsInvuln = G.hitStop === hsMark && hp.invuln > 0; // 无敌帧挡下
  hp.invuln = 0; hp.shieldCharges = 2;
  hitPlayer(1, null);
  const hsShield = G.hitStop === hsMark && hp.shieldCharges === 1;
  out.hitStop = { hsHit, hsInvuln, hsShield, ok: hsHit && hsInvuln && hsShield };

  // 7) Boss 死亡演出：hit-stop + 连环殉爆调度
  startGame(12321); G.room = 4; generateRoom(5);
  const db = G.enemies.find(e => e.isBoss);
  db.invuln = false; db.hidden = false; db.shieldHp = 0; db.hp = 1;
  damageEnemy(db, 10, false, 'other');
  const deathFx = db.dead && G.deathBlasts && G.deathBlasts.length === 4 && G.hitStop >= 0.4;
  out.deathFx = { ok: deathFx };

  // 8) 高层召唤上限
  startGame(8888); G.room = 28; generateRoom(29);
  for (const e of G.enemies.slice()) if (SUMMON_TYPES.has(e.type)) e.dead = true;
  let spawned = 0;
  for (let i = 0; i < 40; i++) if (spawnRoomSummon('swarmlet', G.player.x + 60, G.player.y)) spawned++;
  out.summonCap = { cap: ROOM_SUMMON_CAP, count: roomSummonCount(), attempts: spawned,
                    ok: roomSummonCount() === ROOM_SUMMON_CAP && spawned === ROOM_SUMMON_CAP };

  // 9) 治疗随层数衰减 + 次数上限
  startGame(9999);
  const hLow = spawnEnemy('healer', 5), hHigh = spawnEnemy('healer', 30);
  out.healDecay = { lowHeals: hLow.healsLeft, highHeals: hHigh.healsLeft, ok: hHigh.healsLeft < hLow.healsLeft };

  // 10) v0.9 真实派发路径：updateBossCast 必须走到 resolveComboCast 并按 pattern 产出弹幕
  //     （v0.7 旧代码在 startComboCast 里清空 comboInfo，导致第二段读条结束又调 resolveBossCast，连招从未触发）
  startGame(43210); G.room = 9; generateRoom(10);
  const rb = G.enemies.find(e => e.isBoss);
  rb.entering = false; rb.transition = 0; rb.invuln = false; rb.hidden = false;
  rb.castCd = 0; rb.castRecovery = 0; rb.abyssWindow = 0;
  for (const m of G.enemies) if (m.type === 'minion' && !m.isAlly) m.dead = true;
  const bulletsBefore = G.bullets.length;
  let comboName = '', comboStage = 0, comboDone = false;
  startBossCast(rb);
  for (let i = 0; i < 400 && !comboDone; i++) {
    updateBossCast(rb, 1 / 60);
    if (rb.castIsCombo && rb.castTimer > 0) { comboName = rb.castName; comboStage = rb.castStage; }
    if (comboName && !rb.castIsCombo && rb.castTimer === 0 && rb.castRecovery > 0) comboDone = true;
  }
  out.runtimeCombo = { comboName, comboStage, comboDone,
    bullets: G.bullets.length - bulletsBefore,
    expected: BOSS_CASTS.abyss.combo.pattern.n,
    ok: comboName === BOSS_CASTS.abyss.combo.name && comboStage === 2
        && comboDone && G.bullets.length - bulletsBefore === BOSS_CASTS.abyss.combo.pattern.n };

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
    ok = (r["castCoverage"] and r["comboCoverage"] and r["abyssClearNoInterrupt"]
          and r["lockedTarget"]["ok"] and r["chase"]["ok"] and r["enrage"]["ok"]
          and r["hitStop"]["ok"] and r["deathFx"]["ok"] and r["summonCap"]["ok"]
          and r["healDecay"]["ok"] and not errs
          and r["runtimeCombo"]["ok"]
          and all(v.get("started") and v.get("drOk") and v.get("unbreakable")
                  and v.get("comboScheduled") and v.get("comboStarted")
                  and v.get("resolved") and v.get("recoveryOk")
                  for v in r["casts"].values()))
    print("PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    asyncio.run(main())
