const assert = require('node:assert/strict');
const fs = require('node:fs');
const {
    rules,
    adviserPoint,
    levelPoint,
    campaignWins,
    lastStage,
    balances,
    campaignPlan,
    campaignQuests,
} = require('../tests/fixtures.cjs');

module.exports = async function checkCampaign(page) {
    const { shot, waitPage, boot, profile, history, checkSave, labels, tap, screen, drag, resize, start } =
        await require('./preview-touch.cjs')(page, 'm4-03', true);
    let firstKills = 0;
    const progress = (cleared, count = campaignWins.length + 1) => ({
        version: 5,
        quests: campaignQuests(count, firstKills),
        training: {},
        silver: balances[count],
        hall: 0,
        treasury: 0,
        cleared,
        sound: false,
        guided: true,
        mergeGuide: cleared ? 'merged' : 'pending',
        unlocked: rules.campaign.slice(0, cleared + 1),
    });
    const settle = async (name, count, cleared) => {
        await page.waitForFunction(() => window.entry().b.over, null, { timeout: 180000 });
        await shot(name);
        const runs = await history();
        if (count === 1) {
            firstKills = runs[0].kills;
            assert.ok(firstKills === 0 || firstKills === 1);
        }
        await checkSave(progress(cleared, count));
        assert.equal(runs.length, Math.min(count, 10));
        await page.waitForTimeout(250);
        assert.deepEqual(await history(), runs);
        return runs.at(-1);
    };
    const retry = async (reason) => {
        const before = await history();
        await start(819);
        before.at(-1).retryReason = reason;
        assert.deepEqual(await history(), before);
    };
    await boot();
    assert.deepEqual(await profile(), {
        version: 5,
        quests: {},
        training: {},
        silver: 0,
        hall: 0,
        treasury: 0,
        cleared: 0,
        sound: true,
        unlocked: [rules.campaign[0]],
    });
    assert.deepEqual(await history(), []);
    await tap(108, 35);
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...levelPoint(1));
    assert.equal(await page.evaluate(() => window.entry().stage), 0);
    await start(970);
    assert.equal(await page.evaluate(() => window.entry().guiding), true);
    await tap(196, 1214);
    const reserve = () => screen(92, 1033);
    const target = (plan, id) => {
        const { size } = plan.map,
            p = plan.post(id);
        const k = Math.min(720 / size.width, 704 / size.height);
        return screen(360 + (p.x - size.width / 2) * k, 536 + (p.y - size.height / 2) * k);
    };
    const first = campaignPlan(0);
    const front = target(first, first.ids[0]);
    await drag(reserve(), front);
    await tap(544, 1214);
    await drag(front, reserve());
    const loss = await settle('loss', 1, 0);
    assert.deepEqual(
        [loss.levelId, loss.mapId, loss.result, loss.gate, loss.retryReason],
        ['liangshan', 's-pass', 'loss', 0, null],
    );
    await retry('寨门耐久耗尽');
    assert.deepEqual([loss.guideRun, loss.mergeHintAt, loss.mergeAt], ['first', null, null]);
    const results = [];
    for (const [index, stage] of campaignWins.entries()) {
        const plan = campaignPlan(stage);
        const { map, ids, adviser, opening, reinforcements } = plan;
        const level = rules.stages[stage],
            replay = index !== stage;
        const name = replay ? 'replay' : level.levelId;
        if (stage > 0 && !replay) {
            await tap(360, 780);
            await waitPage('levels');
            if (stage < lastStage) {
                await tap(...levelPoint(stage + 1));
                if (stage === 4) {
                    assert.match(await labels(), /第6关 · 未解锁 两赢童贯/);
                    await shot('locked');
                }
            } else {
                await tap(...levelPoint(4));
                assert.match(await labels(), /重玩获胜可得 90 两/);
                await tap(...levelPoint(5));
                assert.match(await labels(), /首胜可得 350 两/);
                await shot('levels');
            }
            assert.equal(await page.evaluate(() => window.entry().stage), stage);
            await tap(...adviserPoint(adviser));
            await start(970);
        }
        if (replay) await retry('通关重玩');
        assert.deepEqual(
            await page.evaluate(() => {
                const a = window.entry(),
                    b = a.b;
                return [a.guiding, b.level.levelId, b.fieldMap.map.mapId, b.field, b.slots.length, b.adviser];
            }),
            [false, level.levelId, map.mapId, ids.length, ids.length + 5, adviser],
        );
        const point = (id) => target(plan, id);
        const bond = () => page.evaluate(() => window.entry().b.hasBond('lu-wu'));
        const occupant = (id) =>
            page.evaluate((id) => {
                const b = window.entry().b;
                return b.slots[b.fieldMap.slots.findIndex((p) => p.slotId === id)]?.kind;
            }, id);
        const deploy = async (id) => {
            await tap(196, 1214);
            await drag(reserve(), point(id));
            if ((await occupant(id)) === undefined) {
                await shot('failed-drag');
                throw Error('Empty post ' + id + ' ' + (await labels()));
            }
        };
        for (const id of opening) await deploy(id);
        if (stage === lastStage) await shot(name + '-opening');
        assert.equal(await bond(), true);
        await drag(point(ids[1]), reserve());
        assert.equal(await bond(), false);
        await drag(reserve(), point(ids[1]));
        assert.equal(await bond(), true);
        if (!replay && stage > 0) {
            const archer = ids[3];
            for (const [width, height, label] of [
                [320, 640, 'narrow'],
                [390, 930, 'tall'],
                [375, 667, 'short'],
                [402, 874, 'safe'],
            ]) {
                await resize(width, height, label === 'safe');
                await drag(point(archer), reserve());
                assert.equal(await occupant(archer), undefined);
                await drag(reserve(), point(archer), async () => {
                    await page.waitForFunction(() => window.entry().drag);
                    assert.match(await labels(), /松手布阵/);
                    const circle = await page.evaluate(() => {
                        const ring = window
                            .entry()
                            .p.pool.find(
                                (i) => i.node.active && i.key.startsWith('o') && i.key.includes('#edffed'),
                            );
                        if (ring)
                            return [
                                ring.node.position.x,
                                -ring.node.position.y,
                                parseFloat(ring.key.slice(1)),
                            ];
                    });
                    assert.ok(circle, 'Missing range preview');
                    const [x, y, r] = circle;
                    const k = Math.min(720 / map.size.width, 704 / map.size.height);
                    const expected = point(archer);
                    screen(x, y).forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 0.01));
                    assert.ok(Math.abs(r - rules.heroes[3].reach * k) < 0.01);
                    await shot(name + '-' + label);
                });
                assert.equal(await occupant(archer), 3);
            }
            await resize(390, 844);
        }
        await tap(544, 1214);
        await page.waitForFunction(() => window.entry().b.mode === 'fight');
        for (const [n, posts] of reinforcements.entries()) {
            const state = () =>
                page.evaluate(() => {
                    const b = window.entry().b;
                    return [b.mode, b.elapsed, b.cursor, b.wave, b.options, b.buffs, b.recruits];
                });
            await page.waitForFunction(
                () => window.entry().b.mode === 'choice' || window.entry().b.over,
                null,
                { timeout: 120000 },
            );
            const before = await state();
            assert.equal(before[0], 'choice');
            assert.equal(before[3] + 1, rules.choiceAfter[n]);
            await tap(196, 1214);
            await page.waitForTimeout(300);
            assert.deepEqual(await state(), before);
            await tap(360, 548);
            assert.deepEqual((await state())[5], [...before[5], before[4][0]]);
            for (const id of posts) await deploy(id);
        }
        if (stage > 0) {
            await page.waitForFunction(
                () => window.entry().b.mobs.some((e) => e.kind === 3) || window.entry().b.over,
                null,
                { timeout: 90000 },
            );
            assert.equal(await page.evaluate(() => window.entry().b.mobs.some((e) => e.kind === 3)), true);
            if (!replay) await shot(name + '-elite');
        }
        const run = await settle(name, index + 2, stage + 1);
        assert.equal(run.version, rules.version);
        const amount = balances[index + 2] - balances[index + 1];
        assert.deepEqual(run.reward, { first: !replay, base: amount, bonus: 0, amount });
        assert.ok((await labels()).includes('奖励  +' + amount + ' 两'));
        assert.equal(run.guideRun, stage === 0 ? 'retry' : null);
        assert.equal(run.mergeHintAt?.action, stage === 0 ? 3 : undefined);
        assert.deepEqual(
            [
                run.stage,
                run.levelId,
                run.mapId,
                run.seed,
                run.adviserId,
                run.result,
                run.kills,
                run.leaks,
                run.recruits,
                run.mergeAt?.action,
                run.buffIds.length,
                run.retryReason,
            ],
            [
                stage + 1,
                level.levelId,
                map.mapId,
                1,
                rules.advisers[adviser].id,
                'win',
                level.waves.flat().reduce((a, b) => a + b),
                level.waves.map(() => 0),
                ids.length + 1,
                4,
                2,
                null,
            ],
        );
        const text = await labels();
        if (stage < lastStage) assert.ok(text.includes('解锁「' + rules.stages[stage + 1].name + '」'));
        else {
            assert.doesNotMatch(text, /下一关|解锁/);
            assert.match(text, replay ? /再次通关/ : /首次通关/);
        }
        results.push(run);
    }
    await page.reload();
    await boot();
    await checkSave(progress(rules.stages.length));
    await tap(360, 1082);
    assert.equal(await page.evaluate(() => window.entry().stage), lastStage);
    await shot('reopen');
    const trials = await history();
    assert.deepEqual(
        trials,
        [
            { ...loss, retryReason: '寨门耐久耗尽' },
            ...results.slice(0, -2),
            { ...results.at(-2), retryReason: '通关重玩' },
            results.at(-1),
        ].slice(-10),
    );
    await tap(...levelPoint(0));
    await start(970);
    assert.deepEqual(await page.evaluate(() => [window.entry().guiding, window.entry().b.field]), [
        false,
        15,
    ]);
    await tap(196, 1214);
    await drag(reserve(), front);
    await tap(544, 1214);
    await page.waitForFunction(() => window.entry().b.elapsed > 0);
    await page.reload();
    await boot();
    await checkSave(progress(rules.stages.length));
    assert.deepEqual(await history(), trials);
    const built = { ...progress(rules.stages.length), silver: balances.at(-1) - 200, hall: 1, treasury: 1 };
    await shot('home');
    await tap(113, 913);
    await waitPage('village');
    await tap(360, 410);
    await tap(235, 715);
    await checkSave(progress(rules.stages.length));
    for (const y of [410, 640]) {
        await tap(360, y);
        assert.match(await labels(), /确认升级/);
        await shot('confirm');
        await tap(485, 715);
    }
    built.quests.village = { progress: 2, claimed: false };
    await checkSave(built);
    await shot('village');
    await page.reload();
    await boot();
    await checkSave(built);
    await tap(360, 1082);
    const replayPay = balances.at(-1) - balances.at(-2) + 10 * built.treasury;
    assert.ok((await labels()).includes('重玩获胜可得 ' + replayPay + ' 两'));
    await shot('village-levels');
    await start(970);
    assert.deepEqual(await page.evaluate(() => [window.entry().b.gate, window.entry().b.coins]), [1050, 500]);
    await shot('village-gate');
    // Collect each reward separately, including a double tap and a restart.
    await page.reload();
    await boot();
    await checkSave(built);
    await tap(227, 1155);
    await waitPage('quests');
    assert.match(await labels(), /守寨任务  \(4\).*梁山成就  \(3\)/);
    await shot('tasks');
    const receipts = [];
    const claim = async (id, row, amount) => {
        await tap(547, 408 + row * 162);
        await tap(547, 408 + row * 162);
        built.quests[id].claimed = true;
        built.silver += amount;
        await checkSave(built);
        receipts.push({ id, amount, balance: built.silver });
    };
    await claim('muster', 0, 20);
    await shot('claimed');
    await claim('repel', 1, 30);
    await claim('combine', 2, 30);
    await claim('rematch', 3, 40);
    await tap(503, 279);
    await shot('achievements');
    await claim('flawless', 0, 50);
    await claim('campaign', 1, 80);
    await claim('village', 2, 40);
    await tap(547, 894);
    await checkSave(built);
    await tap(360, 1110);
    await tap(496, 1155);
    for (const [index, id] of ['lu', 'lin'].entries()) {
        await tap(360, 287 + index * 116);
        await tap(360, 975);
        await tap(485, 745);
        built.training[id] = 1;
        built.silver -= 50;
        built.quests.brothers = { progress: index + 1, claimed: false };
        receipts.push({ id, amount: -50, balance: built.silver });
        await checkSave(built);
        await tap(360, 1096);
    }
    await tap(360, 1102);
    await tap(227, 1155);
    assert.match(await labels(), /群英聚义/);
    await claim('brothers', 3, 40);
    assert.equal(built.silver, balances.at(-1) + 30);
    await page.reload();
    await boot();
    await checkSave(built);
    await tap(227, 1155);
    await tap(547, 408);
    await tap(503, 279);
    await tap(547, 894);
    await checkSave(built);
    await shot('complete');
    fs.writeFileSync('logs/m4-03-claims.json', JSON.stringify({ receipts, progress: built }, null, 2) + '\n');
    await checkRecovery(page, boot, profile, built, checkSave, tap, shot, labels);
    assert.deepEqual(await history(), trials);
    fs.writeFileSync('logs/m4-03-trials.json', JSON.stringify(trials, null, 2) + '\n');
    console.log(
        'M4-03 campaign, upgrades, claims, reload and recovery passed',
        page.context().browser().version(),
    );
};

