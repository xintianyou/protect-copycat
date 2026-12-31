const assert = require('node:assert/strict');
const fs = require('node:fs');
const { rules, levelPoint, previewLayout } = require('../tests/fixtures.cjs');

module.exports = async function checkQuests(page) {
    const { shot, waitPage, boot, checkSave, labels, profile, tap, screen, drag, start, resize, history } =
        await require('./preview-touch.cjs')(page, 'm3-03');
    const open = async () => {
        await tap(227, 1155);
        await waitPage('quests');
    };
    const reload = async () => {
        await page.reload();
        await boot();
    };
    const legacy = {
        version: 4,
        cleared: 3,
        unlocked: rules.campaign.slice(0, 3),
        guided: true,
        sound: false,
        mergeGuide: 'merged',
        training: { lin: 3 },
        hall: 1,
        treasury: 1,
        silver: 10,
    };
    const expected = {
        ...legacy,
        unlocked: rules.campaign.slice(0, 4),
        version: 5,
        quests: {
            campaign: { progress: 3, claimed: false },
            village: { progress: 2, claimed: false },
            brothers: { progress: 1, claimed: false },
        },
    };
    await boot();
    await open();
    await shot('empty');
    await tap(547, 408);
    assert.equal((await profile()).silver, 0);
    await page.evaluate((value) => {
        for (const key of ['ls.progress.4', 'ls.progress.4.backup']) localStorage.setItem(key, value);
    }, JSON.stringify(legacy));
    await reload();
    assert.deepEqual(await profile(), expected);
    await shot('legacy-home');
    await open();
    assert.match(await labels(), /群英聚义/);
    await resize(320, 640);
    await shot('legacy-narrow');
    await resize(402, 874, true);
    await shot('legacy-safe');
    await tap(547, 570);
    await tap(547, 570);
    expected.silver += 80;
    expected.quests.campaign.claimed = true;
    await checkSave(expected);
    await resize(390, 844);
    await page.evaluate(() => localStorage.setItem('ls.progress.5', '{'));
    await reload();
    assert.deepEqual(await profile(), expected);
    await open();
    await tap(547, 570);
    assert.deepEqual(await profile(), expected);
    await tap(547, 732);
    expected.silver += 40;
    expected.quests.village.claimed = true;
    await checkSave(expected);
    await tap(360, 1110);
    // Abandon after a real merge and kill. No completed run, no task progress.
    await tap(360, 1082);
    await tap(...levelPoint(0));
    await start(970, 1);
    const { map, post } = previewLayout(rules, rules.campaign[0]);
    const k = Math.min(720 / map.size.width, 704 / map.size.height),
        slot = post('post-4');
    for (let i = 0; i < 2; i++) {
        await tap(196, 1214);
        await drag(
            screen(92, 1033),
            screen(360 + (slot.x - map.size.width / 2) * k, 536 + (slot.y - map.size.height / 2) * k),
        );
    }
    await tap(544, 1214);
    await page.waitForFunction(() => window.entry().b.kills > 0, null, { timeout: 6000 });
    await tap(643, 37);
    await tap(360, 865);
    await waitPage('home');
    const abandoned = (await history()).at(-1);
    assert.equal(abandoned.result, 'abandon');
    assert.equal(abandoned.recruits, 2);
    assert.equal(abandoned.highest, 2);
    assert.ok(abandoned.kills > 0);
    assert.deepEqual(abandoned.questGains, {});
    await reload();
    await checkSave(expected);
    await open();
    await shot('abandon');
    for (const key of ['ls.progress.4', 'ls.progress.4.backup'])
        assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), JSON.stringify(legacy));
    fs.writeFileSync(
        'logs/m3-03-migration.json',
        JSON.stringify(
            { browser: page.context().browser().version(), legacy, expected, abandoned },
            null,
            2,
        ) + '\n',
    );
    const capped = {
        ...expected,
        silver: 999999,
        quests: { ...expected.quests, muster: { progress: 10, claimed: false } },
    };
    await page.evaluate((value) => {
        for (const key of ['ls.progress.5', 'ls.progress.5.backup']) localStorage.setItem(key, value);
    }, JSON.stringify(capped));
    await reload();
    await open();
    await tap(547, 408);
    await checkSave(capped);
    assert.match(await labels(), /余额将超限/);
    await shot('limit');
    console.log('M3-03 migration, claims, backup, abandon and cap passed');

    for (const [w, h] of [
        [320, 568],
        [402, 874],
    ]) {
        const save = structuredClone(capped);
        save.silver = 0;
        for (const q of rules.quests) save.quests[q.questId] = { progress: q.target, claimed: false };
        await page.evaluate((value) => {
            for (const key of ['ls.progress.5', 'ls.progress.5.backup']) localStorage.setItem(key, value);
        }, JSON.stringify(save));
        await reload();
        await resize(w, h);
        assert.match(await labels(), /8 可领/);
        await open();
        for (const group of ['task', 'achievement']) {
            if (group === 'achievement') await tap(503, 279);
            const rows = rules.quests.filter((q) => q.group === group);
            for (const [i, q] of rows.entries()) {
                const y = 408 + 162 * i;
                assert.ok((await labels()).includes(q.target + ' / ' + q.target));
                await tap(547, y);
                await tap(547, y);
                save.silver += q.silver;
                save.quests[q.questId].claimed = true;
                await checkSave(save);
                assert.ok((await labels()).includes(q.name + ' 已领取 ' + q.silver + ' 两'));
                if (i === 1) await shot(w + '-' + group);
            }
        }
        assert.equal(save.silver, 330);
        await tap(360, 1094);
        await waitPage('home');
        assert.doesNotMatch(await labels(), /可领/);
        await reload();
        await checkSave(save);
        await open();
        for (const x of [217, 503]) {
            await tap(x, 279);
            assert.equal((await labels()).match(/已领取/g)?.length, 4);
            await tap(547, 408);
            await checkSave(save);
        }
        await shot(w + '-saved');
        console.log(w, h, '8 double taps, 330 silver, return, both saves and reload passed');
    }
};
