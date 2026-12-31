const assert = require('node:assert/strict');
const fs = require('node:fs');
const { levelPoint } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, resize, tap, waitPage, start, shot } = await require('./preview-touch.cjs')(page, 'art-02');
    await boot();
    await resize(320, 568);
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...levelPoint(0));
    await start(970, 50);
    const frame = async (name) => {
        await page.evaluate(
            () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
        );
        await shot(name);
    };
    const first = await page.evaluate(() => {
        const a = window.entry(),
            b = a.b;
        window.step = a.flow.tick.bind(a.flow);
        a.flow.tick = () => {};
        for (let i = 0; i < b.field; i++) b.slots[i] = { id: ++b.serial, kind: i % 5, level: 1, cd: 0 };
        b.start();
        b.mode = 'fight';
        b.plan = [];
        for (let i = 0; i < 21; i++) {
            b.spawn({ kind: i === 20 ? 6 : i === 12 ? 5 : i === 8 ? 4 : i % 3 });
            const e = b.mobs[i];
            e.s = 20 + i * 77;
            b.road.sample(e.s, e);
            e.hp = e.max = i === 0 ? 1 : 10000;
        }
        window.step(1 / 30);
        return {
            attacks: a.fx.length,
            impacts: a.flow.impacts.size,
            exits: a.flow.exits.length,
            alive: b.mobs.length,
        };
    });
    assert.ok(first.attacks && first.impacts && first.exits);
    await frame('contact');
    await tap(643, 32);
    assert.ok(await page.evaluate(() => window.entry().b.paused));
    await frame('pause');
    await tap(360, 742);
    assert.ok(await page.evaluate(() => window.entry().b.active));
    await page.evaluate(() => window.step(0.09));
    await frame('recover');
    await page.evaluate(() => {
        const a = window.entry(),
            b = a.b;
        b.slots[b.field] = { ...b.slots[3], id: ++b.serial };
        a.flow.moveHero(b.field, 3);
        window.step(0.22);
    });
    await frame('merge');
    const stats = await page.evaluate(async () => {
        const a = window.entry(),
            b = a.b;
        let begin = performance.now(),
            frames = 0,
            minAlive = b.mobs.length;
        const fps = [];
        a.flow.tick = (dt) => {
            window.step(dt);
            frames++;
            minAlive = Math.min(minAlive, b.mobs.length);
            const now = performance.now();
            if (now - begin >= 1000) {
                fps.push(+((frames * 1000) / (now - begin)).toFixed(2));
                begin = now;
                frames = 0;
            }
        };
        const deadline = begin + 15000;
        while (fps.length < 8 && performance.now() < deadline) await new Promise(requestAnimationFrame);
        return { fps, minAlive, elapsed: b.elapsed, mode: b.mode };
    });
    assert.equal(stats.fps.length, 8);
    assert.equal(stats.mode, 'fight');
    fs.writeFileSync(
        'logs/art-02-motion.json',
        JSON.stringify(
            { chrome: page.context().browser().version(), viewport: page.viewportSize(), first, ...stats },
            null,
            2,
        ) + '\n',
    );
};
