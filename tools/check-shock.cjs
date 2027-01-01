const assert = require('node:assert/strict');
const fs = require('node:fs');
module.exports = async function (page) {
    const { boot, resize, shot, checkSave, labels, tap, waitPage } = await require('./preview-touch.cjs')(
        page,
        'm5-07',
    );
    const p = structuredClone(require('../docs/v13/m4-06/legacy.json').progress);
    p.silver = 2000;
    await page.evaluate((value) => {
        for (const key of ['ls.progress.5', 'ls.progress.5.backup'])
            localStorage.setItem(key, JSON.stringify(value));
    }, p);
    async function visit() {
        await page.reload();
        await boot();
        await resize(320, 640);
        await checkSave(p);
        await tap(496, 1155);
        await waitPage('heroes');
        await tap(360, 297);
    }
    await visit();
    const rows = [];
    assert.match(await labels(), /满级开放震击专精/);
    await shot('legacy');
    for (const [i, cost] of [500, 500, 1000].entries()) {
        await tap(360, 975);
        assert.ok((await labels()).includes('花费 ' + cost + ' 两'));
        if (i === 1) {
            await shot('confirm');
            await tap(235, 745);
            await checkSave(p);
            await tap(360, 975);
        }
        await tap(485, 745);
        await tap(485, 745);
        p.silver -= cost;
        if (!i) p.training.lu = 3;
        else p.shockLevel = i;
        await checkSave(p);
        await visit();
        assert.ok((await labels()).includes('震击半径  ' + (155 + i * 5)), await labels());
        rows.push({ cost, training: p.training.lu, shockLevel: i, silver: p.silver, reloaded: true });
        await shot(['unlock', 'first', 'max'][i]);
    }
    await tap(360, 975);
    await checkSave(p);
    assert.match(await labels(), /已满级.*专精完成/);
    fs.writeFileSync('logs/m5-07-ledger.json', JSON.stringify({ initial: 1090, rows }, null, 2) + '\n');
};
