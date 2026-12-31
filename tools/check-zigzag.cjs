const assert = require('node:assert/strict');
const { beforeChapter, campaignPlan, levelPoint, adviserPoint } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');
module.exports = async function checkMap(page) {
    const chapter = process.argv.includes('--chapter');
    const { shot, boot, tap, resize, start, waitPage, deploy, screen, drag, checkSave } = await previewTouch(
        page,
        chapter ? 'map-06' : 'map-01',
    );
    const progress = require('../docs/v13/m4-06/fresh.json').progress;
    await page.evaluate((value) => {
        for (const key of ['ls.progress.5', 'ls.progress.5.backup']) localStorage.setItem(key, value);
    }, JSON.stringify(progress));
    await page.reload();
    await boot();
    await resize(320, 568);
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...levelPoint(5));
    await tap(...adviserPoint(0));
    await start(970);
    const plan = campaignPlan(5, chapter ? undefined : beforeChapter);
    assert.equal(await page.evaluate(() => window.entry().b.level.mapId), plan.map.mapId);
    await shot('field');
    const edge = plan.post(chapter ? 'east-rock' : 'west-rock');
    const point = async (dx) => page.evaluate((p) => window.entry().screen(p), { x: edge.x + dx, y: edge.y });
    await tap(196, 1214);
    for (const dx of [-52, -42]) {
        const { x, y } = await point(dx);
        await drag(screen(92, 1033), screen(x, y));
        assert.equal(
            await page.evaluate(() => window.entry().b.slots.findIndex(Boolean)),
            dx === -52 ? 12 : plan.ids.indexOf(edge.slotId),
        );
    }
    for (const id of ['entry-watch', 'lower-elbow', 'upper-elbow', 'gate-watch']) await deploy(plan, id);
    const { x, y } = await point(0);
    await tap(x, y);
    await shot('range');
    await tap(544, 1214);
    await page.waitForFunction(() => window.entry().b.mobs.length >= 3);
    await shot('fight');
    await tap(643, 37);
    await tap(360, 865);
    await waitPage('home');
    await checkSave(progress);
};
