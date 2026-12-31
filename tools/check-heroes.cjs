const assert = require('node:assert/strict');
const { rules } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, resize, shot, waitPage, tap, labels, profile } = await require('./preview-touch.cjs')(
        page,
        'heroes',
    );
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
        assert.match(await labels(), /已拥有 5 \/ 7.*史进.*招募需50两银子.*秦明.*招募需50两银子/);
        await tap(360, 287);
        assert.match(await labels(), /花和尚.*已拥有.*倒拔垂杨柳/);
        await tap(360, 1096);
        await shot(w + '-list');
        await tap(360, 983);
        assert.match(await labels(), /未招募.*加入召唤池.*永久招募.*还差 50 两/);
        await shot(w + '-locked');
        await tap(360, 975);
        assert.match(await labels(), /还差 50 两/);
        await tap(360, 1096);
        await tap(360, 1102);
        await waitPage('home');
        const save = structuredClone(require('../docs/v13/m4-06/legacy.json').progress);
        for (const hero of rules.heroes) save.training[hero.heroId] = 3;
        await page.evaluate((p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)), save);
        save.unlocked = rules.campaign.slice(0, save.cleared + 1);
        await open();
        assert.deepEqual(await profile(), save);
        assert.equal((await labels()).match(/培养满级/g)?.length, 7);
        await shot(w + '-trained');
        for (const [i, hero] of rules.heroes.entries()) {
            await tap(360, 287 + i * 116);
            const t = await labels();
            assert.ok(t.includes(hero.training.story), t);
            if (i) assert.match(t, /已满级/);
            if (i >= 5) await shot(w + '-' + hero.heroId);
            await tap(360, 1096);
            assert.match(await labels(), /聚义堂/);
        }
        await tap(360, 1102);
        await waitPage('home');
        await open();
        assert.deepEqual(await profile(), save);
        assert.match(await labels(), /聚义堂/);
        console.log(w, h, 'locked, shortage, seven stories, cap, return, reload OK');
    }
};
