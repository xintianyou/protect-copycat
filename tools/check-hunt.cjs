const assert = require('node:assert/strict');
const fs = require('node:fs');
const { adviserPoint, levelPoint } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

module.exports = async function checkHunt(page) {
    const { shot, boot, checkSave, labels, tap, resize, start, waitPage } = await previewTouch(page, 'm4-18');
    const checks = [];
    for (const source of ['legacy', 'fresh']) {
        const progress = require('../docs/v13/m4-06/' + source + '.json').progress;
        await page.evaluate((value) => {
            localStorage.removeItem('ls.trials.1');
            for (const key of ['ls.progress.5', 'ls.progress.5.backup']) localStorage.setItem(key, value);
        }, JSON.stringify(progress));
        await page.reload();
        await boot();
        await checkSave(progress);
        await resize(320, 640);
        await tap(360, 1082);
        await waitPage('levels');
        await tap(...levelPoint(0));
        await tap(...adviserPoint(0));
        const seed = source === 'legacy' ? 7 : 8;
        await start(970, seed);
        const draws = [];
        for (const wave of [2, 4]) {
            // Skip combat but leave the seeded offer and card selection to the game.
            const offers = await page.evaluate((wave) => {
                const b = window.entry().b;
                b.mode = 'fight';
                b.plan = [];
                b.wave = wave - 1;
                window.entry().update(1 / 30);
                return b.options.map((i) => b.c.buffPool[i]);
            }, wave);
            await page.waitForFunction(() => window.entry().b.mode === 'choice');
            await page.waitForTimeout(250);
            const card = offers.indexOf('hunt');
            assert.equal(card >= 0, wave === (seed === 7 ? 2 : 4));
            if (card >= 0) {
                assert.match(await labels(), /擒贼擒王 普攻对精英和首领的伤害 \+10%/);
                await shot('wave' + wave);
            }
            await tap(360, 548 + Math.max(0, card) * 173);
            const picks = await page.evaluate(() => {
                const b = window.entry().b;
                return b.buffs.map((i) => b.c.buffPool[i]);
            });
            assert.equal(picks.length, wave / 2);
            assert.equal(picks.at(-1), offers[Math.max(0, card)]);
            draws.push({ wave, offers, picks });
        }
        const hits = [];
        for (const active of [true, false]) {
            const hit = await page.evaluate(() => {
                const b = window.entry().b;
                b.mode = 'fight';
                b.plan = [{ at: 0, kind: 3 }];
                b.tick(1 / 30);
                const e = b.mobs[0],
                    hp = e.hp;
                Object.assign(e, b.stand(0));
                e.x += 20;
                b.slots[0] = { id: ++b.serial, kind: 0, level: 1, cd: 0 };
                b.tick(1 / 30);
                const damage = hp - e.hp;
                b.gate = 1;
                b.shield = 0;
                e.s = b.road.length - 0.01;
                return { base: b.c.heroes[0].damage, damage, armor: b.c.enemies[3].armor };
            });
            assert.equal(hit.damage, Math.floor(hit.base * (active ? 1.1 : 1)) - hit.armor);
            hits.push(hit);
            await page.waitForFunction(() => window.entry().b.mode === 'loss');
            if (active) {
                await start(819, seed);
                if (seed === 7) await shot('retry');
            }
        }
        await checkSave(progress);
        checks.push({ source, seed, draws, hits });
    }
    fs.writeFileSync(
        'logs/m4-18-touch.json',
        JSON.stringify({ browser: page.context().browser().version(), checks }, null, 2) + '\n',
    );
};
