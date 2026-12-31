const assert = require('node:assert/strict');
module.exports = async function (page) {
    const { boot, resize, start, tap, shot, labels } = await require('./preview-touch.cjs')(page, 'fix-03');
    await page.evaluate((p) => {
        for (const key of ['ls.progress.5', 'ls.progress.5.backup'])
            localStorage.setItem(key, JSON.stringify(p));
    }, require('../docs/v13/m4-06/legacy.json').progress);
    await page.reload();
    await boot();
    await resize(320, 568);
    await tap(609, 913);
    await start(900, 1);
    const pos = await page.evaluate(() => {
        const a = window.entry(),
            b = a.b;
        b.wave = 57;
        b.coins = 37810;
        b.mode = 'fight';
        b.plan = b.plan.map((s) => ({ ...s, at: s.at + 30 }));
        [
            '45',
            '15',
            '25',
            '05',
            '15',
            '35',
            '45',
            '05',
            '03',
            '35',
            '25',
            '14',
            '34',
            '24',
            '13',
            '42',
            '22',
            '23',
            '32',
            '12',
        ].forEach((v, i) => {
            b.slots[i] = { id: 100 + i, kind: Number(v[0]), level: Number(v[1]), cd: 0 };
        });
        a.render();
        const { x, y } = a.slot(1);
        return [x, y];
    });
    await tap(...pos);
    assert.match(await labels(), /召唤5级林冲，原地合成至6级.*召唤合成 · 3200 铜钱/);
    await shot('price');
    await tap(196, 1214);
    assert.deepEqual(
        await page.evaluate(() => {
            const b = window.entry().b;
            return [b.slots[1].level, b.coins, b.slots.filter(Boolean).length];
        }),
        [6, 34610, 20],
    );
    await shot('merged');
    console.log('320x568 wave 58 full board: Lin 5 -> 6, 37810 -> 34610, 20 occupied');
};
