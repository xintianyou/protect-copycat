const assert = require('node:assert/strict');
const fs = require('node:fs');
const { rules, adviserPoint } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, resize, shot, checkSave, labels, tap, start, waitPage } =
        await require('./preview-touch.cjs')(page, 'm5-06');
    const old = { ...require('../docs/v13/m4-06/legacy.json').progress, silver: 1500 };
    const rows = [];
    async function visit(p, seed = false) {
        if (seed)
            await page.evaluate((value) => {
                for (const key of ['ls.progress.5', 'ls.progress.5.backup'])
                    localStorage.setItem(key, JSON.stringify(value));
            }, p);
        await page.reload();
        await boot();
        await resize(320, 640);
        await checkSave(p);
        await tap(113, 913);
        await waitPage('village');
    }
    const locked = {
        ...old,
        cleared: 1,
        unlocked: rules.campaign.slice(0, 2),
        quests: { ...old.quests, campaign: { progress: 1, claimed: false } },
    };
    await visit(locked, true);
    await tap(360, 870);
    assert.match(await labels(), /通关第 2 关后解锁/);
    await checkSave(locked);
    await shot('locked');
    await visit(old, true);
    await shot('village');
    await tap(360, 870);
    await shot('confirm');
    await tap(235, 715);
    await checkSave(old);
    let p = { ...old };
    for (const [i, cost] of [100, 400, 1000].entries()) {
        await tap(360, 870);
        assert.ok((await labels()).includes('盾坊升至 ' + (i + 1) + ' 级'));
        await tap(485, 715);
        await tap(485, 715);
        p = { ...p, armory: i + 1, silver: p.silver - cost };
        await checkSave(p);
        await visit(p);
        rows.push({ level: p.armory, cost, balance: p.silver, reloaded: true });
    }
    await tap(360, 870);
    await checkSave(p);
    assert.match(await labels(), /盾坊.*开局护盾\s+150.*已满级/);
    await shot('max');
    await tap(360, 1080);
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...adviserPoint(rules.adviserPool.indexOf('zhu-wu')));
    await start(970, 6);
    const opening = await page.evaluate(() => {
        const b = window.entry().b;
        return { gate: b.gate, shield: b.shield };
    });
    assert.deepEqual(opening, { gate: 1100, shield: 350 });
    await shot('opening');
    fs.writeFileSync(
        'logs/m5-06-ledger.json',
        JSON.stringify({ initial: old.silver, rows, opening }, null, 2) + '\n',
    );
};
