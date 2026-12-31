const assert = require('node:assert/strict');
const { rules, levelPoint, previewLayout } = require('../tests/fixtures.cjs');
module.exports = async function checkLu(page) {
    const { boot, resize, tap, shot, labels, waitPage, start, deploy, screen, drag } =
        await require('./preview-touch.cjs')(page, 'prod-lu');
    const plan = previewLayout(rules, rules.campaign[0]);
    const id = plan.ids[2];
    const { width, height } = plan.map.size;
    const k = Math.min(720 / width, 704 / height);
    const post = plan.post(id);
    const x = 360 + (post.x - width / 2) * k,
        y = 536 + (post.y - height / 2) * k;
    for (const [w, h] of [
        [320, 568],
        [390, 844],
    ]) {
        await page.evaluate(
            (p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)),
            require('../docs/v13/m4-06/legacy.json').progress,
        );
        await page.reload();
        await boot();
        await resize(w, h);
        await tap(496, 1155);
        await waitPage('heroes');
        await tap(360, 297);
        assert.match(await labels(), /鲁智深/);
        await shot(w + '-detail');
        await page.reload();
        await boot();
        await tap(360, 1082);
        await waitPage('levels');
        await tap(...levelPoint(0));
        await start(970, 50);
        for (const slot of plan.ids.slice(0, 2)) await deploy(plan, slot);
        await tap(196, 1214);
        await page.waitForTimeout(500);
        await shot(w + '-reserve');
        await drag(screen(92, 1033), screen(x, y), async () => {
            await page.waitForTimeout(200);
            await shot(w + '-drag');
        });
        const state = await page.evaluate(() => {
            const b = window.entry().b;
            return [b.elapsed, b.slots.findIndex((u) => u?.kind === 0)];
        });
        console.log(w, h, id, x, y, state);
        assert.equal(state[0], 0);
        assert.equal(state[1], 13);
        assert.equal(id, 'post-14');
        await page.waitForTimeout(550);
        await shot(w + '-field');
        await tap(544, 1214);
        await page.waitForFunction(() => window.entry().b.mobs.length > 0);
        await shot(w + '-combat');
    }
};
