const assert = require('node:assert/strict');
const fs = require('node:fs');
const { levelPoint } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, resize, tap, waitPage, start, shot } = await require('./preview-touch.cjs')(page, 'roster');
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
            b.spawn({ kind: i === 8 ? 4 : i % 3 });
            const e = b.mobs[i];
            e.s = i === 20 ? b.road.length - 1 : 20 + i * 77;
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
    assert.equal(await page.evaluate(() => window.entry().b.leaks[0]), 1);
    await page.evaluate(() => window.step(0.09));
    await frame('recover');
    await page.evaluate(() => {
        const a = window.entry(),
            b = a.b;
        b.slots[b.field] = { ...b.slots[3], id: ++b.serial };
        a.flow.moveHero(b.field, 3);
        window.step(0.18);
    });
    await frame('merge');
    await page.evaluate(() => window.step(0.22));
    await frame('stride');
    const trace = await page.evaluate(() => {
        const a = window.entry(),
            b = a.b;
        return {
            speed: a.flow.speed,
            elapsed: b.elapsed,
            gate: b.gate,
            kills: b.kills,
            mobs: b.mobs.map((e) => [e.kind, e.s, e.hp]),
            slots: b.slots.map((u) => u && [u.kind, u.level]),
        };
    });
    assert.equal(trace.speed, 1);
    fs.writeFileSync('logs/roster.json', JSON.stringify({ first, trace }, null, 2));
    if (!process.env.ROSTER_VIDEO) return;
    // Separate late-wave fixture, outside the paired trace.
    await page.evaluate(() => {
        const a = window.entry(),
            b = a.b;
        const boss = b.mobs.find((e) => e.kind === 4);
        boss.s = b.road.length - 190;
        b.road.sample(boss.s, boss);
        a.render();
    });
    await frame('warning');
    assert.match(
        await page.evaluate(() =>
            window
                .entry()
                .p.pool.filter((i) => i.node.active && i.label)
                .map((i) => i.label.string)
                .join(' '),
        ),
        /首领逼近/,
    );
    await resize(390, 844);
    await frame('tall');
    await resize(320, 568);
    await page.evaluate(() => {
        const a = window.entry(),
            b = a.b;
        const boss = b.mobs.find((e) => e.kind === 4);
        boss.s = 670;
        b.road.sample(boss.s, boss);
        b.spawn({ kind: 0 });
        const soldier = b.mobs.at(-1);
        soldier.s = b.road.length - 60;
        b.road.sample(soldier.s, soldier);
        soldier.hp = soldier.max = 10000;
        a.flow.tick = window.step;
        setTimeout(() => {
            b.slots[b.field] = { ...b.slots[2], id: ++b.serial };
            a.flow.moveHero(b.field, 2);
        }, 1700);
    });
    const frames = [],
        end = performance.now() + 6500;
    while (performance.now() < end) {
        const data = await page.screenshot({ type: 'jpeg', quality: 95 });
        frames.push({ time: performance.now() / 1000, data });
    }
    fs.writeFileSync(
        'logs/roster.ffconcat',
        frames
            .map(({ time, data }, i) => {
                const file = 'roster-' + i + '.jpg';
                fs.writeFileSync('logs/' + file, data);
                return (
                    'file ' +
                    file +
                    '\noption framerate 1000\nduration ' +
                    ((frames[i + 1]?.time ?? time + 1 / 30) - time).toFixed(6)
                );
            })
            .join('\n') + '\n',
    );
    console.log('frames', frames.length, 'seconds', frames.at(-1).time - frames[0].time);
};
