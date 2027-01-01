const assert = require('node:assert/strict');
const { rules } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, resize, shot, waitPage, tap, labels, profile, checkSave } =
        await require('./preview-touch.cjs')(page, 'village');
    for (const [w, h] of [
        [320, 568],
        [402, 874],
    ]) {
        async function open() {
            if (w === 402) await page.setViewportSize({ width: 390, height: 844 });
            await page.reload();
            await boot();
            await resize(w, h, w === 402);
            const balance = (await profile()).silver;
            assert.ok((await labels()).includes(balance + ' 两银子'));
            const shift = await page.evaluate(() => window.entry().homeShift);
            await shot(w + '-home-' + balance);
            await tap(113, 913 + shift);
            await waitPage('village');
        }
        await page.evaluate(() => localStorage.clear());
        await open();
        assert.match(await labels(), /现有 0 两银子.*升级需 100 两银子，还差 100 两.*通关第 2 关后解锁/);
        await shot(w + '-locked');
        const fresh = await profile();
        await tap(510, 446);
        await tap(360, 904);
        assert.deepEqual(await profile(), fresh);
        await tap(360, 1080);
        await waitPage('home');
        const save = {
            ...require('../docs/v13/m4-06/legacy.json').progress,
            unlocked: rules.campaign.slice(0, 7),
            hall: 2,
            treasury: 2,
            armory: 2,
            silver: 3000,
        };
        await page.evaluate((p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)), save);
        await open();
        assert.match(await labels(), /升级\s*·\s*1000 两银子/);
        await shot(w + '-ready');
        await tap(360, 442);
        assert.match(await labels(), /花费 1000 两银子，余下 2000 两/);
        await shot(w + '-confirm');
        await tap(235, 715);
        assert.deepEqual(await profile(), save);
        for (const [i, id] of ['hall', 'treasury', 'armory'].entries()) {
            await tap(360, 442 + i * 230);
            const text = await labels();
            const effect = ['1100 → 1150', '20 → 30', '100 → 150'][i];
            assert.equal(text.split(effect).length, 3, text);
            assert.ok(text.includes('余下 ' + (save.silver - 1000) + ' 两'));
            if (i === 1) await shot(w + '-treasury');
            await tap(485, 715);
            save[id]++;
            save.silver -= 1000;
            await checkSave(save);
        }
        await tap(360, 1080);
        await waitPage('home');
        await open();
        await checkSave(save);
        assert.equal((await labels()).match(/已满级/g)?.length, 3);
        await shot(w + '-max');
        await tap(360, 442);
        assert.ok(!(await labels()).includes('确认升级'));
        await page.evaluate((p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)), {
            ...save,
            silver: 999999,
        });
        await open();
        assert.match(await labels(), /现有 999999 两银子/);
        await shot(w + '-cap');
        console.log(
            w,
            h,
            'lock, shortage, cancel, 3 upgrades, zero balance, both saves, return, reload and caps OK',
        );
    }
};
