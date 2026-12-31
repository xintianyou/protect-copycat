const assert = require('node:assert/strict');
const { levelPoint } = require('../tests/fixtures.cjs');
module.exports = async (page) => {
    const kind = process.argv.includes('--dash')
        ? 6
        : process.argv.includes('--bow')
          ? 5
          : process.argv.includes('--ram')
            ? 4
            : process.argv.includes('--elite')
              ? 3
              : process.argv.includes('--cavalry')
                ? 2
                : process.argv.includes('--armor')
                  ? 1
                  : 0;
    const prefix = ['soldier', 'armor', 'cavalry', 'elite', 'siege', 'archer', 'blade'][kind];
    const { boot, resize, tap, waitPage, start, shot } = await require('./preview-touch.cjs')(page, prefix);
    if (kind >= 3) {
        await page.evaluate(
            (p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)),
            require('../docs/v13/m4-06/legacy.json').progress,
        );
        await page.reload();
    }
    await boot();
    await resize(390, 844);
    await tap(360, 1082);
    await waitPage('levels');
    if (kind >= 4) await tap(...levelPoint(3));
    await tap(...levelPoint(kind >= 4 ? 5 : kind === 3 ? 1 : 0));
    await start(970, 50);
    const modern = await page.evaluate((kind) => {
        const a = window.entry(),
            b = a.b,
            tick = a.flow.tick.bind(a.flow);
        a.flow.tick = () => {};
        b.slots[kind === 3 ? 3 : 0] = { id: ++b.serial, kind: 0, level: 1, cd: kind === 2 ? 0.3 : 0.6 };
        b.start();
        b.plan = [];
        const positions = [
            [
                [0, 0],
                [5, 0],
                [200, 0],
                [470, 0],
                [b.road.length - 56, 0],
            ],
            [
                [0, 1],
                [5, 1],
                [110, 0],
                [180, 1],
                [225, 0],
                [470, 1],
                [b.road.length - 56, 1],
            ],
            [
                [0, 2],
                [5, 2],
                [130, 2],
                [205, 0],
                [265, 1],
                [480, 2],
                [b.road.length - 124, 2],
            ],
            [
                [0, 3],
                [5, 3],
                [175, 0],
                [250, 3],
                [300, 1],
                [420, 2],
                [b.road.length - 63, 3],
            ],
            [
                [0, 5],
                [5, 5],
                [136, 2],
                [206, 5],
                [320, 1],
                [b.road.length - 60, 5],
            ],
            [
                [0, 6],
                [5, 6],
                [145, 2],
                [245, 6],
                [410, 1],
                [b.road.length - 352, 6],
            ],
            [
                [0, 7],
                [5, 7],
                [150, 0],
                [260, 7],
                [450, 2],
                [b.road.length - 215, 7],
            ],
        ][kind];
        for (const [s, enemy] of positions) {
            b.spawn({ kind: enemy });
            const e = b.mobs.at(-1);
            e.s = s;
            b.road.sample(s, e);
            if (!s) e.hp = 1;
            if (kind === 6 && enemy === 7 && s)
                e.hp = s === 5 ? Math.ceil(e.max / 2) + 1 : s > 450 ? Math.floor(e.max / 2) : e.max;
        }
        const runner = b.mobs[1];
        const initial = b.gate;
        window.advance = () => {
            tick(1 / 30);
            return [
                b.kills,
                initial - b.gate,
                a.flow.impacts.size,
                b.mobs.length,
                ...(kind === 6 ? [runner.hp, runner.s, b.sprinting(runner)] : []),
                ...(kind === 5 ? [b.arrowHits, Math.round((b.mobs.at(-1).windupLeft ?? -1) * 30)] : []),
            ];
        };
        return !!a.p.frames[
            ['foot-shield', 'armor-shield', 'horse-rider', 'elite-body', 'ram-cart', 'bow-body', 'dash-body'][
                kind
            ]
        ];
    }, kind);
    assert.ok(modern || process.env.ENEMY_BASELINE, 'missing enemy layers');
    const trace = [];
    for (let i = 1; i <= 60; i++) {
        trace.push(await page.evaluate(() => window.advance()));
        if (modern || i === (kind === 2 ? 10 : 19)) {
            await page.evaluate(
                () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
            );
            await shot(modern ? String(i).padStart(3, '0') : 'before');
        }
    }
    if (kind >= 3 && modern) {
        await resize(320, 568);
        await page.evaluate(() => window.entry().render());
        await shot('small');
    }
    console.log(JSON.stringify(trace));
    if (modern) {
        assert.deepEqual(trace, require('../docs/prod/03-2/' + (kind ? prefix + '/' : '') + 'baseline.json'));
        assert.ok(trace.some((t) => t[2]));
        assert.equal(trace.at(-1)[1], [70, 150, 95, 220, 400, 150, 135][kind]);
        assert.equal(trace.at(-1)[0], 1);
    }
};
