const assert = require('node:assert/strict');
const fs = require('node:fs');
const { campaignPlan, adviserPoint, levelPoint, rules } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

module.exports = async function checkBurst(page) {
    const { shot, boot, checkSave, labels, tap, deploy, resize, start, waitPage, history, drag, screen } =
        await previewTouch(page, 'm4-09', true);
    const checks = [];
    const plan = campaignPlan(0);
    const snapshot = () =>
        page.evaluate(() => {
            const b = window.entry().b;
            return {
                mode: b.mode,
                wave: b.wave + 1,
                offers: b.options.map((i) => b.c.buffPool[i]),
                picks: b.buffs.map((i) => b.c.buffPool[i]),
                elapsed: b.elapsed,
                coins: b.coins,
                kills: b.kills,
                bursts: b.bursts,
                hits: b.burstHits,
                burstKills: b.burstKills,
                level: b.slots[window.dest].level,
                reserve: b.slots[b.field]?.kind ?? null,
                enemies: b.mobs.map(({ id, x, y, hp, kind }) => ({ id, x, y, hp, kind })),
            };
        });
    for (const [source, seed, width, height, safe, wave, card] of [
        ['fresh', 23, 320, 640, false, 2, 0],
        ['legacy', 29, 375, 667, false, 2, 1],
        ['fresh', 33, 402, 874, true, 4, 2],
    ]) {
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
        await tap(...levelPoint(0));
        await tap(...adviserPoint(source === 'fresh' ? 0 : 1));
        await start(970, seed);
        for (const id of plan.ids.slice(0, 5)) await deploy(plan, id);
        const pos = plan.post(plan.ids[0]),
            k = Math.min(720 / plan.map.size.width, 704 / plan.map.size.height);
        const x = 360 + (pos.x - plan.map.size.width / 2) * k,
            y = 536 + (pos.y - plan.map.size.height / 2) * k;
        await page.evaluate(async (id) => {
            const { game, Game } = await System.import('cc');
            window.dest = window.entry().b.fieldMap.slots.findIndex((s) => s.slotId === id);
            window.background = () => {
                game.emit(Game.EVENT_HIDE);
                game.emit(Game.EVENT_SHOW);
            };
            const dt = game._calculateDT.bind(game);
            // Stop the preview clock at the first live target after the pick.
            game._calculateDT = (fixed) => {
                const real = dt(fixed),
                    b = window.entry()?.session?.battle;
                if (!b?.burstAt(window.dest)) return real;
                const o = b.stand(window.dest);
                if (b.mobs.some((m) => Math.hypot(m.x - o.x, m.y - o.y) <= 180)) window.freeze = true;
                return window.freeze ? 0 : real;
            };
        }, pos.slotId);
        await tap(544, 1214);
        let choice;
        for (const n of rules.choiceAfter) {
            await page.waitForFunction(
                () => window.entry().b.mode === 'choice' || window.entry().b.over,
                null,
                { timeout: 90000 },
            );
            choice = await snapshot();
            assert.equal(choice.wave, n);
            if (n < wave) {
                await tap(360, 548);
                continue;
            }
            assert.equal(choice.offers[card], 'burst');
            assert.match(
                await labels(),
                /合成爆发 战斗中合到战场格，落点半径 180 造成 200 范围伤害，储备格、波间无效/,
            );
            await shot(seed + '-choice');
            for (let i = 0; i < 2; i++) await tap(360, 548 + card * 173);
            assert.deepEqual((await snapshot()).picks, [...choice.picks, 'burst']);
            break;
        }
        await tap(196, 1214);
        await page.waitForFunction(() => window.freeze);
        const before = await snapshot();
        assert.deepEqual(
            [before.level, before.reserve, before.bursts, before.enemies.length, before.enemies[0].hp],
            [1, 1, 0, 1, 100],
        );
        const from = screen(92, 1033),
            to = screen(x, y);
        await drag(from, to, async () => {
            await page.waitForFunction(() => window.entry().drag);
            await page.evaluate(() => window.background());
        });
        await page.waitForFunction(() => window.entry().b.paused);
        await tap(360, 742);
        assert.deepEqual(await snapshot(), before);
        await drag(from, to, async () => {
            await page.waitForFunction(() => window.entry().drag);
            assert.match(await labels(), /松手合成 · 圈内敌人受到 200 基础伤害/);
            const ring = await page.evaluate(() => {
                const r = window
                    .entry()
                    .p.pool.find((i) => i.node.active && i.key.startsWith('o') && i.key.includes('#ffb160'));
                return [r.node.position.x, -r.node.position.y, parseFloat(r.key.slice(1))];
            });
            [x, y, 180 * k].forEach((v, i) => assert.ok(Math.abs(ring[i] - v) < 0.01));
            await shot(seed + '-preview');
        });
        const after = await snapshot();
        assert.deepEqual(
            [after.level, after.reserve, after.bursts, after.hits, after.burstKills, after.enemies.length],
            [2, null, 1, 1, 1, 0],
        );
        assert.equal(after.kills, before.kills + 1);
        assert.equal(after.coins - before.coins, source === 'fresh' ? 28 : 25);
        assert.match(await labels(), /爆发命中 1 人/);
        await shot(seed + '-hit');
        await drag(from, to);
        assert.deepEqual(await snapshot(), after);
        await tap(643, 37);
        await tap(360, 865);
        await waitPage('home');
        await checkSave(p);
        const [trial] = await history();
        assert.deepEqual(
            [trial.result, trial.bursts, trial.burstHits, trial.burstKills],
            ['abandon', 1, 1, 1],
        );
        checks.push({ source, seed, width, height, safe, choice, before, after, trial });
        console.log('M4-09', seed, 'passed', width, height, after.picks, after.coins - before.coins);
    }
    fs.writeFileSync(
        'logs/m4-09-touch.json',
        JSON.stringify({ browser: page.context().browser().version(), checks }, null, 2) + '\n',
    );
};
