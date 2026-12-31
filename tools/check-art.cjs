const assert = require('node:assert/strict');
const { rules, levelPoint, previewLayout } = require('../tests/fixtures.cjs');
module.exports = async function checkArt(page) {
    const { boot, resize, tap, shot, labels, waitPage, start, deploy } = await require('./preview-touch.cjs')(
        page,
        'art-01',
    );
    await page.evaluate(
        (p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)),
        require('../docs/v13/m4-06/legacy.json').progress,
    );
    await page.reload();
    await boot();
    await resize(320, 568);
    await shot('home');
    await tap(496, 1155);
    await waitPage('heroes');
    await shot('list');
    await tap(360, 297);
    assert.match(await labels(), /鲁智深/);
    await shot('detail');
    await page.reload();
    await boot();
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...levelPoint(0));
    await start(970, 50);
    const plan = previewLayout(rules, rules.campaign[0]);
    for (const id of plan.ids.slice(0, 3)) await deploy(plan, id);
    assert.deepEqual(
        await page.evaluate(() =>
            window
                .entry()
                .b.slots.filter(Boolean)
                .map((u) => u.kind)
                .sort(),
        ),
        [0, 1, 4],
    );
    await page.waitForTimeout(500);
    await shot('field');
    await tap(544, 1214);
    await page.waitForFunction(() => window.entry().b.mobs.length > 0);
    await shot('combat');
    await page.reload();
    await boot();
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...levelPoint(1));
    await start(970, 50);
    const ridge = previewLayout(rules, rules.campaign[1]);
    await deploy(ridge, ridge.ids[0]);
    await shot('ridge');
};
