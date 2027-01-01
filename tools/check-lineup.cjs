const assert = require('node:assert/strict');
const fs = require('node:fs');
const { campaignPlan, rules, adviserPoint, levelPoint } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');

module.exports = async function checkLineup(page) {
    const { shot, boot, profile, history, checkSave, labels, tap, deploy, resize, start, waitPage } =
        await previewTouch(page, 'm4-11-lineup', true);
    const reload = async () => {
        await page.reload();
        await boot();
    };
    const team = () => page.evaluate(() => window.entry().b.c.recruitPool);
    const formation = async () => {
        await tap(545, 184);
        await waitPage('formation');
    };
    const plan = campaignPlan(5);
    for (const source of ['fresh', 'legacy']) {
        const initial = require('../docs/v13/m4-03/' + source + '.json').progress;
        await page.evaluate(
            ({ value, backup }) => {
                localStorage.removeItem('ls.trials.1');
                localStorage.setItem('ls.progress.5', backup ? '{' : value);
                localStorage.setItem('ls.progress.5.backup', value);
            },
            { value: JSON.stringify(initial), backup: source === 'legacy' },
        );
        await reload();
        const expected = structuredClone(initial);
        expected.unlocked = rules.campaign.slice(0, initial.cleared + 1);
        assert.deepEqual(await profile(), expected);
        await tap(496, 1155);
        await formation();
        assert.match(await labels(), /招募候补后可换人/);
        await shot(source + '-locked');
        await tap(218, 259);
        await tap(360, 975);
        await tap(235, 745);
        assert.deepEqual(await profile(), expected);
        for (const [i, cost] of [50, 200, 500].entries()) {
            await tap(360, 975);
            assert.ok((await labels()).includes('花费 ' + cost + ' 两'));
            await tap(485, 745);
            await tap(485, 745);
            expected.training['shi-jin'] = i + 1;
            expected.silver -= cost;
            await checkSave(expected);
        }
        assert.match(await labels(), /九纹龙.*攻击 38.*已满级/);
        await shot(source + '-max');
        await tap(360, 1096);
        await tap(218, 259);
        assert.match(await labels(), /选中史进/);
        await tap(502, 1100);
        await checkSave(expected);
        await waitPage('heroes');
        for (const [w, h, safe, name] of [
            [320, 640, false, 'narrow'],
            [375, 667, false, 'short'],
            [402, 874, true, 'safe'],
        ]) {
            await resize(w, h, safe);
            if (source === 'fresh') await shot('list-' + name);
            for (const [i, hero] of rules.heroes.entries()) {
                await tap(360, 287 + i * 116);
                assert.ok((await labels()).includes(hero.description));
                assert.match(await labels(), /返回聚义堂/);
                await tap(360, 1096);
                assert.match(await labels(), /聚义堂 已拥有/);
            }
        }
        await formation();
        const outgoing = source === 'fresh' ? 'lin' : 'wu-song';
        const y = 437 + rules.recruitPool.indexOf(outgoing) * 89;
        await tap(218, 259);
        await tap(360, y);
        await shot(source + '-swap');
        await tap(497, 1100);
        expected.lineup = rules.recruitPool.map((id) => (id === outgoing ? 'shi-jin' : id));
        await checkSave(expected);
        await tap(360, 1102);
        const shift = await page.evaluate(() => window.entry().homeShift);
        await tap(360, 1018 + shift);
        await waitPage('levels');
        await tap(172, 157); // A six-clear save now opens chapter two.
        await tap(...adviserPoint(1));
        await tap(...levelPoint(3));
        assert.deepEqual(await page.evaluate(() => [window.entry().stage, window.entry().adviser]), [3, 1]);
        await shot(source + '-levels');
        await resize(390, 844);
        await reload();
        await checkSave(expected);
        await tap(360, 1082);
        const adviser = source === 'fresh' ? 'song-jiang' : 'wu-yong';
        if (source === 'fresh') await tap(...adviserPoint(rules.adviserPool.indexOf(adviser)));
        await tap(172, 157);
        await tap(...levelPoint(5));
        await start(970);
        const pool = rules.recruitPool.map((id) => (id === outgoing ? 'shi-jin' : id));
        assert.deepEqual(await team(), pool);
        for (const id of plan.opening) await deploy(plan, id);
        const opening = await page.evaluate(() => {
            const a = window.entry(),
                b = a.b;
            return {
                bond: b.hasBond('lu-wu'),
                rangedBond: b.hasBond('lin-hua'),
                gate: b.gate,
                units: b.slots.flatMap((u, i) =>
                    u
                        ? [
                              {
                                  id: b.c.heroes[u.kind].heroId,
                                  level: u.level,
                                  damage: b.c.heroes[u.kind].damage,
                                  slot: b.stand(i).slotId,
                              },
                          ]
                        : [],
                ),
            };
        });
        assert.equal(opening.bond, source === 'fresh');
        assert.equal(opening.rangedBond, source === 'legacy');
        assert.equal(opening.gate, 1000 + 50 * expected.hall);
        assert.ok(
            opening.units.some(
                (u) => u.id === 'shi-jin' && u.level === (source === 'fresh' ? 2 : 1) && u.damage === 38,
            ),
        );
        await shot(source + '-opening');
        await page.evaluate(() => {
            const b = window.entry().b,
                attack = b.onAttack;
            window.shiJinHit = null;
            b.onAttack = (slot, target, kind) => {
                if (b.c.heroes[kind].heroId === 'shi-jin') {
                    const { level, cd } = b.slots[slot];
                    window.shiJinHit ??= { level, cd, wave: b.wave + 1 };
                }
                attack(slot, target, kind);
            };
        });
        await tap(544, 1214);
        for (const posts of plan.reinforcements) {
            await page.waitForFunction(() => window.entry().b.mode === 'choice', null, { timeout: 90000 });
            await tap(360, 548);
            for (const id of posts) await deploy(plan, id);
        }
        await page.waitForFunction(() => window.entry().b.over, null, { timeout: 180000 });
        const run = (await history()).at(-1);
        assert.equal(run.result, 'win');
        assert.equal(run.adviserId, adviser);
        const shiJinHit = await page.evaluate(() => window.shiJinHit);
        assert.equal(shiJinHit.level, source === 'fresh' ? 2 : 1);
        assert.ok(Math.abs(shiJinHit.cd - 0.4 / (source === 'fresh' ? 1.1 : 1)) < 1e-9);
        assert.deepEqual(run.recruitPool, pool);
        assert.deepEqual(
            run.training,
            Object.fromEntries(Object.entries(expected.training).filter(([id]) => pool.includes(id))),
        );
        assert.equal(run.kills, 336);
        assert.deepEqual(run.leaks, Array(16).fill(0));
        assert.deepEqual(run.questGains, {});
        assert.equal(run.reward.amount, 105 + 10 * expected.treasury);
        expected.silver += run.reward.amount;
        await checkSave(expected);
        const selected = await profile();
        await shot(source + '-win');
        await start(887);
        assert.deepEqual(await team(), pool);
        await tap(643, 37);
        await tap(360, 865);
        await waitPage('home');
        await tap(496, 1155);
        await formation();
        await tap(218, 1100);
        await tap(497, 1100);
        expected.lineup = rules.recruitPool;
        await checkSave(expected);
        await reload();
        await checkSave(expected);
        await tap(360, 1082);
        await tap(172, 157);
        await tap(...levelPoint(0));
        await start(970);
        assert.deepEqual(await team(), rules.recruitPool);
        const trials = await history();
        assert.ok(trials.every((r) => r.adviserId === adviser));
        assert.equal(trials[0].retryReason, '通关重玩');
        assert.equal(trials[1].result, 'abandon');
        fs.writeFileSync(
            'logs/m4-11-lineup-' + source + '.json',
            JSON.stringify(
                {
                    browser: page.context().browser().version(),
                    initial,
                    selected,
                    opening,
                    shiJinHit,
                    trials,
                    progress: expected,
                },
                null,
                2,
            ) + '\n',
        );
        console.log('M4-11 lineup', source, 'passed', expected.silver);
    }
};
