const assert = require('node:assert/strict');
const fs = require('node:fs');
const { rules, previewLayout, levelPoint } = require('../tests/fixtures.cjs');

module.exports = async function checkTraining(page) {
    const { shot, waitPage, boot, checkSave, labels, profile, tap, screen, drag, start, resize, history } =
        await require('./preview-touch.cjs')(page, 'm3-02');
    const legacy = {
        version: 3,
        cleared: 3,
        unlocked: rules.campaign.slice(0, 3),
        sound: false,
        guided: true,
        mergeGuide: 'merged',
        silver: 760,
        hall: 1,
        treasury: 1,
    };
    const expected = {
        ...legacy,
        unlocked: rules.campaign.slice(0, 4),
        version: 5,
        quests: { campaign: { progress: 3, claimed: false }, village: { progress: 2, claimed: false } },
        training: {},
    };
    const reload = async () => {
        await page.reload();
        await boot();
    };
    const openList = async () => {
        await tap(496, 1155);
        await waitPage('heroes');
    };
    const closeList = async () => {
        await tap(360, 1102);
        await waitPage('home');
    };
    await boot();
    await openList();
    await tap(360, 287);
    assert.match(await labels(), /还差 50 两/);
    await shot('insufficient');
    // Seed only the disposable browser storage. Leave both old copies intact during migration.
    await page.evaluate((value) => {
        for (const key of ['ls.progress.3', 'ls.progress.3.backup']) localStorage.setItem(key, value);
    }, JSON.stringify(legacy));
    await reload();
    assert.deepEqual(await profile(), expected);

    // Observe the first naturally spawned infantryman before the second attack at normal speed.
    const firstHit = async (name, damage) => {
        await tap(360, 1082);
        await waitPage('levels');
        await tap(...levelPoint(0));
        await start(970, 1);
        const { map, post } = previewLayout(rules, rules.campaign[0]);
        const slotId = 'post-4',
            slot = post(slotId);
        const k = Math.min(720 / map.size.width, 704 / map.size.height);
        const pos = [360 + (slot.x - map.size.width / 2) * k, 536 + (slot.y - map.size.height / 2) * k];
        await tap(196, 1214);
        await drag(screen(92, 1033), screen(...pos));
        await tap(...pos);
        if (name === 'after') {
            assert.match(await labels(), /林冲.*培养 3 级.*基础攻击 75/);
            await shot('trained');
        }
        const unit = await page.evaluate((id) => {
            const { b, trial } = window.entry();
            const u = b.slots[b.fieldMap.slots.findIndex((p) => p.slotId === id)];
            return {
                seed: trial.seed,
                adviser: b.c.advisers[b.adviser].id,
                heroId: b.c.heroes[u.kind].heroId,
                level: u.level,
                gate: b.gate,
                coins: b.coins,
            };
        }, slotId);
        assert.deepEqual(unit, {
            seed: 1,
            adviser: 'wu-yong',
            heroId: 'lin',
            level: 1,
            gate: 1050,
            coins: 400,
        });
        await tap(544, 1214);
        await page.waitForFunction(() => window.entry().b.mobs[0]?.hp < 100, null, { timeout: 6000 });
        await tap(643, 37);
        const hit = await page.evaluate(() => {
            const b = window.entry().b;
            const e = b.mobs[0];
            return { enemy: b.c.enemies[e.kind].enemyId, max: e.max, hp: e.hp, damage: e.max - e.hp };
        });
        assert.deepEqual(hit, { enemy: 'soldier', max: 100, hp: 100 - damage, damage });
        await tap(360, 865);
        await waitPage('home');
        assert.deepEqual((await history()).at(-1).training, expected.training);
        assert.deepEqual(await profile(), expected);
        return { ...unit, slotId, ...hit };
    };
    const before = await firstHit('before', 66);
    await openList();
    await shot('list');
    await tap(360, 403);
    assert.match(await labels(), /林冲.*已拥有.*培养 0.*66  →  69/);
    await shot('locked');
    await tap(360, 975);
    await tap(235, 745);
    assert.deepEqual(await profile(), expected);
    for (const [i, cost] of [50, 200, 500].entries()) {
        await tap(360, 975);
        assert.ok((await labels()).includes('花费 ' + cost + ' 两'));
        if (i === 0) await shot('confirm');
        await tap(485, 745);
        await tap(485, 745);
        expected.silver -= cost;
        expected.training.lin = i + 1;
        expected.quests.brothers = { progress: 1, claimed: false };
        await checkSave(expected);
        assert.match(await labels(), /豹子头.*曾任禁军教头/);
        if (i === 0) await shot('unlocked');
    }
    assert.match(await labels(), /已满级/);
    await shot('max');
    await tap(360, 1096);
    await resize(320, 640);
    await shot('narrow');
    await resize(390, 844);
    await closeList();
    await reload();
    await checkSave(expected);
    const after = await firstHit('after', 75);
    await tap(360, 1082);
    await tap(...levelPoint(1));
    await start(970, 1);
    assert.deepEqual(
        await page.evaluate(() => {
            const b = window.entry().b;
            return [b.stage, b.c.heroes.map((h) => h.damage), b.coins, b.highest, b.gate];
        }),
        [1, [48, 75, 98, 37, 25], 500, 1, 1050],
    );
    await checkSave(expected);
    for (const key of ['ls.progress.3', 'ls.progress.3.backup'])
        assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), JSON.stringify(legacy));
    const result = {
        browser: page.context().browser().version(),
        version: rules.version,
        legacy,
        before,
        after,
        progress: expected,
    };
    fs.writeFileSync('logs/m3-02-damage.json', JSON.stringify(result, null, 2) + '\n');
    console.log('M3-02 training passed', JSON.stringify(result));
};
