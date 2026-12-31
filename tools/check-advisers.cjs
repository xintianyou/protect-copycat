const assert = require('node:assert/strict');
const fs = require('node:fs');
const { campaignPlan, adviserPoint, levelPoint, rules } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

module.exports = async function checkAdvisers(page) {
    const { shot, boot, checkSave, labels, tap, deploy, resize, start, waitPage, history } =
        await previewTouch(page, 'm4-11', true);
    const checks = [];
    const song = rules.adviserPool.indexOf('song-jiang');
    const zhu = rules.adviserPool.indexOf('zhu-wu');
    const state = () =>
        page.evaluate(() => {
            const b = window.entry().b;
            return [b.level.levelId, b.c.advisers[b.adviser].id, b.gate, b.shield, b.mode];
        });
    for (const [name, source, width, height, safe, stage] of [
        ['short', 'legacy', 375, 667, false, 5],
        ['safe', 'fresh', 402, 874, true, 1],
        ['shield', 'fresh', 320, 640, false, 0],
        ['narrow', 'fresh', 320, 640, false, 0],
    ]) {
        const shield = name === 'shield';
        const index = shield ? zhu : song;
        const id = rules.adviserPool[index];
        const seed = shield ? 6 : 7;
        const p = require('../docs/v13/m4-06/' + source + '.json').progress;
        await page.evaluate((value) => {
            localStorage.removeItem('ls.trials.1');
            for (const key of ['ls.progress.5', 'ls.progress.5.backup']) localStorage.setItem(key, value);
        }, JSON.stringify(p));
        await page.reload();
        await boot();
        await checkSave(p);
        await resize(width, height, safe);
        await tap(360, 1082);
        await waitPage('levels');
        const selected = () => page.evaluate(() => [window.entry().stage, window.entry().adviser]);
        assert.deepEqual(await selected(), [5, 0]);
        assert.match(
            await labels(),
            /吴用 击杀铜钱 \+15%\s+公孙胜 全军伤害 \+10%\s+朱武 开局护盾 \+200\s+宋江 全军攻速 \+10%/,
        );
        for (const i of [song, zhu, 1, 0, index, index]) {
            await tap(...adviserPoint(i));
            assert.deepEqual(await selected(), [5, i]);
            assert.equal((await labels()).includes('首领抵门仍会失守'), i === zhu);
            assert.equal((await labels()).includes('全体好汉出手更快'), i === song);
        }
        for (const i of [3, stage]) {
            await tap(...levelPoint(i));
            assert.deepEqual(await selected(), [i, index]);
        }
        await shot(name + '-menu');
        await start(970, seed);
        const ready = [rules.campaign[stage], id, 1000 + p.hall * 50, shield ? 200 : 0, 'ready'];
        assert.deepEqual(await state(), ready);
        assert.match(
            await labels(),
            shield ? /朱武随行.*开局护盾 \+200.*盾 200/ : /宋江随行.*全军攻速 \+10%/,
        );
        await shot(name + '-opening');
        const states = [await state()];
        let attacks;
        if (stage === 0) {
            const plan = campaignPlan(stage);
            for (const id of plan.ids.slice(0, 2)) await deploy(plan, id);
            await page.evaluate(() => {
                const b = window.entry().b,
                    attack = b.onAttack;
                window.cooldowns = {};
                b.onAttack = (slot, target, kind) => {
                    const key =
                        b.c.heroes[kind].heroId +
                        (b.buffs.includes(b.c.buffPool.indexOf('rain')) ? '-rain' : '');
                    window.cooldowns[key] ??= { cd: b.slots[slot].cd, count: 0 };
                    window.cooldowns[key].count++;
                    attack(slot, target, kind);
                };
            });
            await tap(544, 1214);
            const picks = shield ? ['burst', 'wall'] : ['rain', 'burst'];
            for (const buff of picks) {
                await page.waitForFunction(
                    () => window.entry().b.mode === 'choice' || window.entry().b.over,
                    null,
                    { timeout: 90000 },
                );
                assert.equal(
                    await page.evaluate(() => {
                        const b = window.entry().b;
                        return b.c.buffPool[b.options[0]];
                    }),
                    buff,
                );
                if (buff === 'rain') await shot('rain');
                await tap(360, 548);
                states.push(await state());
            }
            assert.deepEqual(states.at(-1), ['liangshan', id, 1050, shield ? 500 : 0, 'break']);
            await shot(shield ? 'wall' : 'stacked');
            await page.waitForFunction(() => window.entry().b.over, null, { timeout: 90000 });
            states.push(await state());
            assert.deepEqual(states.at(-1), ['liangshan', id, 0, shield ? 500 : 0, 'loss']);
            assert.match(await labels(), /首领抵达寨门，守寨失败/);
            attacks = await page.evaluate(() => window.cooldowns);
            const expected = shield
                ? { lin: 1.15, li: 0.55 }
                : { lin: 1.15 / 1.1, li: 0.5, 'lin-rain': 0.92, 'li-rain': 0.5 };
            for (const [key, cd] of Object.entries(expected))
                assert.ok(Math.abs(attacks[key].cd - cd) < 1e-9);
            await shot(name + '-boss');
            await start(819, seed);
            states.push(await state());
            assert.deepEqual(states.at(-1), ready);
            await shot(name + '-retry');
            const [loss] = await history();
            assert.deepEqual([loss.retryReason, loss.kills, loss.adviserId], ['首领到门', 80, id]);
            assert.deepEqual(loss.buffIds, picks);
        }
        await tap(643, 35);
        assert.match(await labels(), shield ? /朱武  ·  开局护盾 \+200/ : /宋江  ·  全军攻速 \+10%/);
        if (safe) await shot('safe-details');
        await tap(360, 865);
        await waitPage('home');
        await checkSave(p);
        const trials = await history();
        assert.equal(trials.length, stage === 0 ? 2 : 1);
        assert.equal(trials.at(-1).result, 'abandon');
        assert.ok(trials.every((t) => t.adviserId === id && t.levelId === rules.campaign[stage]));
        checks.push({ name, source, width, height, safe, silver: p.silver, states, attacks, trials });
        console.log('M4-11', name, 'passed', p.silver);
    }
    fs.writeFileSync(
        'logs/m4-11-touch.json',
        JSON.stringify({ browser: page.context().browser().version(), checks }, null, 2) + '\n',
    );
};
