const assert = require('node:assert/strict');
const fs = require('node:fs');
const { campaignPlan, adviserPoint, levelPoint, rules } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

module.exports = async function checkRally(page) {
    const { shot, boot, checkSave, labels, tap, deploy, resize, start, waitPage, history } =
        await previewTouch(page, 'm4-08', true);
    const checks = [];
    const plan = campaignPlan(0);
    const recruit = () => tap(196, 1214);
    const snapshot = () =>
        page.evaluate(() => {
            const b = window.entry().b;
            return {
                wave: b.wave + 1,
                offers: b.options.map((i) => b.c.buffs[i].id),
                picks: b.buffs.map((i) => b.c.buffs[i].id),
                price: b.recruitPrice,
                earned: b.earned,
                coins: b.coins,
                recruits: b.recruits,
                free: b.freeRecruits,
                reserve: b.slots.slice(b.field).map((u) => u && b.c.heroes[u.kind].heroId),
            };
        });
    for (const [source, seed, width, height, safe, wave, card, extra] of [
        ['fresh', 2, 320, 640, false, 2, 0, 5],
        ['legacy', 1, 375, 667, false, 2, 1, 6],
        ['fresh', 4, 402, 874, true, 4, 2, 0],
    ]) {
        const legacy = require('../docs/v13/m4-06/' + source + '.json').progress;
        const p = { ...legacy, unlocked: rules.campaign.slice(0, legacy.cleared + 1) };
        await page.evaluate((value) => {
            localStorage.removeItem('ls.trials.1');
            localStorage.setItem('ls.progress.5', value);
            localStorage.setItem('ls.progress.5.backup', value);
        }, JSON.stringify(legacy));
        await page.reload();
        await boot();
        await checkSave(p);
        await resize(width, height, safe);
        const shift = await page.evaluate(() => window.entry().homeShift);
        await tap(360, 1018 + shift);
        await waitPage('levels');
        await tap(172, 157);
        await tap(...levelPoint(0));
        await tap(...adviserPoint(source === 'fresh' ? 0 : 1));
        await start(970, seed);
        for (const id of plan.ids.slice(0, 5)) await deploy(plan, id);
        // Hold the preview clock between touches to isolate each transaction from new kill income.
        await page.evaluate(async () => {
            const { game, Game } = await System.import('cc');
            const dt = game._calculateDT.bind(game);
            window.untilGold = Infinity;
            game._calculateDT = (fixed) => {
                const real = dt(fixed);
                const b = window.entry()?.session?.battle;
                return b?.active && b.mode !== 'ready' && b.coins >= window.untilGold ? 0 : real;
            };
            window.background = () => {
                game.emit(Game.EVENT_HIDE);
                game.emit(Game.EVENT_SHOW);
            };
        });
        await tap(544, 1214);
        if (extra) {
            await page.evaluate((n) => (window.untilGold = n), extra * rules.price);
            await page.waitForFunction(() => window.entry().b.coins >= window.untilGold, null, {
                timeout: 90000,
            });
            await page.evaluate(() => (window.untilGold = 0));
            if (extra === 6) await deploy(plan, plan.ids[5]);
            for (let i = 0; i < 5; i++) await recruit();
            await page.evaluate(() => (window.untilGold = Infinity));
        }
        const steps = {};
        for (const n of rules.choiceAfter) {
            await page.waitForFunction(
                () => window.entry().b.mode === 'choice' || window.entry().b.over,
                null,
                { timeout: 90000 },
            );
            const before = (steps['wave' + n] = await snapshot());
            assert.equal(before.wave, n);
            if (n < wave) {
                await tap(360, 548);
                continue;
            }
            assert.equal(before.offers[card], 'rally');
            assert.match(await labels(), /英雄集结 下一次召唤免费/);
            await recruit();
            assert.deepEqual(await snapshot(), before);
            await shot(seed + '-choice');
            await page.evaluate(() => (window.untilGold = 0));
            for (let i = 0; i < 2; i++) await tap(360, 548 + card * 173);
            assert.deepEqual((await snapshot()).picks, [...before.picks, 'rally']);
            break;
        }
        let refunds = 0;
        if (extra) {
            const full = (steps.full = await snapshot());
            assert.equal(full.price, 0);
            assert.ok(full.reserve.every(Boolean));
            assert.match(await labels(), /储备满 · 免费保留/);
            await recruit();
            await recruit();
            assert.deepEqual(await snapshot(), full);
            await shot(seed + '-full');
            if (extra === 5) {
                for (const x of [235, 485]) {
                    await tap(92, 1033);
                    await tap(544, 1214);
                    assert.match(await labels(), /确认遣返/);
                    await tap(x, 715);
                    if (x === 235) assert.deepEqual(await snapshot(), full);
                }
                refunds = rules.refund;
            } else {
                // Deploy from reserve without gaining the 50-coin dismissal refund.
                const pos = plan.post(plan.ids[6]),
                    { size } = plan.map;
                const k = Math.min(720 / size.width, 704 / size.height);
                await tap(92, 1033);
                await tap(360 + (pos.x - size.width / 2) * k, 536 + (pos.y - size.height / 2) * k);
            }
            assert.equal((await snapshot()).coins, full.coins + refunds);
        }
        const ready = (steps.ready = await snapshot());
        if (extra === 6) assert.equal(ready.coins, 50);
        assert.equal(ready.price, 0);
        assert.match(await labels(), /免费召唤/);
        await page.evaluate(() => window.background());
        await page.waitForFunction(() => window.entry().b.paused);
        await recruit();
        await tap(360, 742);
        assert.deepEqual(await snapshot(), ready);
        await shot(seed + '-ready');
        await recruit();
        const used = (steps.used = await snapshot());
        assert.equal(used.price, rules.price);
        if (!extra) assert.match(await labels(), /召唤  ·  100 铜钱/);
        assert.equal(used.recruits, ready.recruits + 1);
        assert.equal(used.free, 1);
        assert.equal(used.coins, ready.coins);
        assert.doesNotMatch(await labels(), /免费/);
        await shot(seed + '-used');
        if (extra) {
            await tap(92, 1033);
            await tap(544, 1214);
            await tap(485, 715);
            refunds += rules.refund;
            assert.equal((await snapshot()).coins, used.coins + rules.refund);
        }
        await recruit();
        const paid = (steps.paid = await snapshot());
        assert.equal(paid.free, 1);
        assert.equal(paid.recruits, used.recruits + 1);
        assert.equal(paid.coins, rules.initial + paid.earned + refunds - (paid.recruits - 1) * rules.price);
        await tap(643, 37);
        await tap(360, 865);
        await waitPage('home');
        await checkSave(p);
        const [trial] = await history();
        assert.equal(trial.result, 'abandon');
        assert.deepEqual(trial.buffIds, paid.picks);
        assert.deepEqual([trial.coins, trial.recruits, trial.freeRecruits], [paid.coins, paid.recruits, 1]);
        checks.push({ source, seed, width, height, safe, steps, refunds, trial });
        console.log('M4-08', seed, 'passed', width, height, paid.picks, paid.coins);
    }
    fs.writeFileSync(
        'logs/m4-08-touch.json',
        JSON.stringify({ browser: page.context().browser().version(), checks }, null, 2) + '\n',
    );
};
