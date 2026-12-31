const assert = require('node:assert/strict');
const { campaignPlan, levelPoint, rules } = require('../tests/fixtures.cjs');
module.exports = async function checkQin(page) {
    const { boot, resize, tap, shot, checkSave, labels, start, deploy } =
        await require('./preview-touch.cjs')(page, 'm4-14');
    const p = structuredClone(require('../docs/v13/m4-11/lineup-fresh.json').selected);
    await boot();
    await resize(320, 568);
    await page.evaluate((value) => {
        for (const suffix of ['', '.backup'])
            localStorage.setItem('ls.progress.5' + suffix, JSON.stringify(value));
    }, p);
    p.unlocked = rules.campaign.slice(0, p.cleared + 1);
    await page.reload();
    await boot();
    await checkSave(p);
    await tap(496, 1155);
    await shot('list');
    await tap(360, 983);
    assert.match(await labels(), /狼牙重击/);
    await checkSave(p);
    for (const [i, cost] of [50, 100, 150].entries()) {
        await tap(360, 975);
        await tap(485, 745);
        p.silver -= cost;
        p.training['qin-ming'] = i + 1;
        await checkSave(p);
    }
    assert.match(await labels(), /霹雳火.*攻击 168.*已满级/);
    await shot('max');
    await tap(360, 1096);
    await shot('team');
    await checkSave(p);
    await page.reload();
    await boot();
    await checkSave(p);
    await tap(360, 1082);
    await tap(172, 157);
    await tap(...levelPoint(5));
    await start(970, 1605);
    const plan = campaignPlan(5);
    for (const id of plan.opening) await deploy(plan, id);
    assert.match(await labels(), /秦明/);
    const result = await page.evaluate(() => {
        const b = window.entry().b;
        return [b.c.recruitPool, b.c.heroes[6].damage, b.slots.find((u) => u?.kind === 6)?.level];
    });
    assert.deepEqual(result, [[...rules.recruitPool, ...rules.reservePool], 168, 2]);
    await shot('merge');
    console.log('M4-14 320x568 legacy, training, reload, stage 6 seed 1605', JSON.stringify(result));
};
