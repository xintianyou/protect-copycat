const assert = require('node:assert/strict');
const { levelPoint } = require('../tests/fixtures.cjs');
module.exports = async (page) => {
    const heroes = ['', 'lin', 'wu', 'hua', 'li', 'shi', 'qin'];
    const kind = heroes.findIndex((name) => name && process.argv.includes('--' + name));
    const prefix = heroes[kind],
        wu = kind === 2,
        li = kind === 4;
    const heroId = ['lu', 'lin', 'wu-song', 'hua', 'li', 'shi-jin', 'qin-ming'][kind];
    const layer = ['lu-staff', 'lin-pike', 'wu-blade', 'hua-bow', 'li-axe', 'shi-staff', 'qin-mace'][kind];
    const { boot, resize, tap, waitPage, start, shot } = await require('./preview-touch.cjs')(page, prefix);
    await page.evaluate(
        (p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)),
        require('../docs/v13/m4-06/legacy.json').progress,
    );
    await page.reload();
    await boot();
    await resize(320, 568);
    await tap(496, 1155);
    await waitPage('heroes');
    await tap(360, 287 + 116 * kind);
    await page.waitForFunction((id) => window.entry().heroDetail === id, heroId);
    await shot('detail');
    if (kind === 6) {
        await tap(360, 1096);
        await tap(360, 287);
        await page.waitForFunction(() => window.entry().heroDetail === 'lu');
        await shot('lu');
    }
    if (kind >= 5)
        await page.evaluate((heroId) => {
            const p = JSON.parse(localStorage.getItem('ls.progress.5'));
            p.training[heroId] = 3;
            p.swap = { incoming: heroId, outgoing: 'lin' };
            localStorage.setItem('ls.progress.5', JSON.stringify(p));
        }, heroId);
    else await page.evaluate(() => localStorage.removeItem('ls.progress.5'));
    await page.reload();
    await boot();
    await resize(390, 844);
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...levelPoint(0));
    await start(970, 50);
    for (const speed of [1, 3]) {
        const modern = await page.evaluate(
            ({ speed, heroId, layer }) => {
                const kind = window.entry().b.c.heroes.findIndex((h) => h.heroId === heroId);
                if (kind < 0) throw Error('Missing ' + heroId);
                const a = window.entry(),
                    b = a.b,
                    tick = a.flow.tick.bind(a.flow);
                if (speed === 1) a.flow.tick = () => {};
                else {
                    a.flow.speed = speed;
                    b.slots[0] = { id: ++b.serial, kind: 0, level: 1, cd: 0.6 };
                    b.slots[kind === 3 ? 5 : 3].cd = 0.6;
                    b.mobs = [];
                    a.fx.length = 0;
                }
                if (speed === 1) {
                    b.slots[kind === 3 ? 5 : 3] = { id: ++b.serial, kind, level: 1, cd: 0.6 };
                    b.start();
                    b.plan = [];
                }
                for (const s of [0, 10]) {
                    b.spawn({ kind: 0 });
                    const e = b.mobs.at(-1);
                    e.s = s;
                    b.road.sample(s, e);
                    e.hp = e.max = 1000;
                }
                if (speed === 1)
                    window.stepHero = () => {
                        tick(1 / 30);
                        return [
                            b.mobs.map((e) => e.hp),
                            a.fx.some((f) => f.kind === 'attack' && f.hero === kind),
                        ];
                    };
                return !!a.p.frames[layer];
            },
            { speed, heroId, layer },
        );
        if (!modern && process.env[prefix.toUpperCase() + '_BEFORE']) {
            for (let i = 0; i < 18; i++) await page.evaluate(() => window.stepHero());
            await page.waitForTimeout(150);
            await shot('before');
            return;
        }
        assert.ok(modern);
        const trace = [];
        for (let i = 1; i <= 60; i++) {
            trace.push(await page.evaluate(() => window.stepHero()));
            {
                await page.evaluate(
                    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
                );
                await shot(speed + '-' + String(i).padStart(3, '0'));
            }
        }
        const i = 18 / speed - 1;
        console.log({
            speed,
            frame: i + 1,
            before: trace[i - 1][0],
            contact: trace[i][0],
            last: trace.at(-1)[0],
        });
        assert.deepEqual(trace[i - 1][0], [1000, 1000]);
        assert.ok(trace[i][1]);
        if (kind >= 5) {
            const hp = kind === 6 ? 832 : 962;
            if (speed === 1) {
                assert.deepEqual(
                    [...trace[i][0]].sort((a, b) => a - b),
                    [hp, 1000],
                );
                assert.deepEqual(trace[i + 6][0], trace[i][0]);
            } else assert.ok(trace[i][0].some((v) => v <= hp));
        } else if (kind === 3) {
            assert.equal(trace[i][0][1], 963);
            if (speed === 1) {
                assert.equal(trace[i][0][0], 1000);
                assert.deepEqual(trace[i + 6][0], trace[i][0]);
            }
        } else if (li && speed === 1) {
            assert.deepEqual(trace[i][0], [975, 975]);
            assert.deepEqual(trace[i + 6][0], trace[i][0]);
        } else if (wu && speed === 1) {
            assert.deepEqual(
                [...trace[i][0]].sort((a, b) => a - b),
                [902, 1000],
            );
            assert.deepEqual(trace[i + 6][0], trace[i][0]);
        } else if (speed === 1) assert.deepEqual(trace[i][0], [934, 934]);
        else if (wu) assert.ok(trace[i][0].some((h) => h <= 902));
        else assert.ok(trace[i][0].every((h) => h < 1000));
    }
};
