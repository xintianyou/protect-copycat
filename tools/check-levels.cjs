const assert = require('node:assert/strict');
const { adviserPoint, levelPoint, rules } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

module.exports = async function checkLevels(page) {
    const { shot, boot, profile, labels, tap, resize, start } = await previewTouch(page, 'm4-03-menu');
    const old = require('../docs/v13/m4-01/fresh.json').progress;
    const selected = () => page.evaluate(() => [window.entry().stage, window.entry().adviser]);
    const open = async (p, stage) => {
        await page.evaluate((data) => {
            localStorage.setItem('ls.progress.5', data);
            localStorage.setItem('ls.progress.5.backup', data);
        }, JSON.stringify(p));
        await page.reload();
        await boot();
        await tap(360, 1082);
        assert.deepEqual(await selected(), [stage, 0]);
    };
    await open(old, 4);
    assert.deepEqual(await profile(), { ...old, unlocked: rules.campaign.slice(0, 5) });
    await resize(375, 667);
    await tap(...levelPoint(5));
    assert.deepEqual(await selected(), [4, 0]);
    assert.match(await labels(), /第6关 · 未解锁 两赢童贯/);
    assert.match(await labels(), /首胜可得 300 两/);
    await shot('locked');
    await resize(390, 844);
    const cleared = require('../docs/v13/m4-02/fresh.json').progress;
    await open(cleared, 5);
    assert.deepEqual(await profile(), { ...cleared, unlocked: rules.campaign });
    for (const [w, h, safe, name] of [
        [320, 640, false, 'narrow'],
        [375, 667, false, 'short'],
        [402, 874, true, 'safe'],
    ]) {
        await resize(w, h, safe);
        await tap(...adviserPoint(1));
        for (const stage of rules.stages.keys()) {
            await tap(...levelPoint(stage));
            assert.deepEqual(await selected(), [stage, 1]);
        }
        await tap(360, 690);
        assert.deepEqual(await selected(), [5, 1]);
        assert.match(await labels(), /首胜可得 350 两/);
        await shot(name);
    }
    await start(970);
    assert.deepEqual(await page.evaluate(() => [window.entry().b.level.levelId, window.entry().b.adviser]), [
        'tong-guan',
        1,
    ]);
    console.log('M4-03 six production cards passed', page.context().browser().version());
};
