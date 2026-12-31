const assert = require('node:assert/strict');
const fs = require('node:fs');
const { levelPoint } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, resize, tap, waitPage, start, shot, drag, screen } = await require('./preview-touch.cjs')(
        page,
        'pass',
    );
    await boot();
    await resize(320, 568);
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...levelPoint(0));
    await start(970, 50);
    const modern = await page.evaluate(() => {
        const a = window.entry(),
            b = a.b;
        a.flow.guiding = false;
        const tick = a.flow.tick.bind(a.flow);
        a.flow.tick = () => {};
        b.slots[b.field] = { id: ++b.serial, kind: 0, level: 1, cd: 0 };
        a.render();
        window.stepPass = () => tick(1 / 15);
        return b.fieldMap.map.backgroundRef === 'ancient';
    });
    const frame = async (name) => {
        await page.evaluate(
            () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
        );
        await shot(name);
    };
    assert.ok(modern, 'Missing ancient pass artwork');
    await frame('ready');
    const pos = await page.evaluate(() => window.entry().slot(13));
    await drag(screen(92, 1033), screen(pos.x, pos.y), () => frame('range'));
    assert.equal(await page.evaluate(() => window.entry().b.slots[13]?.kind), 0);
    const length = await page.evaluate(() => {
        const a = window.entry(),
            b = a.b;
        b.start();
        b.plan = Array.from({ length: 22 }, (_, i) => ({ kind: i === 0 ? 2 : i % 3, at: i * 0.73 }));
        const spawn = b.spawn.bind(b);
        b.spawn = (s) => {
            spawn(s);
            const e = b.mobs.at(-1);
            e.hp = e.max = 5000;
        };
        return b.road.length;
    });
    const trace = [];
    const bends = await page.evaluate(() => {
        const b = window.entry().b;
        return b.fieldMap.map.path.nodes
            .filter((n) => n.type === 'quadratic')
            .map((n) => b.road.points.find((p) => p.x === n.x && p.y === n.y).s);
    });
    assert.equal(bends.length, 4);
    let turn = 0;
    for (let i = 1; i <= Math.ceil((length / 89) * 15) + 100; i++) {
        const row = await page.evaluate(() => {
            window.stepPass();
            const b = window.entry().b,
                e = b.mobs[0];
            return [b.elapsed, e.s, e.x, e.y, b.mobs.length, b.gate];
        });
        trace.push(row);
        if (!process.env.PASS_STILLS) await frame(String(i).padStart(3, '0'));
        if (turn < bends.length && row[1] >= bends[turn]) {
            await frame('turn-' + ++turn);
            console.log('turn', turn, i, row);
        }
        if (i === 240) await frame('dense');
    }
    assert.equal(turn, 4);
    assert.ok(trace.at(-1)[5] < trace[0][5]);
    // The old post now slows enemies at a different distance. Compare at equal arc length.
    const { Road } = require('../temp/test/BattleMap.js');
    const original = new Road(require('../docs/prod/01-3/original.json').path.nodes);
    assert.ok(Math.abs(length - original.length) < 1e-5);
    for (const [, s, x, y] of trace) {
        const p = original.sample(length - s);
        assert.ok(Math.hypot(x - p.x, y - p.y) < 1e-5);
    }
    console.log({
        modern,
        length,
        frames: trace.length,
        max: Math.max(...trace.map((r) => r[4])),
        gate: trace.at(-1)[5],
    });
    fs.writeFileSync('logs/pass-trace.json', JSON.stringify(trace));
};
