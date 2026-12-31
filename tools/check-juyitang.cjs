const assert = require('node:assert/strict');
const { rules } = require('../tests/fixtures.cjs');
const { initialProgress } = require('../temp/test/Progress.js');

module.exports = async function (page) {
    const { boot, resize, shot, waitPage, tap, labels, profile, checkSave } =
        await require('./preview-touch.cjs')(page, 'jyt');
    const reload = async (safe) => {
        // Simulated wx insets are installed after boot. Trigger an actual resize even on repeated reloads.
        if (safe) await page.setViewportSize({ width: 390, height: 844 });
        await page.reload();
        await boot();
        await resize(safe ? 402 : 320, safe ? 874 : 568, safe);
        const shift = await page.evaluate(() => window.entry().homeShift);
        assert.equal(shift < 0, safe);
        await tap(496, 1155 + shift);
        await waitPage('heroes');
    };
    const seed = async (base, chapters = []) =>
        page.evaluate(
            ({ base, chapters }) => {
                localStorage.clear();
                for (const suffix of ['', '.backup']) {
                    localStorage.setItem('ls.progress.5' + suffix, JSON.stringify(base));
                    localStorage.setItem('ls.progress.5.chapters' + suffix, JSON.stringify(chapters));
                }
            },
            { base, chapters },
        );
    const breakMain = () =>
        page.evaluate(() => {
            localStorage.setItem('ls.progress.5', '{');
            localStorage.setItem('ls.progress.5.chapters', '{');
        });
    const expected = { ...initialProgress(rules.campaign), silver: 200 };
    await seed(expected);
    await reload(false);
    for (const [i, id] of ['shi-jin', 'qin-ming'].entries()) {
        await tap(360, 867 + 116 * i);
        await tap(360, 975);
        assert.match(await labels(), /永久招募.*直接获得培养 1 级.*花费 50 两.*确认招募/);
        await shot(id + '-confirm');
        await tap(235, 745);
        await checkSave(expected);
        await tap(360, 975);
        await tap(485, 745);
        await tap(485, 745);
        expected.silver -= 50;
        expected.training[id] = 1;
        expected.quests.brothers = { progress: i + 1, claimed: false };
        await checkSave(expected);
        assert.match(await labels(), /已拥有.*培养 1.*培养升至 2 级.*100 两/);
        assert.doesNotMatch(await labels(), /永久招募/);
        await shot(id + '-joined');
        await reload(false);
        await checkSave(expected);
        assert.ok((await labels()).includes('已拥有 ' + (6 + i) + ' / 7'));
    }
    await shot('seven');
    console.log(
        '320 568 both heroes: cancel, confirm twice, reload, both saves OK; silver 200 -> 150 -> 100',
    );
    const legacy = structuredClone(require('../docs/v13/m4-11/lineup-fresh.json').selected);
    const chapters = rules.campaign.slice(0, 10);
    await seed(legacy, chapters);
    const restored = { ...legacy, cleared: 10, unlocked: rules.campaign.slice(0, 11) };
    await reload(true);
    await checkSave(restored);
    await tap(360, 867);
    assert.match(await labels(), /九纹龙.*已拥有.*培养 3.*已满级/);
    await tap(360, 975);
    await checkSave(restored);
    await tap(360, 1096);
    await tap(360, 983);
    await tap(360, 975);
    await tap(485, 745);
    restored.silver -= 50;
    restored.training['qin-ming'] = 1;
    await checkSave(restored);
    await breakMain();
    await reload(true);
    assert.deepEqual(await profile(), restored);
    await shot('recovered');
    await tap(360, 983);
    await tap(360, 975);
    assert.match(await labels(), /培养升至 2 级.*花费 100 两.*确认培养/);
    await shot('train');
    await tap(485, 745);
    restored.silver -= 100;
    restored.training['qin-ming'] = 2;
    await checkSave(restored);
    await reload(true);
    await checkSave(restored);
    await tap(360, 1102);
    await waitPage('home');
    const shift = await page.evaluate(() => window.entry().homeShift);
    await tap(360, 1018 + shift);
    await waitPage('levels');
    assert.match(await labels(), /第11关.*随行军师/);
    assert.doesNotMatch(await labels(), /招募阵容|出战阵容|史进替换/);
    await tap(494, 739);
    assert.equal(await page.evaluate(() => window.entry().page), 'levels');
    await shot('legacy-levels');
    await tap(360, 970);
    await waitPage('battle');
    assert.deepEqual(await page.evaluate(() => [window.entry().b.stage, window.entry().b.c.recruitPool]), [
        10,
        ['lu', 'lin', 'wu-song', 'hua', 'li', 'shi-jin', 'qin-ming'],
    ]);
    console.log(
        '402 874 safe: legacy Shi Jin Lv3, Qin Ming Lv1, corrupt main + chapters, restore backup, train Lv2, reload both copies OK',
        JSON.stringify(await profile()),
    );
};
