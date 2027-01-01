const assert = require('node:assert/strict');
const { rules } = require('../tests/fixtures.cjs');

module.exports = async function (page) {
    const { boot, resize, shot, waitPage, tap, labels, profile, checkSave } =
        await require('./preview-touch.cjs')(page, 'training');
    for (const [w, h] of [
        [320, 568],
        [402, 874],
    ]) {
        const open = async () => {
            await page.reload();
            await boot();
            await resize(w, h);
            await tap(496, 1155);
            await waitPage('heroes');
        };
        await page.evaluate(() => localStorage.clear());
        await open();
        await tap(360, 983);
        const fresh = await profile();
        await tap(360, 975);
        assert.match(await labels(), /还差 50 两/);
        assert.deepEqual(await profile(), fresh);
        await shot(w + '-locked');
        const save = structuredClone(require('../docs/v13/m4-06/legacy.json').progress);
        save.silver = 2750;
        await page.evaluate((p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)), save);
        save.unlocked = rules.campaign.slice(0, save.cleared + 1);
        await open();
        for (const [row, key, costs] of [
            [983, 'qin-ming', [50, 200, 500]],
            [287, 'lu', [500, 500, 1000]],
        ]) {
            await tap(360, row);
            for (const [i, cost] of costs.entries()) {
                const shock = key === 'lu' && i > 0;
                const action = shock ? '专精' : save.training[key] ? '培养' : '招募';
                await tap(360, 975);
                const t = await labels();
                if (action === '招募') assert.ok(t.includes('永久加入召唤池，直接获得培养 1 级'));
                if (shock) assert.ok(t.includes('震击专精 ' + (i - 1) + ' → ' + i));
                assert.ok(
                    t.includes('确认' + action) &&
                        t.includes('花费 ' + cost + ' 两银子，余下 ' + (save.silver - cost) + ' 两'),
                    t,
                );
                if (i === 0 || (shock && i === 1)) await shot(w + '-' + key + '-' + i);
                await tap(235, 745);
                assert.deepEqual(await profile(), save);
                await tap(360, 975);
                await tap(485, 745);
                save.silver -= cost;
                if (shock) save.shockLevel = i;
                else save.training[key] = (save.training[key] || 0) + 1;
                await checkSave(save);
            }
            await tap(360, 975);
            assert.match(await labels(), key === 'lu' ? /165.*已满级.*专精完成/ : /已满级.*培养完成/);
            await checkSave(save);
            await tap(360, 1096);
        }
        await tap(360, 1102);
        await waitPage('home');
        await open();
        await checkSave(save);
        await tap(360, 287);
        assert.match(await labels(), /165.*已满级.*现有 0 两/);
        await shot(w + '-max');
        console.log(
            w,
            h,
            'shortage, cancel and confirm x6, Qin Ming Lv3, Lu Lv3 mastery 2 radius 165, zero silver, both saves and reload OK',
        );
    }
};
