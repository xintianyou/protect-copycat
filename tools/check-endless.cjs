const assert = require('node:assert/strict');
const fs = require('node:fs');
const { rules, previewLayout } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, start, waitPage, checkSave, tap, shot, labels, resize, deploy, history } =
        await require('./preview-touch.cjs')(page, 'm5-02');
    const progress = require('../docs/v13/m4-06/legacy.json').progress;
    await page.evaluate((p) => {
        for (const k of ['ls.progress.5', 'ls.progress.5.backup']) localStorage.setItem(k, JSON.stringify(p));
    }, progress);
    await page.reload();
    await boot();
    await resize(320, 568);
    assert.match(await labels(), /最高 0 波.*首通奖5两/);
    await shot('home');
    async function play(name) {
        let paused;
        await tap(609, 913);
        await start(900, 1);
        assert.match(await labels(), /无限试炼/);
        await shot(name + '-ready');
        const layout = previewLayout(rules, rules.campaign[0]);
        await deploy(layout, layout.ids[0]);
        await tap(544, 1214);
        await tap(643, 32);
        const time = () => page.evaluate(() => window.entry().b.elapsed);
        paused = await time();
        await shot(name + '-pause');
        assert.equal(await time(), paused);
        await tap(360, 742);
        // Advance fixed simulation steps between frames, leaving combat and settlement intact.
        for (let i = 0; i < 30; i++) {
            const mode = await page.evaluate(() => {
                const a = window.entry(),
                    b = a.b;
                for (let j = 0; j < 120 && b.active; j++) a.update(0.25);
                return b.mode;
            });
            if (mode === 'loss') break;
            if (mode === 'choice') await tap(360, 548);
        }
        assert.match(await labels(), /波失守/);
        await shot(name);
        return paused;
    }
    const paused = await play('loss');
    const before = progress.silver;
    const receipt = (await history()).at(-1).reward;
    assert.deepEqual(receipt, { defended: 9, previous: 0, best: 9, base: 5, amount: 5, balance: before + 5 });
    assert.match(await labels(), /新纪录.*9 波.*试炼奖励.*\+5 两/);
    const after = {
        ...progress,
        unlocked: [...progress.unlocked, 'lake-crossing'],
        silver: before + 5,
        endlessBest: 9,
    };
    await checkSave(after);
    await tap(360, 819);
    await tap(360, 819);
    assert.match(await labels(), /第 1 波/);
    await shot('retry');
    assert.deepEqual(
        await page.evaluate(() => {
            const b = window.entry().b;
            return [b.endless, b.mode, b.wave, b.elapsed, b.recruits, b.gate === b.c.gate];
        }),
        [true, 'ready', 0, 0, 0, true],
    );
    await tap(643, 32);
    await tap(360, 865);
    assert.match(await labels(), /确认放弃本局无尽挑战/);
    await tap(485, 715);
    await waitPage('home');
    await checkSave(after);
    await page.reload();
    await boot();
    await checkSave(after);
    assert.match(await labels(), /最高 9 波.*10波奖10两/);
    await shot('restart');
    await tap(360, 1082);
    await waitPage('levels');
    await shot('levels');
    await checkSave(after);
    const rows = await history();
    assert.deepEqual(
        rows.map((x) => [x.levelId, x.result]),
        [
            ['endless', 'loss'],
            ['endless', 'abandon'],
        ],
    );
    assert.deepEqual(rows[0].reward, receipt);
    assert.equal(rows[1].reward, null);
    fs.writeFileSync('logs/m5-02-touch.json', JSON.stringify({ progress, after, paused, rows }, null, 2));

    await page.reload();
    await boot();
    await resize(402, 874);
    await play('tie');
    assert.match(await labels(), /追平纪录.*9 波.*本局无奖励.*10 波可领奖/);
    await tap(360, 944);
    await waitPage('home');
    await checkSave(after);
    assert.equal((await history()).at(-1).reward.amount, 0);
    await page.evaluate(
        (p) => {
            for (const k of ['ls.progress.5', 'ls.progress.5.backup'])
                localStorage.setItem(k, JSON.stringify(p));
        },
        { ...progress, silver: 999997 },
    );
    await page.reload();
    await boot();
    await resize(402, 874);
    assert.match(await labels(), /首通奖2两/);
    await play('cap');
    assert.match(await labels(), /试炼奖励.*\+2 两.*银两已达上限/);
    await tap(360, 944);
    await waitPage('home');
    await page.reload();
    await boot();
    await resize(402, 874);
    await checkSave({ ...after, silver: 999999 });
    assert.match(await labels(), /最高 9 波(?!.*波奖)/);
    await shot('full');
    console.log(
        '320x568 loss +5, retry, abandon, reload, levels passed. 402x874 tie +0, cap +2, return and both saves after reload passed.',
    );
};
