const assert = require('node:assert/strict');
const fs = require('node:fs');
const { campaignPlan, rules, adviserPoint, levelPoint } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

module.exports = async function checkExpansion(page) {
    const cases = {
        '--fourth': [3, 'm3-04', 'm4-01', 'chained-cavalry', 250, 75, 60, 220, 12],
        '--fifth': [4, 'm4-01', 'm4-02', 'heroes-assembly', 300, 90, 75, 274, 14],
        '--sixth': [5, 'm4-02', 'm4-03', 'tong-guan', 350, 105, 90, 336, 16],
    };
    const [stage, source, output, levelId, firstPay, repeatPay, previousPay, kills, waves] =
        cases[process.argv[2]];
    const plan = campaignPlan(stage);
    const more = stage + 1 < rules.campaign.length;
    for (const name of ['fresh', 'legacy']) {
        const prefix = output + '-' + name;
        const { shot, boot, profile, history, checkSave, labels, tap, deploy, resize, start } =
            await previewTouch(page, prefix, true);
        const original = require('../docs/v13/' + source + '/' + name + '.json').progress;
        // Only this disposable preview origin is seeded. Exercise backup recovery on the second copy.
        await page.evaluate(
            ({ data, backupOnly }) => {
                localStorage.removeItem('ls.trials.1');
                localStorage.setItem('ls.progress.5', backupOnly ? '{' : data);
                localStorage.setItem('ls.progress.5.backup', data);
            },
            { data: JSON.stringify(original), backupOnly: name === 'legacy' },
        );
        await page.reload();
        await boot();
        const expected = { ...original, unlocked: rules.campaign.slice(0, stage + 1) };
        assert.deepEqual(await profile(), expected);
        assert.deepEqual(await history(), []);
        await tap(360, 1082);
        assert.equal(await page.evaluate(() => window.entry().stage), stage);
        const repeatBonus = 10 * original.treasury;
        await resize(375, 667);
        await tap(...levelPoint(stage - 1));
        assert.ok((await labels()).includes('重玩获胜可得 ' + (previousPay + repeatBonus) + ' 两'));
        await tap(...levelPoint(stage));
        assert.ok((await labels()).includes('首胜可得 ' + firstPay + ' 两'));
        await shot('levels');
        if (stage >= 4) {
            await resize(402, 874, true);
            await tap(...adviserPoint(1));
            await tap(...levelPoint(stage - 1));
            await tap(...levelPoint(stage));
            assert.deepEqual(await page.evaluate(() => [window.entry().stage, window.entry().adviser]), [
                stage,
                1,
            ]);
            await shot('safe');
            await tap(...adviserPoint(0));
        } else {
            await tap(...levelPoint(stage + 1));
            assert.match(await labels(), /未解锁 梁山聚义/);
            assert.equal(await page.evaluate(() => window.entry().stage), 3);
            await shot('fifth-locked');
        }
        await resize(390, 844);
        const openings = [];
        for (const first of [true, false]) {
            await start(first ? 970 : more ? 887 : 819);
            const opening = await page.evaluate(() => {
                const b = window.entry().b;
                return [
                    b.level.levelId,
                    b.field,
                    b.slots.length,
                    b.gate,
                    b.coins,
                    ...b.c.heroes.map((h) => h.damage),
                ];
            });
            assert.deepEqual(opening, [
                levelId,
                12,
                17,
                1000 + 50 * original.hall,
                500,
                52,
                66 + 3 * original.training.lin,
                98,
                37,
                25,
            ]);
            openings.push(opening);
            for (const id of plan.opening) await deploy(plan, id);
            await tap(544, 1214);
            for (const posts of plan.reinforcements) {
                await page.waitForFunction(() => window.entry().b.mode === 'choice', null, {
                    timeout: 90000,
                });
                await tap(360, 548);
                for (const id of posts) await deploy(plan, id);
            }
            await page.waitForFunction(() => window.entry().b.over, null, { timeout: 180000 });
            const runs = await history();
            assert.equal(runs.length, first ? 1 : 2);
            if (!first) assert.equal(runs[0].retryReason, '通关重玩');
            const run = runs.at(-1);
            const base = first ? firstPay : repeatPay,
                bonus = first ? 0 : 10 * original.treasury;
            assert.deepEqual(run.reward, { first, base, bonus, amount: base + bonus });
            assert.deepEqual(run.training, original.training);
            assert.deepEqual(run.questGains, {});
            assert.equal(run.kills, kills);
            assert.deepEqual(run.leaks, Array(waves).fill(0));
            expected.cleared = stage + 1;
            expected.unlocked = rules.campaign.slice(0, expected.cleared + 1);
            expected.silver += base + bonus;
            await checkSave(expected);
            await shot(first ? 'win' : 'replay');
        }
        const trials = await history();
        await page.reload();
        await boot();
        await checkSave(expected);
        await tap(227, 1155);
        for (const x of [217, 503]) {
            await tap(x, 279);
            for (let i = 0; i < 4; i++) await tap(547, 408 + i * 162);
        }
        await checkSave(expected);
        await shot('claimed');
        assert.deepEqual(await history(), trials);
        await tap(360, 1110);
        await tap(360, 1082);
        assert.equal(await page.evaluate(() => window.entry().stage), more ? stage + 1 : stage);
        if (more) await tap(...levelPoint(stage));
        assert.ok((await labels()).includes('重玩获胜可得 ' + (repeatPay + repeatBonus) + ' 两'));
        await shot('reload');
        const result = {
            browser: page.context().browser().version(),
            initial: original,
            openings,
            trials,
            progress: expected,
        };
        fs.writeFileSync('logs/' + prefix + '.json', JSON.stringify(result, null, 2) + '\n');
        console.log(prefix, 'passed', expected.silver);
    }
};
