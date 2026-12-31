const assert = require('node:assert/strict');
const fs = require('node:fs');
const { levelPoint } = require('../tests/fixtures.cjs');

module.exports = async function (page) {
    const { boot, resize, tap, waitPage, start, shot, screen, drag } = await require('./preview-touch.cjs')(
        page,
        'review',
    );
    await boot();
    await resize(320, 568);
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...levelPoint(0));
    // Two Lu draws on a fresh save. All purchases and moves use the touch handlers.
    await start(970, 1972);
    const pos = await page.evaluate(() => window.entry().slot(3));
    const states = [];
    async function record(name) {
        const state = await page.evaluate(() => {
            const a = window.entry(),
                b = a.b;
            return {
                speed: a.flow.speed,
                mode: b.mode,
                coins: b.coins,
                recruits: b.recruits,
                reserve: b.slots[b.field]?.kind,
                post4: b.slots[3]?.level ?? 0,
                kind: b.slots[3]?.kind,
                firstMerge: b.firstMerge,
                kills: b.kills,
                elapsed: b.elapsed,
            };
        });
        states.push({ name, ...state });
        assert.equal(state.speed, 1);
        await shot(name);
        return state;
    }
    const frames = [];
    // Capture between inputs so viewport changes during readback cannot swallow a tap.
    async function capture(ms) {
        const end = performance.now() + ms;
        do {
            const data = await page.screenshot({ type: 'jpeg', quality: 94 });
            frames.push({ time: performance.now() / 1000, data });
        } while (performance.now() < end);
    }
    await capture(650);
    for (const n of [1, 2]) {
        await tap(196, 1214);
        await capture(550);
        const buy = await record('buy' + n);
        assert.deepEqual([buy.reserve, buy.recruits, buy.coins], [0, n, 500 - 100 * n]);
        await drag(screen(92, 1033), screen(pos.x, pos.y), () => capture(500));
        await capture(450);
        const placed = await record(n === 1 ? 'deploy' : 'merge');
        assert.deepEqual(
            [placed.kind, placed.post4, placed.reserve, placed.firstMerge],
            [0, n, undefined, n === 1 ? -1 : 0],
        );
    }
    await tap(544, 1214);
    await capture(6500);
    const fight = await record('fight');
    assert.equal(fight.mode, 'fight');
    assert.ok(fight.kills > 0);
    assert.ok(frames.length > 10);
    const list = frames.map(({ time, data }, i) => {
        const file = 'review-' + i + '.jpg';
        fs.writeFileSync('logs/' + file, Buffer.from(data, 'base64'));
        return (
            'file ' +
            file +
            '\noption framerate 1000\nduration ' +
            ((frames[i + 1]?.time ?? time + 1 / 30) - time).toFixed(6)
        );
    });
    fs.writeFileSync('logs/review.ffconcat', list.join('\n') + '\n');
    fs.writeFileSync(
        'logs/review.json',
        JSON.stringify(
            { seed: 1972, frames: frames.length, seconds: frames.at(-1).time - frames[0].time, states },
            null,
            2,
        ) + '\n',
    );
};
