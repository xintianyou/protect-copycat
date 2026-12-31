const assert = require('node:assert/strict');
const { adviserPoint, levelPoint, rules } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, resize, shot, waitPage, tap, labels, profile, start } =
        await require('./preview-touch.cjs')(page, 'escort');
    const selected = () => page.evaluate(() => window.entry().adviser);
    const enter = async () => {
        const shift = await page.evaluate(() => window.entry().homeShift);
        await tap(360, 1018 + shift);
        await waitPage('levels');
    };
    for (const [w, h] of [
        [320, 568],
        [402, 874],
    ]) {
        const reload = async () => {
            if (w === 402) await page.setViewportSize({ width: 390, height: 844 });
            await page.reload();
            await boot();
            await resize(w, h, w === 402);
            await enter();
        };
        await page.evaluate(() => localStorage.clear());
        await reload();
        assert.doesNotMatch(await labels(), /汤隆|破甲/);
        assert.match(await labels(), /首胜可得 100 两银子/);
        assert.equal(rules.advisers.length, 4);
        const save = await profile();
        for (const [i, a] of rules.advisers.entries()) {
            await tap(...adviserPoint(i));
            assert.equal(await selected(), i);

            const text = await labels();
            assert.ok(text.includes('随行军师 · ' + a.name));
            assert.doesNotMatch(text, /开局\s*\d+\s*(?:金|铜钱)|额外铜钱|开局铜钱不变|金币/);
            assert.ok(text.includes(['击杀铜钱 +15%', '普通攻击', '首领抵门', '出手更快'][i]));
            await shot(w + '-' + i);
        }
        await tap(...levelPoint(5));
        assert.equal(await page.evaluate(() => window.entry().stage), 0);
        await tap(360, 1081);
        await waitPage('home');
        await enter();
        assert.equal(await selected(), 3);
        assert.deepEqual(await profile(), save);
        await start(970, 7);
        assert.equal(await page.evaluate(() => window.entry().b.adviser), 3);
        assert.match(await labels(), /宋江随行.*全军攻速 \+10%/);
        await reload();
        assert.equal(await selected(), 0);
        assert.deepEqual(await profile(), { ...save, mergeGuide: 'pending' });
        console.log(w, h, 'four selections, locked stage, return, battle, restart OK');
    }
};
