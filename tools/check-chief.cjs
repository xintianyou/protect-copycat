const assert = require('node:assert/strict');
const { levelPoint } = require('../tests/fixtures.cjs');
module.exports = async (page) => {
    const { boot, resize, tap, waitPage, start, shot } = await require('./preview-touch.cjs')(page, 'chief');
    for (const breach of [false, true]) {
        const name = breach ? 'gate' : 'kill';
        if (breach) await page.reload();
        await boot();
        await resize(390, 844);
        await tap(360, 1082);
        await waitPage('levels');
        await tap(...levelPoint(0));
        await start(970, 50);
        const modern = await page.evaluate((breach) => {
            const a = window.entry(),
                b = a.b,
                tick = a.flow.tick.bind(a.flow);
            a.flow.tick = () => {};
            b.slots[0] = { id: ++b.serial, kind: 0, level: 1, cd: 0.3 };
            b.start();
            b.plan = [];
            b.spawn({ kind: 4 });
            const boss = b.mobs[0];
            boss.s = breach ? b.road.length - 48 : 0;
            b.road.sample(boss.s, boss);
            if (!breach) boss.hp = 70;
            b.spawn({ kind: 1 });
            const guard = b.mobs[1];
            guard.s = breach ? b.road.length - 160 : 175;
            b.road.sample(guard.s, guard);
            window.stepChief = () => {
                tick(1 / 30);
                return [boss.hp, b.kills, b.gate, b.bossReached, b.mode, a.flow.impacts.has(boss.id)];
            };
            return !!a.p.frames['chief-body'];
        }, breach);
        assert.ok(modern || process.env.ENEMY_BASELINE);
        const trace = [];
        for (let i = 1; i <= 60; i++) {
            trace.push(await page.evaluate(() => window.stepChief()));
            if (modern || i === (breach ? 50 : 10)) {
                await page.evaluate(
                    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
                );
                await shot(name + '-' + (modern ? String(i).padStart(3, '0') : 'before'));
            }
        }
        console.log(JSON.stringify(trace));
        if (modern) {
            assert.deepEqual(trace, require('../docs/prod/03-2/boss/' + name + '.json'));
            assert.equal(trace.at(-1)[1], breach ? 0 : 1);
            assert.equal(trace.at(-1)[3], breach);
            if (breach) {
                assert.equal(trace.at(-1)[4], 'loss');
                await resize(320, 568);
                await page.evaluate(() => window.entry().render());
                await shot('loss-small');
            }
        }
    }
};
