const assert = require('node:assert/strict');
const fs = require('node:fs');
const { campaignPlan, adviserPoint, levelPoint, rules } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

module.exports = async function checkBonds(page) {
    const { shot, boot, checkSave, labels, tap, screen, drag, deploy, resize, start, waitPage, history } =
        await previewTouch(page, 'm4-17', true);
    const checks = [];
    for (const [source, save, width, height, safe] of [
        ['fresh', 'selected', 320, 640, false],
        ['legacy', 'selected', 375, 667, false],
        ['fresh', 'progress', 402, 874, true],
        ['legacy', 'progress', 320, 640, false],
    ]) {
        const p = require('../docs/v13/m4-04/' + source + '.json')[save];
        const name = source + '-' + save;
        await page.evaluate((value) => {
            localStorage.removeItem('ls.trials.1');
            localStorage.setItem('ls.progress.5', value);
            localStorage.setItem('ls.progress.5.backup', value);
        }, JSON.stringify(p));
        await page.reload();
        await boot();
        const expected = { ...p, unlocked: rules.campaign.slice(0, p.cleared + 1) };
        await checkSave(expected);
        await resize(width, height, safe);
        const shift = await page.evaluate(() => window.entry().homeShift);
        await tap(496, 1155 + shift);
        await tap(545, 184);
        await waitPage('formation');
        const lu = p.swap?.outgoing !== 'wu-song',
            lin = p.swap?.outgoing !== 'lin';
        const formation = await labels();
        const state = (ready) => (ready ? '可激活' : '缺成员');
        assert.ok(formation.includes('两人同时上阵激活羁绊'));
        for (const [pair, available] of [
            ['鲁智深与武松 近战伤害 +15%', lu],
            ['林冲与花荣 远程伤害 +3%', lin],
            ['李逵与鲁智深 范围伤害 +5%', true],
            ['武松与花荣 单体伤害 +3%', lu],
        ])
            assert.ok(formation.includes(pair + ' ' + state(available)), formation);
        await shot(name + '-team');
        if (!p.swap) {
            await tap(218, 259);
            await tap(360, 437);
            assert.match(
                await labels(),
                /鲁智深与武松 近战伤害 .*?缺成员.*林冲与花荣 远程伤害 .*?可激活.*李逵与鲁智深 范围伤害 .*?缺成员/,
            );
            await shot(name + '-missing');
            await tap(218, 1100);
            await tap(218, 259);
            await tap(360, 793);
            assert.match(await labels(), /鲁智深与武松 近战伤害 .*可激活.*李逵与鲁智深 范围伤害 .*缺成员/);
            await tap(218, 1100);
            expected.lineup = rules.recruitPool;
            assert.ok((await labels()).includes('李逵与鲁智深 范围伤害 +5% 可激活'));
        }
        await tap(497, 1100);
        await tap(360, 1102);
        await tap(360, 1018 + shift);
        await waitPage('levels');
        const stage = save === 'selected' ? 5 : 0;
        const adviser = source === 'fresh' ? 0 : 1;
        await tap(172, 157);
        await tap(...levelPoint(stage));
        await tap(...adviserPoint(adviser));
        await start(970, 50);
        const plan = campaignPlan(stage),
            { ids, map } = plan;
        const point = (id) => {
            const pos = plan.post(id);
            const k = Math.min(720 / map.size.width, 704 / map.size.height);
            return screen(360 + (pos.x - map.size.width / 2) * k, 536 + (pos.y - map.size.height / 2) * k);
        };
        const reserve = screen(92, 1033);
        const states = [];
        async function check(melee, ranged, area, single = lu) {
            const row = await page.evaluate(() => {
                const b = window.entry().b;
                return {
                    melee: b.hasBond('lu-wu'),
                    ranged: b.hasBond('lin-hua'),
                    area: b.hasBond('li-lu'),
                    single: b.hasBond('wu-hua'),
                    adviser: b.adviser,
                    highest: b.highest,
                    paused: b.paused,
                    pool: b.c.recruitPool,
                };
            });
            assert.deepEqual(
                [row.melee, row.ranged, row.area, row.single, row.adviser],
                [melee, ranged, area, single, adviser],
            );
            assert.deepEqual(
                row.pool,
                rules.recruitPool.map((id) => (id === p.swap?.outgoing ? 'shi-jin' : id)),
            );
            states.push(row);
        }
        async function pause(melee, ranged, area, suffix, single = lu) {
            await tap(643, 37);
            await check(melee, ranged, area, single);
            assert.ok(states.at(-1).paused);
            const text = await labels();
            const status = (on, possible) => (on ? '已生效' : possible ? '未同阵' : '缺成员');
            assert.ok(text.includes('鲁智深与武松 近战伤害 +15% ' + status(melee, lu)), text);
            assert.ok(text.includes('林冲与花荣 远程伤害 +3% ' + status(ranged, lin)), text);
            assert.ok(text.includes('李逵与鲁智深 范围伤害 +5% ' + status(area, true)), text);
            assert.ok(text.includes('武松与花荣 单体伤害 +3% ' + status(single, lu)), text);
            states.at(-1).panel = suffix;
            await shot(name + '-' + suffix);
        }
        await check(false, false, false, false);
        // Seed 50 draws Lin, Li, Lu, Wu, Hua, then another Lu before the first choice.
        for (const id of ids.slice(0, 5)) await deploy(plan, id);
        await check(lu, lin, true);
        await drag(point(ids[0]), point(ids[2]));
        await check(lu, lin, true);
        await shot(name + '-opening');
        await tap(544, 1214);
        await page.waitForFunction(() => window.entry().b.mode === 'fight' && !window.entry().b.blocked);
        await deploy(plan, ids[5]);
        await check(lu, lin, true);
        await drag(point(ids[5]), point(ids[0]));
        await check(lu, lin, true);
        assert.equal(states.at(-1).highest, 2);
        await pause(lu, lin, true, 'active');
        if (!p.swap) {
            await tap(360, 742);
            await drag(point(ids[0]), reserve);
            await pause(false, true, false, 'withdraw');
            await tap(360, 742);
            await drag(reserve, point(ids[1]));
            await pause(true, true, false, 'swap');
            await tap(360, 742);
            await drag(reserve, point(ids[0]));
            await pause(true, true, true, 'restored');
            await tap(360, 742);
            await drag(point(ids[4]), reserve);
            await pause(true, false, true, 'without-hua', false);
            await tap(360, 742);
            await drag(reserve, point(ids[4]));
            await pause(true, true, true, 'four');
        }
        await tap(360, 865);
        await waitPage('home');
        await checkSave(expected);
        const [trial] = await history();
        assert.equal(trial.result, 'abandon');
        assert.equal(trial.levelId, rules.campaign[stage]);
        checks.push({ name, width, height, safe, silver: p.silver, states, trial });
        console.log('M4-17', name, 'passed', width, height, p.silver);
    }
    fs.writeFileSync(
        'logs/m4-17-bonds.json',
        JSON.stringify({ browser: page.context().browser().version(), checks }, null, 2) + '\n',
    );
};
