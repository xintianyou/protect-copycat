const assert = require('node:assert/strict');
const { rules } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, resize, tap, shot, labels, waitPage, profile } = await require('./preview-touch.cjs')(
        page,
        'prod-home',
    );
    const legacy = require('../docs/v13/m4-06/legacy.json').progress;
    const start = Date.parse(rules.challenge.start);
    await page.addInitScript(() => {
        Date.now = () => Number(localStorage.getItem('homeClock'));
    });
    for (const [name, save, time] of [
        ['fresh', null, start - 1],
        ['event', null, start],
        ['clear', legacy, start],
        [
            'return',
            { ...legacy, cleared: 2, unlocked: legacy.unlocked.slice(0, 3), endlessBest: 12 },
            Date.parse(rules.challenge.end),
        ],
    ]) {
        await page.evaluate(
            ([save, time]) => {
                localStorage.clear();
                localStorage.setItem('homeClock', String(time));
                if (save) localStorage.setItem('ls.progress.5', JSON.stringify(save));
            },
            [save, time],
        );
        await page.reload();
        await boot();
        for (const [w, h] of [
            [320, 568],
            [390, 844],
        ]) {
            await resize(w, h);
            assert.match(await labels(), /聚义堂.*开始闯关/);
            assert.match(
                await labels(),
                new RegExp(['未开放', '进行中', '已结束'][time < start ? 0 : time === start ? 1 : 2]),
            );
            assert.equal((await profile()).cleared, save?.cleared ?? 0);
            if (name === 'return') assert.match(await labels(), /最高 12 波/);
            await shot(name + w);
            if (name === 'event' && w === 390) {
                await resize(654, 1416);
                await shot('reference');
                await resize(402, 874, true);
                await shot('safe');
                await resize(390, 844);
                const y = () => page.evaluate(() => window.entry().p.pendant[0].node.position.y);
                const initial = await y();
                await page.waitForFunction(
                    (v) => Math.abs(window.entry().p.pendant[0].node.position.y - v) > 4,
                    initial,
                    { timeout: 5000 },
                );
                console.log('Pendant moved', initial, await y());
                await tap(155, 74);
                assert.equal((await profile()).sound, false);
                await shot('muted');
                await tap(155, 74);
                assert.equal((await profile()).sound, true);
                await tap(65, 469);
                await waitPage('event');
                assert.match(await labels(), /参加挑战/);
                await shot('challenge');
                await tap(360, 954);
                await waitPage('home');
            }
            if (name === 'clear' && w === 390) {
                await tap(496, 1155);
                await waitPage('heroes');
                await tap(360, 287);
                assert.match(await labels(), /返回聚义堂/);
                await shot('training');
                await tap(360, 975);
                assert.match(await labels(), /确认培养|确认专精/);
                await tap(235, 745);
                await tap(360, 1096);
                await tap(360, 1102);
                await waitPage('home');
            }
            await tap(360, 1018);
            await waitPage('levels');
            const stage = () => page.evaluate(() => window.entry().stage);
            const expected = Math.min(save?.cleared ?? 0, rules.stages.length - 1);
            assert.equal(await stage(), expected);
            await shot(name + w + '-levels');
            // The sixth slot is locked on both chapters, including the migrated six-clear save.
            await tap(494, 586);
            assert.equal(await stage(), expected);
            await tap(360, 1081);
            await waitPage('home');
        }
        console.log(name, '320/390 OK');
    }
};
