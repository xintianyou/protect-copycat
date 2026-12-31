const assert = require('node:assert/strict');
const { levelPoint, campaignPlan, adviserPoint } = require('../tests/fixtures.cjs');
module.exports = async (page) => {
    const names = ['pass', 'ridge', 'loop', 'fork', 'twin', 'juma'];
    const maps = ['s-pass', 'yellow-ridge', 'loop-pass', 'fork-pass', 'twin-pass', 'juma-pass'];
    const target = Math.max(
        0,
        names.findIndex((name) => process.argv.includes('--' + name + '-cycle')),
    );
    const name = names[target];
    const juma = name === 'juma';
    const before = juma && process.env.JUMA_BEFORE === '1';
    const { boot, tap, waitPage, start, resize, deploy, history, shot, profile } =
        await require('./preview-touch.cjs')(page, target ? name + '-cycle' : 'cycle', true);
    const old = require('../docs/v13/m4-06/legacy.json').progress;
    await page.evaluate((p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)), old);
    await page.reload();
    await boot();
    await resize(390, 844);
    assert.deepEqual((await profile()).unlocked, [...old.unlocked, 'lake-crossing']);
    const cdp = await page.context().newCDPSession(page),
        samples = [];
    const plan = campaignPlan(target);
    const count = target ? 30 : 13;
    for (const stage of Array.from({ length: count }, (_, i) => (i % 2) * (target || 1))) {
        await tap(360, 1082);
        await waitPage('levels');
        if (
            await page.evaluate(
                () => (window.entry().browsingChapter ?? Math.floor(window.entry().stage / 6)) > 0,
            )
        )
            await tap(172, 157);
        await tap(...levelPoint(stage));
        await tap(...adviserPoint(plan.adviser));
        await start(970);
        await cdp.send('HeapProfiler.collectGarbage');
        const row = await page.evaluate(() => {
            const a = window.entry(),
                frames = a.p.frames;
            return {
                map: a.b.fieldMap.map.mapId,
                turn: !!frames['pass-turn'],
                ancient: !!frames.ancient,
                ridge: !!frames.ridge,
                crossroads: !!frames.crossroads,
                barricade: !!frames.barricade,
                streams: !!frames.streams,
                switchback: !!frames.switchback,
                heap: performance.memory.usedJSHeapSize,
            };
        });
        samples.push(row);
        console.log(row);
        assert.equal(row.switchback, stage === 2);
        assert.equal(row.map, maps[stage]);
        assert.deepEqual(
            [row.turn, row.ancient, row.ridge],
            [!stage, !stage, stage === 1 || (before && stage === 5)],
        );
        assert.equal(row.barricade, !before && stage === 5);
        assert.equal(row.streams, stage === 4);
        assert.equal(row.crossroads, stage === 3);
        if (samples.length === count) break;
        await tap(643, 32);
        await tap(360, 865);
        await waitPage('home');
    }
    await shot('ready');
    if (target) {
        await resize(320, 568);
        await shot('small');
        await page.evaluate((last) => {
            const a = window.entry(),
                b = a.b;
            if (last) {
                b.wave = b.level.waves.length - 1;
                b.leaks = Array(b.wave + 1).fill(0);
            }
            b.mode = 'fight';
            b.plan = [];
            b.spawn({ kind: 4 });
            b.mobs[0].s = b.road.length - (last ? 95 : 0.1);
            if (last) Object.assign(b.mobs[0], { left: 100, slow: 1 });
            a.flow.tick(1 / 30);
        }, juma);
        if (juma) {
            await shot('gate');
            await page
                .evaluate(() => {
                    const a = window.entry();
                    a.b.mobs[0].left = 0;
                    a.b.mobs[0].s = a.b.road.length - 0.1;
                    a.flow.tick(1 / 30);
                    return a.b.bossReached && a.b.gate === 0 && a.b.leaks[a.b.wave] === 1;
                })
                .then((ok) => assert.ok(ok));
        }
        await shot('loss');
        await start(819);
        assert.equal((await history()).at(-1).result, 'loss');
    }
    for (const id of plan.opening) await deploy(plan, id);
    if (target) await shot('opening');
    await tap(544, 1214);
    for (const posts of plan.reinforcements) {
        await page.waitForFunction(() => window.entry().b.mode === 'choice' || window.entry().b.over);
        await tap(360, 548);
        for (const id of posts) await deploy(plan, id);
    }
    await page.waitForFunction(() => window.entry().b.over);
    const win = (await history()).at(-1);
    assert.equal(win.result, 'win');
    if (!before && target) {
        const baseline = require('../docs/prod/03-3/' + name + '/before/' + name + '-cycle.json').win;
        for (const key of [
            'mapId',
            'levelId',
            'seed',
            'adviserId',
            'kills',
            'leaks',
            'gate',
            'reward',
            'recruits',
            'buffIds',
        ])
            assert.deepEqual(win[key], baseline[key], key);
    }

    await shot('win');
    await start(juma ? 819 : 887);
    assert.equal((await history()).at(-1).retryReason, '通关重玩');
    require('node:fs').writeFileSync(
        'logs/' + name + '-cycle.json',
        JSON.stringify({ samples, win }, null, 2),
    );
};
