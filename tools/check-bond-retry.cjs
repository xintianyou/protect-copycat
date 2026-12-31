const assert = require('node:assert/strict');
const { campaignPlan } = require('../tests/fixtures.cjs');
const { initialProgress } = require('../temp/test/Progress.js');
const { rules } = require('../tests/fixtures.cjs');
module.exports = async (page) => {
    const { boot, start, resize, deploy, tap, labels, profile, history } =
        await require('./preview-touch.cjs')(page, 'bond-retry');
    const shot = (name) => page.screenshot({ path: 'docs/bond/01-4/' + name + '.png' });
    const save = {
        ...initialProgress(rules.campaign),
        cleared: 6,
        unlocked: rules.campaign.slice(0, 7),
        guided: true,
        training: { 'shi-jin': 1, 'qin-ming': 1 },
    };
    await page.evaluate((p) => {
        localStorage.clear();
        for (const k of ['', '.backup']) localStorage.setItem('ls.progress.5' + k, JSON.stringify(p));
    }, save);
    await page.reload();
    await boot();
    await resize(320, 568);
    await tap(609, 913);
    await start(900, 1243);
    const plan = campaignPlan(0);
    for (const post of ['post-4', 'post-14']) await deploy(plan, post);
    assert.match(await labels(), /少华旧交/);
    await tap(544, 1214);
    await tap(643, 32);
    assert.match(await labels(), /史进与鲁智深 攻速 \+5% 已激活/);
    await shot('endless');
    await tap(360, 742);
    for (let i = 0; i < 60; i++) {
        const mode = await page.evaluate(() => {
            const a = window.entry(),
                b = a.b;
            for (let j = 0; j < 120 && b.active; j++) a.update(0.25);
            return b.mode;
        });
        if (mode === 'loss') break;
        if (mode === 'choice') await tap(360, 548);
    }
    assert.match(await labels(), /波失守/);
    await shot('loss');
    const saved = await profile();
    console.log('endless reward', JSON.stringify((await history()).at(-1).reward));
    await tap(360, 819);
    assert.deepEqual(
        await page.evaluate(() => {
            const b = window.entry().b;
            return [
                b.endless,
                b.mode,
                b.c.recruitPool.length,
                b.wave,
                b.recruits,
                b.elapsed,
                b.gate === b.c.gate,
                b.slots.every((u) => !u),
                b.c.bonds.some((g) => b.hasBond(g.id)),
            ];
        }),
        [true, 'ready', 7, 0, 0, 0, true, true, false],
    );
    assert.deepEqual(await profile(), saved);
    await shot('retry');
    console.log('Seven heroes retained, no active bonds, empty board, full gate, no repeated reward');
};
