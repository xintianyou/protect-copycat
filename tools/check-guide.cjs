const assert = require('node:assert/strict');
const fs = require('node:fs');
const { rules, previewLayout } = require('../tests/fixtures.cjs');
const { summarize } = require('./measure-guide.cjs');

module.exports = async function checkGuide(page) {
    const { shot, waitPage, boot, profile, history, checkSave, labels, tap, screen, drag, start } =
        await require('./preview-touch.cjs')(page, 'ux-01');
    const { map, post, ids } = previewLayout(rules, rules.campaign[0]);
    const k = Math.min(720 / map.size.width, 704 / map.size.height);
    const point = (i) => {
        const p = post(ids[i]);
        return [360 + (p.x - map.size.width / 2) * k, 536 + (p.y - map.size.height / 2) * k];
    };
    const reserve = [92, 1033];
    const recruit = () => tap(196, 1214);
    const deploy = async (i) => {
        await recruit();
        await drag(screen(...reserve), screen(...point(i)));
    };
    const enter = async (seed) => {
        await boot();
        await tap(360, 1082);
        await waitPage('levels');
        await start(970, seed);
    };
    const leave = async () => {
        await tap(643, 37);
        await tap(360, 865);
        await waitPage('home');
        return (await history()).at(-1);
    };
    const state = async (expected) => {
        const saved = await profile();
        assert.equal(saved.mergeGuide, expected);
        await checkSave(saved);
    };
    // Seed 4 draws five distinct heroes, then a second 花荣 on the first paid reinforcement.
    await enter(4);
    await deploy(0);
    assert.match(await labels(), /试着凑一对/);
    await shot('recruit');
    for (let i = 1; i < 5; i++) await deploy(i);
    await state('pending');
    assert.match(await labels(), /杀敌赚铜钱/);
    await shot('no-pair');
    await tap(544, 1214);
    await page.waitForFunction(
        () => window.entry().b.coins >= window.entry().c.price && window.entry().b.elapsed >= 8,
    );
    await state('pending');
    assert.match(await labels(), /铜钱够了/);
    await shot('earned');
    await recruit();
    await state('shown');
    assert.match(await labels(), /合成花荣/);
    await shot('late-pair');
    await tap(...reserve);
    await tap(...point(1));
    await state('merged');
    await shot('merged');
    const late = await leave();
    assert.deepEqual(
        [late.guideRun, late.seed, late.pairAt.action, late.mergeHintAt.action, late.mergeAt.action],
        ['first', 4, 11, 11, 12],
    );
    assert.ok(late.merge > 0 && late.mergeAt.seconds >= late.mergeHintAt.seconds);
    await page.reload();
    await enter(1);
    await recruit();
    await recruit();
    assert.doesNotMatch(await labels(), /跳过|合成林冲/);
    await state('merged');

    // Start a second independent profile in this disposable context only.
    await page.evaluate(() => {
        for (const k of ['ls.progress.5', 'ls.progress.5.backup', 'ls.trials.1']) localStorage.removeItem(k);
    });
    await page.reload();
    await enter(1);
    await deploy(0);
    await recruit();
    await state('shown');
    assert.match(await labels(), /合成林冲/);
    await shot('opening');
    await tap(544, 1214);
    const seen = await leave();
    assert.deepEqual(
        [seen.guideRun, seen.mergeHintAt.action, seen.mergeAt, seen.guideSkipAt],
        ['first', 3, null, null],
    );
    await page.reload();
    await enter(1);
    assert.doesNotMatch(await labels(), /先召唤|跳过/);
    await deploy(0);
    await tap(544, 1214);
    await recruit();
    assert.match(await labels(), /合成林冲/);
    await shot('retry');
    await tap(615, 917);
    await state('skipped');
    assert.doesNotMatch(await labels(), /跳过|合成林冲/);
    await shot('skip');
    const skipped = await leave();
    assert.deepEqual(
        [skipped.guideRun, skipped.mergeHintAt.action, skipped.guideSkipAt.action, skipped.mergeAt],
        ['retry', 3, 3, null],
    );
    await page.reload();
    await enter(1);
    await deploy(0);
    await recruit();
    assert.doesNotMatch(await labels(), /跳过|合成林冲/);
    await drag(screen(...reserve), screen(...point(0)));
    const manual = await leave();
    assert.deepEqual([manual.guideRun, manual.mergeHintAt, manual.mergeAt.action], [null, null, 4]);
    const rows = [late, seen, skipped, manual];
    fs.writeFileSync('logs/ux-01-trials.json', JSON.stringify(rows, null, 2) + '\n');
    console.log('UX-01 touch checks passed', summarize(rows));
};
