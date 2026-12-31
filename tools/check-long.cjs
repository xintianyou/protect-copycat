const assert = require('node:assert/strict');
const fs = require('node:fs');
const { initialProgress } = require('../temp/test/Progress.js');
const { rules } = require('../tests/fixtures.cjs');
const { postOrder } = require('./compare-balance.cjs');
const { Battle } = require('../temp/test/Battle.js');
module.exports = async function (page) {
    const { boot, start, tap, shot, history } = await require('./preview-touch.cjs')(page, 'm5-03');
    await page.evaluate((p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)), {
        ...initialProgress(rules.campaign),
        cleared: 6,
        unlocked: rules.campaign.slice(0, 7),
        guided: true,
        sound: false,
        mergeGuide: 'merged',
    });
    await page.reload();
    await boot();
    await tap(609, 913);
    await start(900, 17);
    const order = postOrder(new Battle(rules, 0, 0, Math.random, true).fieldMap, false);
    const stats = await page.evaluate(async (order) => {
        const a = window.entry(),
            b = a.b,
            tick = b.tick.bind(b);
        const samples = [],
            waves = [];
        function fill() {
            while (b.active && !b.blocked) {
                b.recruit();
                const indices = b.slots.map((_, i) => i);
                while (b.active) {
                    const from = indices.find((i) => i >= b.field && b.slots[i]);
                    if (from == null) break;
                    const empty = order.find((i) => !b.slots[i]);
                    if (empty != null) {
                        b.move(from, empty);
                        continue;
                    }
                    const target = order.find((i) => indices.some((j) => b.result(j, i) === 'merge'));
                    if (target == null) break;
                    b.move(
                        indices.find((j) => b.result(j, target) === 'merge'),
                        target,
                    );
                }
            }
        }
        fill();
        b.start();
        let frames = 0,
            t0 = 0;
        // Advance between sampling windows. During each window use the engine's own dt.
        b.tick = (dt) => {
            const heap = performance.memory.usedJSHeapSize;
            for (let i = 0; i < 48 && b.active; i++) {
                const wave = b.wave + 1;
                const data = (waves[wave - 1] ??= { wave, peak: 0 });
                data.heapPeak = Math.max(data.heapPeak || 0, heap);
                const sample =
                    ([5, 20, 40, 50, 55, 58, 60, 70, 80].includes(wave) &&
                        b.mode === 'fight' &&
                        b.mobs.length >= (wave <= 20 ? 0 : wave >= 55 ? 18 : 3) &&
                        !data.sampled) ||
                    t0 > 0;
                if (sample && !t0) {
                    t0 = performance.now();
                    frames = 0;
                    data.sampled = true;
                }
                tick(sample ? dt : 1 / 30);
                data.peak = Math.max(data.peak, b.mobs.length);
                fill();
                if (b.mode === 'choice') b.choose(b.options[0]);
                if (sample) {
                    data.windowPeak = Math.max(data.windowPeak || 0, b.mobs.length);
                    const ms = performance.now() - t0;
                    if (ms >= 4000 || b.over) {
                        samples.push({
                            wave,
                            frames,
                            ms,
                            fps: (1000 * frames) / ms,
                            heap: performance.memory.usedJSHeapSize,
                            elapsed: b.elapsed,
                        });
                        t0 = 0;
                    }
                    frames++;
                    break;
                }
            }
        };
        while (!b.over) await new Promise(requestAnimationFrame);
        return { waves, samples, loss: b.wave + 1, seconds: b.elapsed };
    }, order);
    await shot('loss');
    const result = {
        browser: page.context().browser().version(),
        ...stats,
        reward: (await history()).at(-1).reward,
    };
    fs.writeFileSync('logs/m5-03-long.json', JSON.stringify(result, null, 2));
    assert.ok(stats.samples.length >= 3);
    assert.equal(result.reward.defended, stats.loss - 1);
};
