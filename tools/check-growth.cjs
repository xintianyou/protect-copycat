const assert = require('node:assert/strict');
const fs = require('node:fs');
const { rules, adviserPoint, levelPoint, campaignPlan } = require('../tests/fixtures.cjs');
const previewTouch = require('./preview-touch.cjs');
const legacy = require('../docs/v13/m3-02/damage.json').progress;

module.exports = async function checkGrowth(page) {
    const migrated = process.argv.includes('--legacy');
    const prefix = 'm3-04-' + (migrated ? 'legacy' : 'fresh');
    const { shot, waitPage, boot, profile, history, checkSave, labels, tap, deploy, start } =
        await previewTouch(page, prefix, true);
    const oldKeys = ['ls.progress.4', 'ls.progress.4.backup'];
    await boot();
    assert.equal((await profile()).silver, 0);
    if (migrated) {
        await page.evaluate(
            ({ keys, data }) => {
                for (const key of keys) localStorage.setItem(key, data);
            },
            { keys: oldKeys, data: JSON.stringify(legacy) },
        );
        await page.reload();
        await boot();
    } else await tap(108, 35);

    // Build independent expectations, including partial milestones and capped counters.
    const p = migrated
        ? { ...structuredClone(legacy), version: 5, unlocked: rules.campaign.slice(0, 4), quests: {} }
        : {
              version: 5,
              silver: 0,
              hall: 0,
              treasury: 0,
              training: {},
              sound: false,
              cleared: 0,
              unlocked: rules.campaign.slice(0, 1),
              quests: {},
          };
    const ledger = [],
        openings = [];
    const set = (id, progress) => {
        if (progress) p.quests[id] = { progress, claimed: p.quests[id]?.claimed ?? false };
    };
    function milestones() {
        set('campaign', p.cleared);
        set('brothers', Object.keys(p.training).length);
        set('village', Number(!!p.hall) + Number(!!p.treasury));
    }
    milestones();
    assert.deepEqual(await profile(), p);
    const initial = structuredClone(p);
    const record = async (action, amount, failure) => {
        const before = p.silver;
        p.silver += amount;
        milestones();
        if (failure) {
            assert.match(await labels(), /保存失败/);
            assert.deepEqual(await profile(), p);
            const saved = await page.evaluate(() =>
                ['ls.progress.5', 'ls.progress.5.backup'].map(
                    (k) => JSON.parse(localStorage.getItem(k)).silver,
                ),
            );
            assert.deepEqual(saved, [failure === 'backup' ? p.silver : before, before]);
            await shot(failure);
            await tap(360, 57);
            assert.doesNotMatch(await labels(), /保存失败/);
        }
        await checkSave(p);
        ledger.push({ action, before, amount, balance: p.silver, failure });
    };
    // Throw on exactly one write in this disposable browser, preserving all other storage calls.
    const failWrite = (copy) =>
        page.evaluate((copy) => {
            const write = Storage.prototype.setItem;
            Storage.prototype.setItem = function (key, value) {
                if (key === 'ls.progress.5' + (copy === 'backup' ? '.backup' : '')) {
                    Storage.prototype.setItem = write;
                    throw new DOMException('test full storage', 'QuotaExceededError');
                }
                return write.call(this, key, value);
            };
        }, copy);
    const claim = async () => {
        await tap(227, 1155);
        await waitPage('quests');
        for (const group of ['task', 'achievement']) {
            await tap(group === 'task' ? 217 : 503, 279);
            for (const [i, q] of rules.quests.filter((q) => q.group === group).entries()) {
                const state = p.quests[q.questId];
                if (state?.progress !== q.target || state.claimed) continue;
                const failure = q.questId === 'muster' ? 'backup' : undefined;
                if (failure) await failWrite(failure);
                await tap(547, 408 + i * 162);
                await tap(547, 408 + i * 162);
                state.claimed = true;
                await record('claim/' + q.questId, q.silver, failure);
            }
        }
        await tap(360, 1110);
        await waitPage('home');
    };
    const build = async (id) => {
        await tap(113, 913);
        await waitPage('village');
        await tap(360, id === 'hall' ? 410 : 640);
        const failure = id === 'hall' ? 'primary' : undefined;
        if (failure) await failWrite(failure);
        await tap(485, 715);
        p[id]++;
        await record('build/' + id, -100 * p[id], failure);
        if (id === 'treasury') await shot('village');
        await tap(360, 1080);
        await waitPage('home');
    };
    const train = async (id) => {
        await tap(496, 1155);
        await waitPage('heroes');
        await tap(360, id === 'lu' ? 297 : 431);
        await tap(360, 975);
        await tap(485, 745);
        p.training[id] = (p.training[id] ?? 0) + 1;
        await record('train/' + id, -50 * p.training[id]);
        if (p.training[id] === 2) await shot('trained');
        await tap(360, 1096);
        await tap(360, 1102);
        await waitPage('home');
    };
    const enter = async (stage, adviser) => {
        await tap(360, 1082);
        await waitPage('levels');
        await tap(...levelPoint(stage));
        await tap(...adviserPoint(adviser));
        const first = stage === p.cleared;
        const base = (first ? [100, 150, 200] : [30, 45, 60])[stage];
        const bonus = first ? 0 : p.treasury * 10;
        const amount = base + bonus;
        assert.ok((await labels()).includes('可得 ' + amount + ' 两'));
        await start(970);
        const actual = await page.evaluate(() => {
            const b = window.entry().b;
            return {
                stage: b.stage,
                adviser: b.adviser,
                gate: b.gate,
                coins: b.coins,
                damage: b.c.heroes.map((h) => h.damage),
            };
        });
        assert.deepEqual(actual, {
            stage,
            adviser,
            gate: 1000 + 50 * p.hall,
            coins: 500,
            damage: [48 + 2 * (p.training.lu ?? 0), 66 + 3 * (p.training.lin ?? 0), 98, 37, 25],
        });
        assert.ok((await labels()).includes('寨门  ' + actual.gate + ' / ' + actual.gate));
        openings.push(actual);
        return { first, base, bonus, amount };
    };
    for (const [i, stage] of [0, 1, 2, 2].entries()) {
        const plan = campaignPlan(stage);
        const reward = await enter(stage, plan.adviser);
        for (const id of plan.opening) await deploy(plan, id);
        if (i === 3) await shot('opening');
        await tap(544, 1214);
        for (const posts of plan.reinforcements) {
            await page.waitForFunction(
                () => window.entry().b.mode === 'choice' || window.entry().b.over,
                null,
                { timeout: 120000 },
            );
            assert.equal(await page.evaluate(() => window.entry().b.mode), 'choice');
            await tap(360, 548);
            for (const id of posts) await deploy(plan, id);
        }
        await page.waitForFunction(() => window.entry().b.over, null, { timeout: 180000 });
        const runs = await history();
        assert.equal(runs.length, i + 1);
        const run = runs.at(-1);
        assert.deepEqual(
            [
                run.version,
                run.levelId,
                run.mapId,
                run.result,
                run.reward,
                run.training,
                run.kills,
                run.recruits,
                run.gate,
            ],
            [
                rules.version,
                rules.campaign[stage],
                plan.map.mapId,
                'win',
                reward,
                p.training,
                [81, 113, 160][stage],
                plan.ids.length + 1,
                openings[i].gate,
            ],
        );
        assert.ok(run.leaks.every((x) => !x));
        p.cleared = Math.max(p.cleared, stage + 1);
        p.unlocked = rules.campaign.slice(0, p.cleared + 1);
        p.mergeGuide = 'merged';
        p.guided = true;
        set('muster', 10);
        set('repel', i === 0 ? 81 : 100);
        set('combine', Math.min(i + 1, 2));
        set('flawless', 1);
        if (!reward.first) set('rematch', 1);
        await record('win/' + run.levelId, reward.amount);
        if (i === 3) await shot('replay');
        await tap(360, stage < rules.stages.length - 1 ? 984 : 944);
        await waitPage('home');
        await claim();
        if (i === 0) {
            await build('hall');
            await train(migrated ? 'lu' : 'lin');
            if (migrated) await claim();
        } else if (i === 1 && !migrated) {
            await train('lu');
            await claim();
        } else if (i === 2) {
            await build('treasury');
            if (!migrated) await claim();
        }
        console.log(prefix, 'win', i + 1, 'balance', p.silver);
    }
    await train('lu');
    assert.equal(p.silver, migrated ? 35 : 450);
    assert.equal(Object.values(p.quests).filter((q) => q.claimed).length, 8);
    const trials = await history();
    await page.reload();
    await (await previewTouch(page, prefix)).boot();
    await checkSave(p);
    assert.deepEqual(await history(), trials);
    await shot('reload');
    // Re-enter at real speed and inspect the first natural hit, with no merges or buffs.
    await enter(0, 0);
    await deploy(campaignPlan(0), 'post-4');
    await tap(544, 1214);
    const hit = await (
        await page.waitForFunction(
            () => {
                const b = window.entry().b,
                    e = b.mobs[0],
                    u = b.slots.find(Boolean);
                if (e && e.hp < e.max)
                    return {
                        hero: b.c.heroes[u.kind].heroId,
                        level: u.level,
                        max: e.max,
                        hp: e.hp,
                        damage: e.max - e.hp,
                    };
            },
            null,
            { timeout: 10000 },
        )
    ).jsonValue();
    const damage = migrated ? 75 : 69;
    assert.deepEqual(hit, { hero: 'lin', level: 1, max: 100, hp: 100 - damage, damage });
    await tap(643, 37);
    await tap(360, 865);
    await waitPage('home');
    await checkSave(p);
    if (migrated)
        for (const key of oldKeys)
            assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), JSON.stringify(legacy));
    fs.writeFileSync(
        'logs/' + prefix + '.json',
        JSON.stringify(
            {
                browser: page.context().browser().version(),
                version: rules.version,
                initial,
                ledger,
                openings,
                trials,
                hit,
                progress: p,
            },
            null,
            2,
        ) + '\n',
    );
    console.log(prefix, 'passed');
};