// Only after the unmodified campaign history survives both reloads.
async function checkRecovery(page, boot, profile, built, checkSave, tap, shot, labels) {
    const reload = async (changes, expected) => {
        await page.evaluate((changes) => {
            for (const [key, value] of Object.entries(changes)) {
                if (value === null) localStorage.removeItem(key);
                else localStorage.setItem(key, value);
            }
        }, changes);
        await page.reload();
        await boot(expected);
    };
    const main = 'ls.progress.5',
        backup = main + '.backup',
        legacy = 'ls.progress.1';
    const old = JSON.stringify({ version: 1, cleared: 1, sound: false, guided: true });
    await reload({ [main]: '{', [legacy]: old });
    assert.deepEqual(await profile(), built);
    const v2 = 'ls.progress.2';
    const previous = {
        version: 2,
        cleared: 2,
        unlocked: rules.campaign.slice(0, 3),
        guided: true,
        mergeGuide: 'merged',
        sound: false,
    };
    await reload({ [backup]: null, [v2]: JSON.stringify(previous) });
    const upgraded = {
        ...previous,
        version: 5,
        quests: { campaign: { progress: 2, claimed: false } },
        training: {},
        silver: 0,
        hall: 0,
        treasury: 0,
    };
    assert.deepEqual(await profile(), upgraded);
    await tap(155, 74);
    await checkSave({ ...upgraded, sound: true });
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), v2), JSON.stringify(previous));
    await tap(360, 1082);
    assert.equal(await page.evaluate(() => window.entry().stage), 2);
    await tap(...levelPoint(1));
    assert.match(await labels(), /重玩获胜可得 45 两/);
    await shot('migrated');
    await reload({ [main]: null, [backup]: null, [v2]: null });
    const migrated = {
        ...JSON.parse(old),
        version: 5,
        quests: { campaign: { progress: 1, claimed: false } },
        training: {},
        silver: 0,
        hall: 0,
        treasury: 0,
        unlocked: rules.campaign.slice(0, 2),
    };
    assert.deepEqual(await profile(), migrated);
    await tap(155, 74);
    await checkSave({ ...migrated, sound: true });
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), legacy), old);
    await reload({ [legacy]: null, [main]: '{', [backup]: '{}' }, 'reset');
    await shot('reset');
    await tap(360, 666);
    await page.waitForFunction(() => window.entry().page === 'reset');
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), main), '{');
    await tap(360, 790);
    await page.waitForFunction(() => window.entry().page === 'home');
    await checkSave({
        version: 5,
        quests: {},
        training: {},
        silver: 0,
        hall: 0,
        treasury: 0,
        cleared: 0,
        sound: true,
        unlocked: [rules.campaign[0]],
    });
}
