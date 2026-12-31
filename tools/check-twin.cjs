const assert = require('node:assert/strict');
const { campaignPlan, levelPoint, adviserPoint } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');
module.exports = async function checkTwin(page) {
    const mud = process.argv.includes('--mud');
    const loop = mud || process.argv.includes('--loop');
    const fork = process.argv.includes('--fork');
    const stage = loop ? 2 : fork ? 3 : 4;
    const { shot, boot, tap, resize, start, waitPage, deploy, drag, screen, checkSave, labels } =
        await previewTouch(page, mud ? 'map-05' : loop ? 'map-04' : fork ? 'map-03' : 'map-02');
    const save = require('../docs/v13/m4-06/fresh.json').progress;
    const progress = { ...save, cleared: stage, unlocked: save.unlocked.slice(0, stage + 1) };
    await page.evaluate((value) => {
        for (const key of ['ls.progress.5', 'ls.progress.5.backup']) localStorage.setItem(key, value);
    }, JSON.stringify(progress));
    await page.reload();
    await boot();
    await resize(320, 568);
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...levelPoint(stage));
    await tap(...adviserPoint(0));
    await start(970);
    const plan = campaignPlan(stage);
    assert.equal(
        await page.evaluate(() => window.entry().b.level.mapId),
        loop ? 'loop-pass' : fork ? 'fork-pass' : 'twin-pass',
    );
    await shot('field');
    for (const id of loop ? ['se'] : fork ? ['sw'] : plan.ids.slice(0, 5)) await deploy(plan, id);
    await tap(544, 1214);
    if (loop) {
        const pos = plan.post('se');
        const k = 704 / plan.map.size.height;
        await drag(screen(360 + (pos.x - 380) * k, 536 + (pos.y - 372) * k), screen(92, 1033));
        assert.ok(await page.evaluate(() => window.entry().b.slots[13] !== null));
        await tap(515, 37);
    }
    await page.waitForFunction(() => window.entry().b.mobs.length === 2);
    assert.deepEqual(await page.evaluate(() => window.entry().b.mobs.map((e) => e.route ?? 0)), [
        0,
        loop ? 0 : 1,
    ]);
    if (loop) {
        // Measure the same soldier's displacement on three straight sections, independently of inMud().
        const measure = async (axis, from, to) => {
            const samples = [];
            for (const target of [from, to]) {
                const point = await page.waitForFunction(
                    ({ axis, target, direction }) => {
                        const b = window.entry().b;
                        const { id, x, y } = b.mobs[0];
                        if (((axis === 'x' ? x : y) - target) * direction >= 0)
                            return { id, x, y, time: b.elapsed };
                    },
                    { axis, target, direction: Math.sign(to - from) },
                );
                samples.push(await point.jsonValue());
            }
            const [a, b] = samples;
            assert.equal(a.id, b.id);
            const speed = Math.hypot(b.x - a.x, b.y - a.y) / (b.time - a.time);
            console.log('MAP-05', { samples, speed });
            return { id: a.id, speed };
        };
        const before = mud && (await measure('x', 420, 555));
        await page.waitForFunction(() => window.entry().b.mobs.some((e) => e.x > 650));
        await shot('lap');
        if (mud) {
            const during = await measure('y', 265, 365);
            assert.equal(during.id, before.id);
            assert.ok(Math.abs(during.speed / before.speed - 0.75) < 1e-6);
            assert.match(await labels(), /慢.*泥地减速 25%.*[1-9] 名敌军受影响/);
            for (const [name, inside] of [
                ['mud', true],
                ['clear', false],
            ]) {
                await page.waitForFunction((inside) => {
                    const b = window.entry().b;
                    const e = b.mobs[0];
                    return inside ? e.y > 325 && e.x === 660 : e.y > 550 && e.x < 600;
                }, inside);
                const row = await page.evaluate(() => {
                    const b = window.entry().b,
                        e = b.mobs[0];
                    return { id: e.id, x: e.x, y: e.y, mud: b.road.inMud(e.s), elapsed: b.elapsed };
                });
                console.log(name, row);
                assert.equal(row.mud, inside);
                assert.equal(row.id, before.id);
                await shot(name);
            }
            const after = await measure('x', 550, 430);
            assert.equal(after.id, before.id);
            assert.ok(Math.abs(after.speed / before.speed - 1) < 1e-6);
        }
        await page.waitForFunction(() => window.entry().b.mobs.some((e) => e.x < 220 && e.y > 390));
        await shot('exit');
        await page.waitForFunction(() => window.entry().b.leaks[0] > 0);
        await shot('gate');
    } else if (fork) {
        await page.waitForFunction(() => {
            const { mobs } = window.entry().b;
            return mobs.some((e) => e.x < 250) && mobs.some((e) => e.x > 510);
        });
        await shot('split');
        await page.waitForFunction(() => window.entry().b.mobs.some((e) => e.y > 530));
        await shot('join');
    } else await shot('pair');
    await page.waitForFunction(() => window.entry().b.cursor >= 6);
    await shot('fight');
    await tap(643, 37);
    await tap(360, 865);
    await waitPage('home');
    await checkSave(progress);
};
