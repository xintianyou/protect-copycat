const assert = require('node:assert/strict');
const fs = require('node:fs');
const { adviserPoint, levelPoint, rules } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

module.exports = async function checkBlade(page) {
    const { shot, boot, checkSave, labels, tap, resize, start, waitPage, history } = await previewTouch(
        page,
        'm4-15',
    );
    const checks = [];
    for (const source of ['legacy', 'fresh']) {
        const progress = require('../docs/v13/m4-06/' + source + '.json').progress;
        await page.evaluate((value) => {
            localStorage.removeItem('ls.trials.1');
            for (const key of ['ls.progress.5', 'ls.progress.5.backup']) localStorage.setItem(key, value);
        }, JSON.stringify(progress));
        await page.reload();
        await boot();
        await checkSave(progress);
        await resize(320, 640);
        await tap(360, 1082);
        await waitPage('levels');
        await tap(...adviserPoint(rules.adviserPool.indexOf('zhu-wu')));
        await tap(...levelPoint(3));
        await start(970);
        assert.equal(await page.evaluate(() => window.entry().p.frames.unit14), undefined);
        await tap(643, 32);
        await tap(360, 865);
        await waitPage('home');
        await tap(360, 1082);
        await waitPage('levels');
        await tap(...adviserPoint(rules.adviserPool.indexOf('zhu-wu')));
        await tap(...levelPoint(5));
        await start(970);
        assert.ok(await page.evaluate(() => !!window.entry().p.frames.unit14));

        await page.evaluate(() => {
            const app = window.entry();
            const b = app.b;
            b.wave = 5;
            b.leaks = Array(6).fill(0);
            b.nextWave();
            app.render();
        });
        const notice = await labels();
        assert.match(notice, /步兵、重甲兵、骑兵、精英、快刀兵/);
        assert.match(notice, /快刀兵半血后移速 ×2 · 抵门伤害 135/);
        if (source === 'legacy') await shot('notice');
        // Isolate one scheduled spawn and put it on the straight section at half health.
        const movement = await page.evaluate(() => {
            const app = window.entry(),
                b = app.b;
            b.plan = b.plan.filter((s) => s.kind === b.c.waveColumns.indexOf('blade')).slice(0, 1);
            b.plan[0].at = 0;
            b.mode = 'fight';
            b.tick(1 / 30);
            const e = b.mobs[0],
                normal = e.s;
            e.hp = e.max / 2;
            e.s = 300;
            b.tick(1 / 30);
            app.render();
            return [normal, e.s - 300, e.hp];
        });
        assert.deepEqual(movement, [2.5, 5, 144]);
        assert.match(await labels(), /疾跑/);
        if (source === 'legacy') await shot('sprint');
        await page.evaluate(() => {
            const b = window.entry().b;
            b.shield = 85;
            b.gate = 50;
            b.mobs[0].s = b.road.length - 0.01;
        });
        await page.waitForFunction(() => window.entry().b.mode === 'loss');
        await start(819);
        const retry = await page.evaluate(() => {
            const b = window.entry().b;
            return [b.level.levelId, b.gate, b.shield, b.arrowHits, b.leaks, b.mobs.length];
        });
        assert.deepEqual(retry, ['tong-guan', 1000 + progress.hall * 50, 200, 0, [0], 0]);
        await checkSave(progress);
        const trials = await history();
        assert.deepEqual(
            trials.map((t) => t.result),
            ['abandon', 'loss'],
        );
        assert.deepEqual([trials[1].arrowHits, trials[1].leaks[6]], [0, 1]);
        checks.push({ source, silver: progress.silver, movement, retry, trials });
        console.log('M4-15', source, 'passed', movement);
    }
    fs.writeFileSync(
        'logs/m4-15-touch.json',
        JSON.stringify({ browser: page.context().browser().version(), checks }, null, 2) + '\n',
    );
};
