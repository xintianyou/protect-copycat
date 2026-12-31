const assert = require('node:assert/strict');
const fs = require('node:fs');
const { campaignPlan, adviserPoint, levelPoint, rules } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

module.exports = async function checkHaste(page) {
    const { shot, boot, checkSave, labels, tap, deploy, resize, start, waitPage, history } =
        await previewTouch(page, 'm4-07', true);
    const checks = [];
    for (const [source, seed, width, height, safe, wave, card] of [
        ['fresh', 16, 320, 640, false, 2, 0],
        ['legacy', 26, 375, 667, false, 2, 1],
        ['fresh', 92, 402, 874, true, 4, 2],
    ]) {
        const p = require('../docs/v13/m4-06/' + source + '.json').progress;
        await page.evaluate((value) => {
            localStorage.removeItem('ls.trials.1');
            localStorage.setItem('ls.progress.5', value);
            localStorage.setItem('ls.progress.5.backup', value);
        }, JSON.stringify(p));
        await page.reload();
        await boot();
        await checkSave(p);
        await resize(width, height, safe);
        await tap(360, 1082);
        await waitPage('levels');
        await tap(...levelPoint(0));
        await tap(...adviserPoint(source === 'fresh' ? 0 : 1));
        await start(970, seed);
        const plan = campaignPlan(0);
        for (const id of plan.ids.slice(0, 5)) await deploy(plan, id);
        await page.evaluate(() => {
            const b = window.entry().b,
                attack = b.onAttack;
            window.shots = [];
            b.onAttack = (slot, target, kind) => {
                const h = b.c.heroes[kind];
                if (!h.melee && b.buffs.some((i) => b.c.buffs[i].id === 'rain')) {
                    window.shots.push({
                        slot,
                        hero: h.heroId,
                        cd: b.slots[slot].cd,
                        step: Math.round(b.elapsed * 30),
                    });
                }
                attack(slot, target, kind);
            };
        });
        await tap(544, 1214);
        const extra = await page.evaluate(
            (id) => window.entry().b.fieldMap.slots.findIndex((p) => p.slotId === id),
            plan.ids[6],
        );
        const picks = [],
            offers = [];
        for (const n of rules.choiceAfter) {
            await page.waitForFunction(
                () => window.entry().b.mode === 'choice' || window.entry().b.over,
                null,
                { timeout: 90000 },
            );
            const snapshot = () =>
                page.evaluate(() => {
                    const b = window.entry().b;
                    return {
                        wave: b.wave + 1,
                        elapsed: b.elapsed,
                        offers: b.options.map((i) => b.c.buffs[i].id),
                        picks: b.buffs.map((i) => b.c.buffs[i].id),
                        bond: b.hasBond('lin-hua'),
                    };
                });
            const state = await snapshot();
            assert.equal(state.wave, n);
            assert.ok(state.bond);
            assert.equal(new Set(state.offers).size, 3);
            assert.ok(state.offers.every((id) => !picks.includes(id)));
            offers.push(state.offers);
            if (n === wave) {
                assert.equal(state.offers[card], 'rain');
                assert.match(await labels(), /枪林如雨 全体远程好汉攻速 \+15%/);
            }
            await tap(196, 1214);
            assert.deepEqual(await snapshot(), state);
            await shot(seed + '-wave' + n);
            const index = n === wave ? card : 0;
            picks.push(state.offers[index]);
            for (let repeat = 0; repeat < 2; repeat++) await tap(360, 548 + 173 * index);
            assert.deepEqual((await snapshot()).picks, picks);
            if (n === 2) await deploy(plan, plan.ids[6]);
        }
        await page.waitForFunction(
            (slot) =>
                window.shots.some((s) => s.hero === 'lin') &&
                window.shots.some((s) => s.hero === 'hua') &&
                window.shots.some((s) => s.slot === slot),
            extra,
            { timeout: 30000 },
        );
        await shot(seed + '-active');
        await tap(643, 37);
        const shots = await page.evaluate(() => window.shots);
        for (const s of shots) assert.ok(Math.abs(s.cd - (s.hero === 'lin' ? 1 : 0.8)) < 1e-9);
        assert.ok(shots.some((s) => s.slot === extra));
        await tap(360, 865);
        await waitPage('home');
        await checkSave(p);
        const [trial] = await history();
        assert.equal(trial.result, 'abandon');
        assert.deepEqual(trial.buffIds, picks);
        assert.equal(trial.recruits, 6);
        checks.push({ source, seed, width, height, safe, offers, picks, extra, shots, trial });
        console.log('M4-07', seed, 'passed', width, height, picks);
    }
    fs.writeFileSync(
        'logs/m4-07-touch.json',
        JSON.stringify({ browser: page.context().browser().version(), checks }, null, 2) + '\n',
    );
};
