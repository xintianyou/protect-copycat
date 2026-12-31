const assert = require('node:assert/strict');
const fs = require('node:fs');
const { campaignPlan, rules } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const fast = process.env.FLOW_BASELINE === '1';
    const {
        boot,
        resize,
        tap,
        shot,
        waitPage,
        start,
        labels,
        deploy,
        drag,
        screen,
        profile,
        history,
        checkSave,
    } = await require('./preview-touch.cjs')(page, fast ? 'flow-old' : 'flow-new', fast);
    const plan = campaignPlan(0),
        states = [],
        begin = performance.now();
    async function record(name) {
        const state = await page.evaluate(() => {
            const a = window.entry(),
                b = a.b;
            return {
                mode: b.mode,
                paused: b.paused,
                speed: a.flow.speed,
                elapsed: b.elapsed,
                seed: a.trial.seed,
                wave: b.wave,
                gate: b.gate,
                kills: b.kills,
                slots: b.slots.map((u) => u && [u.kind, u.level]),
                buffs: b.buffs,
                options: b.options,
            };
        });
        assert.equal(state.speed, 1);
        states.push({ name, ...state, seconds: +((performance.now() - begin) / 1000).toFixed(2) });
        await shot(name);
        console.log(name, state.mode, state.elapsed, state.kills);
        return state;
    }
    await boot();
    await resize(320, 568);
    await shot('home');
    await tap(360, 1082);
    await waitPage('levels');
    await start(970);
    await record('guide');
    await tap(196, 1214);
    await record('card');
    const post = await page.evaluate(() => window.entry().slot(3));
    const front = screen(post.x, post.y),
        reserve = screen(92, 1033);
    await drag(reserve, front);
    await tap(544, 1214);
    await drag(front, reserve);
    const finish = () => page.waitForFunction(() => window.entry().b.over, null, { timeout: 180000 });
    await finish();
    assert.equal((await record('loss')).mode, 'loss');
    assert.equal((await profile()).cleared, 0);
    await start(819);
    assert.equal((await history())[0].retryReason, '寨门耐久耗尽');
    await record('retry');
    for (const id of plan.opening) await deploy(plan, id);
    await tap(643, 32);
    const pause = await record('pause');
    assert.ok(pause.paused);
    await tap(196, 1214);
    assert.equal(await page.evaluate(() => window.entry().b.recruits), 5);
    await tap(360, 742);
    await tap(544, 1214);
    for (const [i, posts] of plan.reinforcements.entries()) {
        await page.waitForFunction(() => ['choice', 'loss'].includes(window.entry().b.mode), null, {
            timeout: 120000,
        });
        const choice = await record('choice' + i);
        assert.equal(choice.mode, 'choice');
        assert.equal(choice.options.length, 3);
        await tap(196, 1214);
        assert.equal(await page.evaluate(() => window.entry().b.elapsed), choice.elapsed);
        await tap(360, 548);
        assert.deepEqual(await page.evaluate(() => window.entry().b.buffs), [
            ...choice.buffs,
            choice.options[0],
        ]);
        for (const id of posts) await deploy(plan, id);
    }
    await finish();
    const win = await record('win');
    assert.equal(win.mode, 'win');
    assert.equal(
        win.kills,
        rules.stages[0].waves.flat().reduce((a, b) => a + b),
    );
    const saved = await profile();
    assert.equal(saved.cleared, 1);
    assert.equal(saved.silver, 100);
    assert.deepEqual(saved.unlocked, rules.campaign.slice(0, 2));
    assert.match(await labels(), /首胜奖励.*解锁/);
    await checkSave(saved);
    await resize(390, 844);
    await shot('win-tall');
    await tap(360, 780);
    await waitPage('levels');
    assert.equal(await page.evaluate(() => window.entry().stage), 1);
    await shot('unlock');
    await start(970);
    await tap(643, 32);
    await tap(360, 865);
    await waitPage('home');
    assert.equal((await history()).at(-1).result, 'abandon');
    await page.reload();
    await boot();
    await checkSave(saved);
    await tap(360, 1082);
    await waitPage('levels');
    assert.equal(await page.evaluate(() => window.entry().stage), 1);
    await shot('reload');
    fs.writeFileSync(
        'logs/' + (fast ? 'flow-old' : 'flow-new') + '.json',
        JSON.stringify({ fast, states, saved, runs: await history() }, null, 2),
    );
    console.log('unlock, exit, reload OK');
};
