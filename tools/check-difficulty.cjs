const assert = require('node:assert/strict');
const fs = require('node:fs');
const { rules, campaignPlan, adviserPoint } = require('../tests/fixtures.cjs');
module.exports = async (page) => {
    const { boot, tap, waitPage, start, deploy, shot, history, profile } =
        await require('./preview-touch.cjs')(page, 'bal', true);
    const stage = 29,
        plan = campaignPlan(stage);
    await page.evaluate((ids) => {
        localStorage.setItem(
            'ls.progress.5',
            JSON.stringify({
                version: 5,
                quests: {},
                training: {},
                silver: 0,
                hall: 0,
                treasury: 0,
                cleared: 6,
                unlocked: ids.slice(0, 6),
                guided: true,
                mergeGuide: 'merged',
                sound: false,
            }),
        );
        localStorage.setItem('ls.progress.5.chapters', JSON.stringify(ids.slice(0, 29)));
    }, rules.campaign);
    await page.reload();
    await boot();
    await tap(360, 1018);
    await waitPage('levels');
    await tap(...adviserPoint(0));
    for (const active of [false, true]) {
        await start(active ? 819 : 970, 1);
        assert.equal(await page.evaluate(() => window.entry().stage), stage);
        for (const id of plan.opening) await deploy(plan, id);
        // Advance whole simulation frames, leaving the normal choice and settlement transitions in BattleFlow.
        await page.evaluate((active) => {
            const b = window.entry().b;
            const tick = b.tick.bind(b);
            window.deployed = 0;
            b.tick = (dt) => {
                if (b.buffs.length > window.deployed) return;
                for (let i = 0; i < 12 && b.active; i++) {
                    if (active && b.buffs.length === 2) {
                        const field = b.fieldMap.slots.map((_, i) => i);
                        const partner = (src) => field.find((j) => b.result(src, j) === 'merge');
                        while (!b.blocked && b.active) {
                            const r = b.slots.indexOf(null, b.field);
                            if (!b.recruit()) break;
                            let dst = field.find((j) => !b.slots[j]) ?? partner(r);
                            if (dst == null) {
                                dst = field.find((j) => partner(j) != null);
                                if (dst == null) break;
                                b.move(dst, partner(dst));
                            }
                            b.move(r, dst);
                        }
                    }
                    tick(dt);
                    if (b.wave === 24 && b.mobs.some((e) => e.kind === 4)) break;
                }
            };
        }, active);
        await tap(544, 1214);
        for (const ids of plan.reinforcements) {
            await page.waitForFunction(() => window.entry().b.mode === 'choice');
            await tap(360, 548);
            for (const id of ids) await deploy(plan, id);
            assert.equal(
                await page.evaluate(() => {
                    const b = window.entry().b;
                    window.deployed = b.buffs.length;
                    return b.recruits;
                }),
                10,
            );
        }
        if (active) {
            await page.waitForFunction(() => window.entry().b.mobs.some((e) => e.kind === 4));
            await shot('boss');
        }
        await page.waitForFunction(() => window.entry().b.over);
        await shot(active ? 'win' : 'loss');
        const run = (await history()).at(-1);
        console.log(run.result, run.kills, run.recruits);
        assert.equal(run.result, active ? 'win' : 'loss');
    }
    const runs = await history();
    fs.writeFileSync('logs/bal-browser.json', JSON.stringify(runs, null, 2));
    await page.reload();
    await boot();
    assert.equal((await profile()).cleared, 30);
    assert.equal((await profile()).silver, 1550);
};
