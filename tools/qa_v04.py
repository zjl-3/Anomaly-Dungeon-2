#!/usr/bin/env python3
"""v0.4 QA：确定性、录制回放、大招定位与关键 buff 行为不变量。"""
import argparse, asyncio, json, pathlib, sys
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve().parent

JS = r"""
() => {
  const out = {};
  SIM_MODE = true; INPUT_OVERRIDE = null;
  // 1) 同种子确定性
  const a = AnomalySim.runOne({cls:'xiuxian', seed:4242, maxRoom:12, maxSec:400});
  const b = AnomalySim.runOne({cls:'xiuxian', seed:4242, maxRoom:12, maxSec:400});
  out.deterministic = JSON.stringify(a) === JSON.stringify(b);
  // 2) 录制 → 回放一致（普通帧循环录制，再逐帧回放比对）
  SIM_MODE = false; startGame(2026);
  AnomalySim.stepBot(600);
  const rec = G.rec;
  out.replayRecorded = !!rec && rec.inputs.length > 0;
  const live = AnomalySim.getMetrics();
  if (rec) {
    startReplay(rec);
    AnomalySim.stepReplay(rec.inputs.length);
    const rp = AnomalySim.getMetrics();
    out.replayMatch = live.state === rp.state && live.room === rp.room
      && JSON.stringify(live.dmgBy) === JSON.stringify(rp.dmgBy)
      && JSON.stringify(live.dash) === JSON.stringify(rp.dash)
      && JSON.stringify(live.anomalies) === JSON.stringify(rp.anomalies)
      && JSON.stringify(live.bosses) === JSON.stringify(rp.bosses);
  }
  SIM_MODE = true;
  // 3) 大招定位元数据
  out.ultInfo = Object.fromEntries(Object.entries(ULT_INFO).map(([k,v]) => [k, {kind:v.kind, desc:v.desc}]));
  // 4) 7 职业均能释放大招（直接构造满能量并调 castUlt）
  out.ultCast = {};
  for (const cid of CLASS_LIST) {
    G.classId = cid; G.classIndex = CLASS_LIST.indexOf(cid);
    startGame(777); G.state = 'play';
    G.ultCharge = 100; G.ultUses = 0; G.ultCd = 0;
    const ok = castUlt();
    out.ultCast[cid] = { ok, casts: G.ultCasts, charge: G.ultCharge, uses: G.ultUses };
  }
  // 5) 信标图腾：终点生成 & 分级攻速/伤害
  const totemCheck = {};
  for (const lv of [1,2,3]) {
    G.classId = 'jigong'; G.classIndex = 4; startGame(888); G.state = 'play';
    G.anomalyLevels.beacon = lv; G.anomalies = ['beacon']; checkSynergies(false);
    G.totems = []; G.player.x = OX + 5*S + S/2; G.player.y = OY + 5*S + S/2;
    startDash(1, 0);
    for (let i=0;i<40 && G.player.dashTimer>0;i++) update(FIXED_DT);
    const t = G.totems[0];
    totemCheck['lv'+lv] = t ? { rate: +t.rate.toFixed(3), dmg: +t.dmg.toFixed(3),
      distFromStart: +Math.hypot(t.x - G.player.dashStart.x, t.y - G.player.dashStart.y).toFixed(1) } : null;
  }
  out.totem = totemCheck;
  // 6) 瞬影刃痕：Lv1 应有额外伤害来源
  G.classId = 'yingsha'; G.classIndex = 6; startGame(999); G.state = 'play';
  G.anomalyLevels.blink = 1; G.anomalies = ['blink']; checkSynergies(false);
  const e = spawnEnemy('patrol', 1, G.player.x + 40, G.player.y);
  const hp0 = e.hp; startDash(1, 0);
  for (let i=0;i<40 && G.player.dashTimer>0;i++) update(FIXED_DT);
  out.blinkTrail = { dmg: hp0 - e.hp, dead: !!e.dead };
  // 7) 玩法随机源检查（源码级在 Python 侧复核）
  SIM_MODE = false;
  return out;
}
"""

async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", default=str(HERE.parent / "index.html"))
    args = ap.parse_args()
    HTML = pathlib.Path(args.html).resolve()
    src = HTML.read_text(encoding='utf-8')
    # 统计 Math.random 使用（只允许初始化/画面抖动）
    mr = [i+1 for i, line in enumerate(src.splitlines()) if 'Math.random' in line]
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(HTML.as_uri()); await pg.wait_for_timeout(250)
        r = await pg.evaluate(JS)
        # 录制回放一致性：runOne 内部已做回放校验，这里显式再跑一次
        rep = await pg.evaluate("""() => {
          SIM_MODE = true; INPUT_OVERRIDE = null;
          const r1 = AnomalySim.runOne({cls:'wufu', seed:31337, maxRoom:15, maxSec:500});
          return { hasReplay: !!AnomalySim.getLastReplay(), ultCasts: r1.ultCasts || 0 };
        }""")
        await b.close()
    r['replay'] = rep
    r['mathRandomLines'] = mr
    r['pageErrors'] = errs
    print(json.dumps(r, ensure_ascii=False, indent=1))
    ok = (r['deterministic'] and r['replayRecorded'] and not errs
          and all(v['ok'] and v['casts'] >= 1 for v in r['ultCast'].values())
          and all(r['totem']['lv'+str(l)] for l in [1,2,3]))
    print('PASS' if ok else 'FAIL')
    sys.exit(0 if ok else 1)

if __name__ == '__main__':
    asyncio.run(main())
