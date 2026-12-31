const assert = require('node:assert/strict');
const { adviserPoint } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, resize, tap, shot, waitPage, labels } = await require('./preview-touch.cjs')(page, 'menus');
    await boot();
    for (const [w, h] of [
        [402, 874],
        [320, 568],
    ]) {
        await resize(w, h, w === 402);
        async function capture(name, pattern) {
            assert.match(await labels(), pattern);
            await shot(w + '-' + name);
        }
        const shift = await page.evaluate(() => window.entry().homeShift);
        await tap(496, 1155 + shift);
        await waitPage('heroes');
        await capture('heroes', /秦明/);
        await tap(360, 287);
        await capture('detail', /还差/);
        await tap(360, 1096);
        await tap(360, 1102);
        await waitPage('home');
        await tap(227, 1155 + shift);
        await waitPage('quests');
        await capture('tasks', /招兵买马/);
        await tap(503, 279);
        await capture('achievements', /达成后/);
        await tap(360, 1110);
        await tap(360, 1026 + shift);
        await waitPage('levels');
        await capture('levels', /随行军师 · 吴用.*上山布阵/);
        assert.doesNotMatch(await labels(), /招募阵容|出战阵容/);
        await tap(494, 739);
        assert.equal(await page.evaluate(() => window.entry().page), 'levels');
        await tap(...adviserPoint(1));
        assert.match(await labels(), /随行军师 · 公孙胜/);
        await tap(...adviserPoint(0));
        await tap(548, 157);
        await capture('locked', /返回当前关卡/);
        await tap(360, 970);
        assert.match(await labels(), /上山布阵/);
        await tap(360, 1081);
        await waitPage('home');
        await tap(496, 1155 + shift);
        await waitPage('heroes');
        await capture('pool', /已拥有/);
        await tap(360, 983);
        await capture('reserve', /秦明/);
        await tap(360, 1096);
        await tap(360, 1102);
        await waitPage('home');
        console.log(w, h, 'heroes, quests, levels, locked chapter and pool OK');
    }
};
