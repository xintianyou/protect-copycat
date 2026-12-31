const assert = require('node:assert/strict');
const fs = require('node:fs');
const { rules, previewLayout } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, waitPage, tap, shot, labels, checkSave, deploy, resize, profile } =
        await require('./preview-touch.cjs')(page, 'm5-04');
    const progress = require('../docs/v13/m4-06/legacy.json').progress;
    const c = rules.challenge,
        start = Date.parse(c.start),
        end = Date.parse(c.end);
    await page.addInitScript((now) => {
        window.testTime = now;
        Date.now = () => window.testTime;
    }, start - 1);
    await page.evaluate((p) => {
        for (const key of ['ls.progress.5', 'ls.progress.5.backup'])
            localStorage.setItem(key, JSON.stringify(p));
    }, progress);
    async function restart() {
        await page.reload();
        await boot();
    }
    async function clock(now) {
        await page.evaluate((value) => (window.testTime = value), now);
        await page.waitForTimeout(150);
    }
    await restart();
    await resize(320, 568);
    await shot('home');
    await tap(65, 469);
    assert.match(await labels(), /未开放/);
    await shot('before');
    await tap(360, 825);
    await waitPage('event');
    await tap(360, 954);
    await waitPage('home');
    await tap(65, 469);
    await waitPage('event');
    await clock(start);
    assert.match(await labels(), /参加挑战/);
    await shot('open');
    await tap(360, 825);
    await waitPage('battle');
    const layout = previewLayout(rules, rules.campaign[0]);
    for (const id of layout.ids.slice(0, 2)) await deploy(layout, id);
    await tap(544, 1214);
    for (let i = 0; i < 30; i++) {
        const mode = await page.evaluate(() => {
            const a = window.entry(),
                b = a.b;
            for (let j = 0; j < 120 && b.active && !a.profile.challenges; j++) a.update(0.25);
            return b.mode;
        });
        if ((await profile()).challenges) break;
        if (mode === 'choice') await tap(360, 548);
        assert.notEqual(mode, 'loss');
    }
    const ready = { ...progress, challenges: { [c.id]: 'ready' } };
    await checkSave(ready);
    await shot('battle');
    await restart();
    await clock(end - 1);
    await checkSave(ready);
    await tap(65, 469);
    assert.match(await labels(), /领取 30 两/);
    assert.match(await labels(), /已达成/);
    await shot('ready');
    await tap(360, 825);
    await tap(360, 825);
    const claimed = { ...progress, silver: progress.silver + c.silver, challenges: { [c.id]: 'claimed' } };
    await checkSave(claimed);
    await restart();
    await resize(402, 874);
    await clock(start);
    await tap(65, 469);
    await tap(360, 825);
    await checkSave(claimed);
    assert.match(await labels(), /已领取/);
    await shot('claimed');
    await clock(end);
    await tap(360, 825);
    await checkSave(claimed);
    assert.match(await labels(), /已结束/);
    await shot('expired');
    // Replay the unclaimed save in a separate branch at the exact cutoff.
    await page.evaluate((p) => {
        for (const key of ['ls.progress.5', 'ls.progress.5.backup'])
            localStorage.setItem(key, JSON.stringify(p));
    }, ready);
    await restart();
    await clock(end);
    await tap(65, 469);
    await tap(360, 825);
    await checkSave(ready);
    assert.match(await labels(), /奖励已过期/);
    await shot('unclaimed');
    await tap(360, 954);
    await waitPage('home');
    const capped = { ...ready, silver: 999996 };
    await page.evaluate((p) => {
        for (const key of ['ls.progress.5', 'ls.progress.5.backup'])
            localStorage.setItem(key, JSON.stringify(p));
    }, capped);
    await restart();
    await resize(320, 568);
    await clock(start);
    await tap(65, 469);
    await tap(360, 825);
    assert.match(await labels(), /请先花费至少 27 两/);
    await checkSave(capped);
    await shot('cap');
    await tap(360, 954);
    await waitPage('home');
    await page.evaluate(() =>
        Object.assign(window.entry().c.challenge, { name: '雪夜梁山守寨挑战', waves: 999, silver: 999999 }),
    );
    await tap(65, 469);
    assert.match(await labels(), /雪夜梁山守寨挑战.*999 波.*999999 两/);
    await shot('long');
    console.log('PROD-03.4 cap', capped.silver, 'pending, long labels OK');
    console.log('M5-04', progress.silver, ready.silver, claimed.silver, 'expired', ready.silver);
    fs.writeFileSync('logs/m5-04-ledger.json', JSON.stringify({ c, progress, ready, claimed }, null, 2));
};
