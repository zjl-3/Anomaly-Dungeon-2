#!/usr/bin/env python3
"""模块化版冒烟测试：加载游戏、检查 console 错误、autotest 开局、驱动 AnomalySim 模拟。"""
import asyncio, json, sys
from playwright.async_api import async_playwright

URL = 'file:///workspace/anomaly-dungeon-modular/index.html'

async def main():
    errors, logs = [], []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={'width': 1280, 'height': 720})
        page.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.goto(URL + '?autotest&n=6&seed=12345')
        await page.wait_for_timeout(2500)

        state = await page.evaluate('''() => ({
            gState: G.state, room: G.room, seed: getSeed(),
            enemies: G.enemies.filter(e=>!e.dead).length,
            bullets: G.bullets.length,
            anomalies: Object.keys(G.anomalyLevels).length,
            classId: G.classId,
            hasCanvas: !!document.getElementById('c'),
            debugPanel: !!document.getElementById('debug-panel'),
            simReady: typeof AnomalySim !== 'undefined' && typeof AnomalySim.runOne === 'function',
        })''')
        print('页面状态:', json.dumps(state, ensure_ascii=False, indent=2))

        # 驱动 60 帧逻辑推进
        frames = await page.evaluate('''async () => {
            let ok = 0, err = 0;
            for (let i = 0; i < 60; i++) { try { fixedStep(); ok++; } catch (e) { err++; } }
            return { ok, err, hp: G.player.hp, room: G.room, state: G.state,
                     enemies: G.enemies.filter(e=>!e.dead).length };
        }''')
        print('60 帧逻辑推进:', json.dumps(frames, ensure_ascii=False))

        # 单局模拟（与原版 AnomalySim 同接口）
        sim = await page.evaluate('''async () => {
            const r = await AnomalySim.runOne({cls:'leifa', seed:1000, maxRoom:5, maxSec:180});
            return { result: r.result ?? r.win ?? JSON.stringify(r).slice(0,200),
                     rooms: r.rooms ?? r.maxRoomReached ?? '-', seed: r.seed };
        }''')
        print('单局模拟(雷修 seed1000 5房):', json.dumps(sim, ensure_ascii=False))

        await browser.close()

    print('\\nconsole error/warning:', len(logs), '条')
    for l in logs[:8]: print('  ', l[:150])
    print('pageerror:', len(errors), '条')
    for e in errors[:8]: print('  ', e[:200])
    if errors or state['gState'] not in ('play', 'title', 'reward', 'boss_intro', 'pause', 'dead'):
        print('\\n❌ 冒烟未通过'); sys.exit(1)
    print('\\n✅ 冒烟测试通过')

asyncio.run(main())
