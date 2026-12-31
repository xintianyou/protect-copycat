const assert = require('node:assert/strict');
const { rules, campaignPlan, levelPoint } = require('../tests/fixtures.cjs');

module.exports = async (page) => {
    const reeds = process.argv.includes('--reeds');
    const stage = reeds ? 8 : 7;
    const { boot, resize, tap, waitPage, shot, start, drag, screen, profile } =
        await require('./preview-touch.cjs')(page, reeds ? 'reeds' : 'mill', true);
    // A chapter save has only six IDs in the base record.
    await page.evaluate(
        ({ base, ids }) => {
            localStorage.setItem('ls.progress.5', JSON.stringify(base));
            localStorage.setItem('ls.progress.5.chapters', JSON.stringify(ids));
        },
        { base: require('../docs/v13/m4-06/legacy.json').progress, ids: rules.campaign.slice(0, stage) },
    );
    await page.reload();
    await boot();
    assert.equal((await profile()).cleared, stage);
    await resize(320, 568);
    await tap(360, 1018);
    await waitPage('levels');
    await tap(...levelPoint(stage));
    await start(970, 1);
    const plan = campaignPlan(stage);
    const k = Math.min(720 / plan.map.size.width, 704 / plan.map.size.height);
    const target = (i, offset = 0) => {
        const p = plan.map.slots[i];
        return screen(360 + (p.x - 380 + offset) * k, 536 + (p.y - 372) * k);
    };
    const reserve = () => screen(92, 1033);
    const occupant = () => page.evaluate(() => window.entry().b.slots.findIndex(Boolean));
    await shot('small');
    await tap(196, 1214);
    for (const width of [320, 402]) {
        if (width === 402) await resize(402, 874, true);
        for (let i = 0; i < plan.ids.length; i++) {
            await drag(reserve(), target(i, i % 2 ? 36 : -36));
            assert.equal(await occupant(), i);
            if (i === plan.ids.length - 1) await shot(width + '-post');
            await drag(target(i), reserve());
            assert.equal(await occupant(), plan.ids.length);
        }
        await drag(reserve(), target(0, 52));
        assert.equal(await occupant(), plan.ids.length);
        console.log(width, plan.ids.length, 'edge drops and returns, outside rejected');
    }
    await resize(320, 568);
    await drag(reserve(), target(0));
    await tap(544, 1214);
    await drag(target(0), reserve());
    assert.equal(await occupant(), plan.ids.length);
    // Freeze the clock on the first approach so the screenshot precedes the leak.
    await page.evaluate(async () => {
        const { game } = await System.import('cc');
        const tick = game._calculateDT.bind(game);
        game._calculateDT = (fixed) => {
            const dt = tick(fixed);
            const b = window.entry().b;
            return !window.allowBreach && b.mobs.some((m) => m.s >= b.road.length - 26) ? 0 : dt;
        };
    });
    for (const [name, distance] of reeds
        ? [
              ['north', 350],
              ['east', 900],
              ['south', 1450],
              ['west', 1890],
              ['pool', 2480],
              ['gate', 2630],
          ]
        : [
              ['north', 700],
              ['bridge', 1075],
              ['south', 1500],
              ['gate', 1995],
          ]) {
        await page.waitForFunction((d) => window.entry().b.mobs.some((m) => m.s >= d), distance);
        await shot(name);
    }
    await page.evaluate(() => {
        window.allowBreach = true;
    });
    await page.waitForFunction(() => window.entry().b.over);
    assert.equal(await page.evaluate(() => window.entry().b.mode), 'loss');
    await shot('loss');
    await start(819, 1);
    assert.equal(await page.evaluate(() => window.entry().b.level.mapId), plan.map.mapId);
    // Isolate the two longest forecasts after a real defeat and retry.
    await page.evaluate(async () => {
        const { game } = await System.import('cc');
        game._calculateDT = () => 0;
    });
    for (const wave of [3, rules.stages[stage].waves.length]) {
        await page.evaluate((wave) => {
            const b = window.entry().b;
            while (b.wave < wave - 1) b.nextWave();
            window.entry().render();
        }, wave);
        await shot(wave === 3 ? 'mixed' : 'forecast');
        const lines = await page.evaluate(async () => {
            const { UITransform } = await System.import('cc');
            return window
                .entry()
                .p.pool.filter(
                    (i) => i.node.active && i.label && [162, 905, 935].includes(-i.node.position.y),
                )
                .map((i) => {
                    const half = i.node.getComponent(UITransform).width / 2;
                    return [i.label.string, i.node.position.x - half, i.node.position.x + half];
                });
        });
        console.log(plan.map.name, wave, JSON.stringify(lines));
        assert.equal(lines.length, 3);
        for (const [, left, right] of lines) assert.ok(left > 20 && right < 700);
    }
    console.log('320x568 unguarded march, breach, defeat and retry passed');
};
