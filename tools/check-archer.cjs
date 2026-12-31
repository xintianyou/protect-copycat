const assert = require('node:assert/strict');
const fs = require('node:fs');
const { adviserPoint, levelPoint, rules } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

module.exports = async function checkArcher(page) {
    const { shot, boot, checkSave, labels, tap, resize, start, waitPage, history } = await previewTouch(
        page,
        'm4-13',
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
        assert.equal(await page.evaluate(() => window.entry().p.frames.unit12), undefined);
        await tap(643, 32);
        await tap(360, 865);
        await waitPage('home');
        await tap(360, 1082);
        await waitPage('levels');
        await tap(...adviserPoint(rules.adviserPool.indexOf('zhu-wu')));
        await tap(...levelPoint(5));
        await start(970);
        assert.ok(await page.evaluate(() => !!window.entry().p.frames.unit12));

        // Stage a single real spawn at its firing position to isolate the UI and lifecycle checks.
        await page.evaluate(() => {
            const app = window.entry();
            const b = app.b;
            b.wave = 4;
            b.leaks = Array(5).fill(0);
            b.nextWave();
            b.countdown = 15;
            app.render();
        });
        for (const [name, w, h, safe] of [
            ['narrow', 320, 640, false],
            ['short', 375, 667, false],
            ['safe', 402, 874, true],
        ]) {
            await resize(w, h, safe);
            const text = await labels();
            assert.match(text, /步兵、重甲兵、骑兵、精英、弓箭手/);
            assert.match(text, /弓箭手蓄力 1\.5 秒射门 · 150 伤害/);
            if (source === 'legacy') await shot(name + '-notice');
        }
        await resize(320, 640);
        await page.evaluate(() => {
            const b = window.entry().b;
            const kind = b.c.waveColumns.indexOf('archer');
            b.plan = b.plan.filter((s) => s.kind === kind).slice(0, 1);
            b.plan[0].at = 0;
            b.mode = 'fight';
            b.tick(1 / 30);
            const archer = b.mobs[0];
            archer.s = b.road.length - b.c.enemies[kind].shotRange;
            b.road.sample(archer.s, archer);
        });
        await page.waitForFunction(() => window.entry().b.mobs[0]?.windupLeft > 0);
        assert.match(await labels(), /放箭 .*秒/);
        if (source === 'legacy') await shot('aiming');
        await tap(643, 32);
        const remaining = () => page.evaluate(() => window.entry().b.mobs[0].windupLeft);
        const paused = await remaining();
        assert.ok(paused > 0 && paused <= 1.5);
        await page.waitForTimeout(250);
        assert.equal(await remaining(), paused);
        const lifecycle = (which) =>
            page.evaluate(async (which) => {
                const { game, Game } = await System.import('cc');
                game.emit(which === 'hide' ? Game.EVENT_HIDE : Game.EVENT_SHOW);
            }, which);
        await lifecycle('hide');
        await page.waitForTimeout(250);
        assert.equal(await remaining(), paused);
        await lifecycle('show');
        assert.equal(await remaining(), paused);
        await tap(360, 742);
        await page.waitForFunction(() => window.entry().b.arrowHits === 1);
        const afterShot = await page.evaluate(() => {
            const b = window.entry().b;
            return [b.gate, b.shield, b.arrowHits, b.leaks[b.wave]];
        });
        assert.deepEqual(afterShot, [1000 + progress.hall * 50, 50, 1, 0]);
        if (source === 'legacy') await shot('shot');
        // Force an otherwise independent leak to be lethal so the retry button is reachable.
        await page.evaluate(() => {
            const b = window.entry().b;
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
        assert.deepEqual([trials[1].arrowHits, trials[1].leaks[5]], [1, 1]);
        checks.push({ source, silver: progress.silver, paused, afterShot, retry, trials });
        console.log('M4-13', source, 'passed', afterShot);
    }
    fs.writeFileSync(
        'logs/m4-13-touch.json',
        JSON.stringify({ browser: page.context().browser().version(), checks }, null, 2) + '\n',
    );
};
