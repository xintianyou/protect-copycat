const assert = require('node:assert/strict');
const fs = require('node:fs');
const { campaignPlan, levelPoint, rules } = require('../tests/fixtures.cjs');

module.exports = async function checkSummon(page) {
    const { boot, resize, tap, waitPage, start, deploy, profile, labels, history, checkSave, shot } =
        await require('./preview-touch.cjs')(page, 'summon', true);
    const plan = campaignPlan(0);
    const lineup = [...rules.recruitPool, ...rules.reservePool];
    const training = { 'shi-jin': 1, 'qin-ming': 1 };
    const home = async (x, y) => tap(x, y + (await page.evaluate(() => window.entry().homeShift)));
    const enter = async (pool) => {
        await home(360, 1018);
        await waitPage('levels');
        await tap(...levelPoint(0));
        assert.doesNotMatch(await labels(), /开局\s*\d+\s*(?:金|铜钱)|召唤\s*\d+\s*(?:金|铜钱)/);
        assert.match(await labels(), /(?:首胜|重玩获胜)可得 \d+ 两银子/);
        await start(970, pool.length === 7 ? 1329 : 1);
        assert.deepEqual(
            await page.evaluate(() => {
                const b = window.entry().b;
                return [b.c.recruitPool, b.coins, b.highest, b.freeRecruits, b.firstMerge];
            }),
            [pool, 500, 1, 0, -1],
        );
        assert.match(await labels(), /召唤  ·  100 铜钱/);
        assert.doesNotMatch(await labels(), /招募/);
    };
    const play = async (name, pool) => {
        await enter(pool);
        for (const id of plan.opening) await deploy(plan, id);
        await tap(643, 32);
        assert.match(await labels(), /召唤 5 次/);
        await tap(360, 742);
        await tap(544, 1214);
        const wait = () =>
            page.waitForFunction(
                () => {
                    const b = window.entry().b;
                    return b.over || b.mode === 'choice';
                },
                null,
                { timeout: 90000 },
            );
        for (const posts of plan.reinforcements) {
            await wait();
            assert.equal(await page.evaluate(() => window.entry().b.mode), 'choice');
            await tap(360, 548);
            for (const id of posts) await deploy(plan, id);
        }
        await wait();
        const run = (await history()).at(-1);
        assert.equal(run.result, 'win');
        assert.deepEqual(run.recruitPool, pool);
        assert.equal(run.highest, 2);
        assert.equal(run.recruits, plan.opening.length + plan.reinforcements.flat().length);
        assert.match(await labels(), new RegExp('好汉最高 2 级.*召唤 ' + run.recruits + ' 次'));
        assert.match(await labels(), /斩获 \d+ 铜钱.*(?:首胜|重玩)奖励.*两银子/);
        await shot(name);
        await tap(360, 984);
        await waitPage('home');
        assert.equal(await page.evaluate(() => !!window.entry().session), false);
        console.log(
            'JYT-04',
            name,
            run.kills,
            'kills, summons',
            run.recruits,
            'silver',
            (await profile()).silver,
        );
        return run;
    };

    console.log('Chrome', page.context().browser().version());
    await boot();
    await resize(320, 568);
    assert.equal((await profile()).silver, 0);
    assert.match(await labels(), /召唤好汉/);
    const first = await play('first', rules.recruitPool);
    const won = await profile();
    assert.equal(won.silver, 100);
    assert.deepEqual(won.quests.muster, { progress: 10, claimed: false });
    await checkSave(won);
    await home(227, 1155);
    await waitPage('quests');
    assert.match(await labels(), /累计召唤好汉 10 \/ 10/);
    await shot('quest');
    await tap(360, 1110);
    await home(496, 1155);
    await waitPage('heroes');
    for (const i of [0, 1]) {
        await tap(360, 867 + 116 * i);
        await tap(360, 975);
        assert.match(await labels(), /永久招募.*确认招募/);
        await tap(485, 745);
        assert.equal((await profile()).silver, 50 - 50 * i);
        assert.match(await labels(), /已拥有.*普通召唤从 1 级开始/);
        await tap(360, 1096);
    }
    assert.doesNotMatch(await labels(), /招募即入召唤池/);
    assert.deepEqual((await profile()).training, training);
    await shot('team');
    await tap(360, 1102);
    await waitPage('home');
    const replay = await play('replay', lineup);
    assert.deepEqual(replay.training, training);
    const saved = await profile();
    assert.equal(saved.silver, 30);
    await checkSave(saved);

    await page.reload();
    await boot();
    await resize(402, 874, true);
    await checkSave(saved);
    assert.deepEqual(await history(), [first, replay]);
    await enter(lineup);
    await tap(196, 1214);
    assert.deepEqual(
        await page.evaluate(() => {
            const b = window.entry().b,
                u = b.slots[b.field],
                h = b.c.heroes[u.kind];
            return [h.heroId, h.trainingLevel, u.level, b.coins];
        }),
        ['shi-jin', 1, 1, 400],
    );
    await shot('restart');
    console.log('JYT-04 reload, both saves, history, empty board, Shi Jin Lv1 at 400 gold OK');
    fs.writeFileSync('logs/summon.json', JSON.stringify({ won, saved, first, replay }, null, 2) + '\n');
};
