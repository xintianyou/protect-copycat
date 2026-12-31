const assert = require('node:assert/strict');
const { rules, campaignPlan, levelPoint, adviserPoint } = require('../tests/fixtures.cjs');

module.exports = async function (page) {
    const {
        boot,
        resize,
        shot,
        waitPage,
        tap,
        labels,
        profile,
        checkSave,
        start,
        deploy,
        history,
        screen,
        drag,
    } = await require('./preview-touch.cjs')(page, 'formation', true);
    const key = 'ls.progress.5';
    const both = ['lu', 'shi-jin', 'qin-ming', 'hua', 'li'];
    const enter = async () => {
        await tap(545, 184);
        await waitPage('formation');
    };
    const team = async (stage, pool, ranks) => {
        const actual = await page.evaluate(() => {
            const b = window.entry().b;
            return [b.stage, b.c.recruitPool, b.c.heroes.map((h) => h.trainingLevel), b.adviser];
        });
        assert.deepEqual(actual, [stage, pool, ranks, 1]);
        console.log('JYT-03 stage, lineup, ranks, adviser', JSON.stringify(actual));
    };
    const deployFive = async (plan, pool, bonds) => {
        for (const id of plan.ids.slice(0, 5)) await deploy(plan, id);
        const field = await page.evaluate(() => {
            const b = window.entry().b;
            return [
                b.slots
                    .slice(0, b.field)
                    .filter(Boolean)
                    .map((u) => b.c.heroes[u.kind].heroId)
                    .sort(),
                b.c.bonds.filter((v) => b.hasBond(v.id)).map((v) => v.id),
            ];
        });
        assert.deepEqual(field, [[...pool].sort(), bonds]);
        console.log('JYT-03 deployed, active bonds', JSON.stringify(field));
    };
    console.log('Chrome', page.context().browser().version());
    for (const [w, h] of [
        [320, 568],
        [402, 874],
    ]) {
        let shift;
        const reloadHome = async () => {
            // Trigger a resize after injecting the simulated WeChat safe area, even on repeated reloads.
            if (w === 402) await page.setViewportSize({ width: 390, height: 844 });
            await page.reload();
            await boot();
            await resize(w, h, w === 402);
            shift = await page.evaluate(() => window.entry().homeShift);
            assert.equal(shift < 0, w === 402);
        };
        const reloadFormation = async () => {
            await reloadHome();
            await tap(496, 1155 + shift);
            await waitPage('heroes');
            await enter();
        };
        const levels = async () => {
            await tap(360, 1018 + shift);
            await waitPage('levels');
            assert.doesNotMatch(await labels(), /招募阵容|出战阵容/);
        };
        const chooseAdviser = async () => {
            await tap(494, 739);
            assert.equal(await page.evaluate(() => window.entry().page), 'levels');
            await tap(...adviserPoint(1));
            assert.match(await labels(), /随行军师 · 公孙胜.*上山布阵/);
        };

        // A first-time player can reach the first wave without opening the hall.
        await page.evaluate(() => localStorage.clear());
        await reloadHome();
        assert.equal((await profile()).cleared, 0);
        await levels();
        assert.match(await labels(), /随行军师 · 吴用/);
        await shot(w + '-levels');
        await tap(...levelPoint(0));
        await chooseAdviser();
        await shot(w + '-adviser');
        await start(970, 50);
        await team(0, rules.recruitPool, [0, 0, 0, 0, 0]);
        await deployFive(campaignPlan(0), rules.recruitPool, ['lu-wu', 'lin-hua', 'li-lu', 'wu-hua']);
        await tap(544, 1214);
        // A defender at the entrance can kill an enemy in the same frame it appears.
        await page.waitForFunction(() => window.entry().b.kills > 0);
        assert.equal(await page.evaluate(() => window.entry().b.mode), 'fight');
        await shot(w + '-fresh-fight');
        await tap(643, 37);
        assert.equal((await labels()).match(/已生效/g)?.length, 4);
        await shot(w + '-fresh-bonds');
        console.log('JYT-03', w, h, 'fresh home to first wave, four bonds OK');

        await page.evaluate(() => localStorage.clear());
        await reloadFormation();
        assert.match(await labels(), /史进 去招募.*秦明 去招募.*招募候补后可换人/);
        await shot(w + '-locked');
        const fresh = await profile();
        await tap(218, 259);
        assert.match(await labels(), /未招募.*还差 50 两/);
        await tap(360, 1096);
        assert.deepEqual(await profile(), fresh);
        const save = structuredClone(require('../docs/v13/m4-11/lineup-fresh.json').selected);
        save.training['qin-ming'] = 1;
        save.silver -= 50;
        await page.evaluate(
            ({ key, p }) => {
                for (const suffix of ['', '.backup']) localStorage.setItem(key + suffix, JSON.stringify(p));
            },
            { key, p: save },
        );
        save.unlocked = rules.campaign.slice(0, 7);
        await reloadFormation();
        await checkSave(save);
        assert.match(await labels(), /鲁智深 培养 2 级 震击减速 史进 培养 3 级 快棍连击 武松/);
        await shot(w + '-legacy');
        await tap(502, 259);
        assert.match(await labels(), /选中秦明.*换下/);
        await shot(w + '-pick');
        await tap(502, 259);
        await checkSave(save);
        await tap(502, 259);
        await tap(360, 615);
        delete save.swap;
        save.lineup = both;
        await checkSave(save);
        await tap(218, 259);
        await tap(360, 526);
        save.lineup = ['lu', 'lin', 'qin-ming', 'hua', 'li'];
        await checkSave(save);
        await tap(502, 259);
        await tap(360, 526);
        save.lineup = both;
        await checkSave(save);
        // Enter stage 1 immediately after editing. Reload the saved party before switching chapters.
        for (const stage of [0, 6]) {
            await tap(502, 1100);
            await tap(360, 1102);
            await waitPage('home');
            await levels();
            await tap(172, 157);
            await tap(...levelPoint(2));
            if (stage === 6) await tap(548, 157);
            await tap(...levelPoint(stage));
            await chooseAdviser();
            await shot(w + '-selected-' + (stage + 1));
            await start(970, 50);
            await team(stage, both, [2, 3, 1, 0, 0]);
            const plan = campaignPlan(stage);
            if (stage === 0) {
                // Withdraw the only defender to reach a real defeat and retry.
                await deploy(plan, plan.ids[0]);
                const slot = await page.evaluate(() => {
                    const a = window.entry();
                    return a.slot(a.b.slots.findIndex(Boolean));
                });
                await tap(544, 1214);
                await drag(screen(slot.x, slot.y), screen(92, 1033));
                await page.waitForFunction(() => window.entry().b.mode === 'loss', null, { timeout: 60000 });
                await start(819, 50);
                await team(stage, both, [2, 3, 1, 0, 0]);
                const trial = (await history()).at(-1);
                assert.equal(trial.result, 'loss');
                assert.deepEqual(trial.recruitPool, both);
                await shot(w + '-retry');
            }
            await deployFive(plan, both, ['li-lu']);
            await tap(643, 37);
            const status = await labels();
            assert.match(status, /李逵与鲁智深 范围伤害 \+5% 已生效/);
            assert.equal(status.match(/缺成员/g)?.length, 3);
            await shot(w + '-stage-' + (stage + 1));
            await tap(360, 865);
            await waitPage('home');
            await checkSave(save);
            await reloadFormation();
            await checkSave(save);
            if (stage === 0) {
                assert.match(await labels(), /史进 培养 3 级 快棍连击 秦明 培养 1 级 狼牙重击/);
                assert.deepEqual((await labels()).match(/缺成员|可激活/g), [
                    '缺成员',
                    '缺成员',
                    '可激活',
                    '缺成员',
                ]);
                await shot(w + '-saved');
            }
        }
        await tap(218, 1100);
        save.lineup = rules.recruitPool;
        await checkSave(save);
        await reloadFormation();
        await checkSave(save);
        assert.equal((await labels()).match(/可激活/g).length, 4);
        await shot(w + '-reset');
        console.log(
            'JYT-02',
            w,
            h,
            'safe',
            w === 402,
            'locked, legacy, cancel, both, reselect, reload, loss retry, stages 1 and 7: only li-lu active, restore defaults OK',
        );
    }
};
