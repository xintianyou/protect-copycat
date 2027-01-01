const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, validate } = require('../temp/test/Battle.js');
const { maxSilver, upgrade, gateHealth } = require('../temp/test/Growth.js');
const { initialProgress, settleBattle, victoryReceipt, read, save } = require('../temp/test/Progress.js');
const { rules, enemy } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');

const fresh = () => initialProgress(rules.campaign);
const main = 'ls.progress.5';
const backup = main + '.backup';
function memory() {
    const data = new Map();
    return { data, getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) };
}

test('M3-01 invalid payouts and building definitions identify the broken configuration', () => {
    for (const key of ['firstRewards', 'repeatRewards']) {
        for (const reward of [
            null,
            [],
            [null],
            [{ resourceId: 'gold', amount: 5 }],
            ...[0, -2, 1.3, maxSilver + 1].map((amount) => [{ resourceId: 'silver', amount }]),
            [...rules.stages[1][key], ...rules.stages[1][key]],
        ]) {
            const c = structuredClone(rules);
            c.stages[1][key] = reward;
            assert.throws(() => validate(c), new RegExp('birthday-gifts.*' + key));
        }
    }
    for (const spec of [
        null,
        { costs: [1, 2], perLevel: 5 },
        { costs: [1, 2, 0], perLevel: 5 },
        { costs: [1, 2, 3], perLevel: -1 },
    ]) {
        const c = structuredClone(rules);
        c.village.hall = spec;
        assert.throws(() => validate(c), /village.hall/);
    }
});

test('M3-01 one reward per real win, independent of identical seeds, retry notes or storage retries', () => {
    const p = fresh(),
        store = memory();
    for (const mode of ['ready', 'fight', 'loss']) {
        const b = new Battle(rules);
        b.mode = mode;
        settleBattle(p, b);
        assert.deepEqual(p, fresh());
    }
    const b = new Battle(rules);
    const locked = new Battle(rules, 1);
    locked.mode = 'win';
    settleBattle(p, locked);
    assert.deepEqual(p, fresh());
    b.mode = 'win';
    settleBattle(p, b);
    assert.deepEqual(victoryReceipt(b), { first: true, base: 100, bonus: 0, amount: 100 });
    assert.equal(p.cleared, 1);
    assert.equal(
        save(
            {
                ...store,
                setItem(k, v) {
                    if (k === backup) throw Error('full');
                    store.setItem(k, v);
                },
            },
            p,
        ),
        false,
    );
    settleBattle(p, b);
    assert.equal(p.silver, 100);
    assert.ok(save(store, p));
    const loaded = read(store, rules.campaign);
    settleBattle(loaded, b);
    assert.deepEqual(loaded, p);
    const again = new Battle(rules);
    again.mode = 'win';
    settleBattle(loaded, again);
    assert.equal(loaded.silver, 130);
    assert.deepEqual(victoryReceipt(again), { first: false, base: 30, bonus: 0, amount: 30 });
});

test('M3-01 v2 primary or backup migrates read-only with no retroactive payout or tactical state', () => {
    for (const suffix of ['', '.backup']) {
        const s = memory();
        const old = JSON.stringify({
            version: 2,
            cleared: 2,
            unlocked: rules.campaign.slice(0, 3),
            sound: false,
            guided: true,
            mergeGuide: 'skipped',
            coins: 125,
            buffs: [1],
            level: 5,
            silver: 999,
            hall: 2,
        });
        s.setItem('ls.progress.1', JSON.stringify({ version: 1, cleared: 0, sound: true }));
        s.setItem('ls.progress.2', '?');
        s.setItem('ls.progress.2' + suffix, old);
        const p = read(s, rules.campaign);
        assert.deepEqual(p, {
            ...fresh(),
            cleared: 2,
            unlocked: rules.campaign.slice(0, 3),
            sound: false,
            guided: true,
            mergeGuide: 'skipped',
        });
        assert.equal(s.getItem(main), undefined);
        const replay = new Battle(rules, 1);
        replay.mode = 'win';
        settleBattle(p, replay);
        assert.equal(p.silver, 45);
        assert.ok(save(s, { ...p, coins: 189, buffs: [2], slots: [{ level: 5 }], level: 5, drag: {} }));
        assert.equal(s.getItem('ls.progress.2' + suffix), old);
        assert.deepEqual(JSON.parse(s.getItem(main)), p);
        assert.deepEqual(read(s, rules.campaign), p);
    }
});

test('M3-01 invalid balances and building levels fall back without overwriting the backup', () => {
    const s = memory(),
        p = { ...fresh(), silver: 175, hall: 1, treasury: 2 };
    assert.ok(save(s, p));
    for (const invalid of [
        { silver: null },
        { silver: -1 },
        { silver: maxSilver + 1 },
        { silver: 1.1 },
        { hall: 4 },
        { hall: undefined },
        { treasury: '1' },
        { treasury: -1 },
    ]) {
        const bad = { ...p, ...invalid };
        assert.equal(save(s, bad), false);
        s.setItem(main, JSON.stringify(bad));
        assert.deepEqual(read(s, rules.campaign), p);
        assert.deepEqual(JSON.parse(s.getItem(backup)), p);
    }
    s.data.delete(backup);
    assert.equal(read(s, rules.campaign), null);
});

test('M3-01 both buildings charge the configured cost once, stop at level three and respect the silver cap', () => {
    const p = fresh();
    for (const id of ['hall', 'treasury']) {
        for (const [level, cost] of [100, 400, 1000].entries()) {
            p.silver = cost - 1;
            assert.equal(upgrade(p, rules.village, id), false);
            assert.equal(p.silver, cost - 1);
            p.silver++;
            assert.ok(upgrade(p, rules.village, id));
            assert.equal(p[id], level + 1);
            assert.equal(p.silver, 0);
        }
        p.silver = maxSilver;
        assert.equal(upgrade(p, rules.village, id), false);
        assert.equal(p.silver, maxSilver);
    }
    assert.equal(gateHealth(rules, p), 1150);
    const win = () => {
        const b = new Battle(rules);
        b.mode = 'win';
        settleBattle(p, b);
        return victoryReceipt(b);
    };
    assert.deepEqual(win(), { first: true, base: 100, bonus: 0, amount: 0 });
    assert.equal(p.cleared, 1);
    p.silver -= 7;
    assert.deepEqual(win(), { first: false, base: 30, bonus: 30, amount: 7 });
    assert.equal(p.silver, maxSilver);
});

test('M3-01 home → confirm, cancel, background, upgrade, battle, replay, retry without stacking', () => {
    const { app, tap, labels, events, data, drag } = scene({ cleared: 1, guided: true, silver: 200 });
    app.home();
    app.render();
    assert.match(labels(), /200 两银子/);
    tap([113, 913]);
    assert.equal(app.page, 'village');
    assert.match(labels(), /现有 200 两银子.*升级\s*·\s*100 两银子/);
    tap([360, 410]);
    tap([235, 715]);
    tap([360, 640]);
    events.hide();
    events.show();
    app.update(1);
    tap([485, 715]);
    assert.equal(app.profile.silver, 200);
    for (const y of [410, 640]) {
        tap([360, y]);
        tap([485, 715]);
        tap([485, 715]);
    }
    assert.match(labels(), /升级需 400 两银子，还差 400 两/);
    assert.equal(app.profile.silver, 0);
    assert.equal(data.get(main), data.get(backup));
    tap([360, 1080]);
    tap([360, 1082]);
    assert.match(labels(), /重玩获胜可得 40 两银子/);
    tap([360, 970]);
    const b = app.b;
    assert.equal(b.gate, 1050);
    tap([196, 1214]);
    drag(b.field, 0);
    tap([544, 1214]);
    b.wave = b.level.waves.length - 1;
    b.leaks = b.level.waves.map(() => 0);
    b.plan = [];
    b.mobs.push(enemy(b.road, 500, 4, 0, 45));
    app.update(0.04);
    assert.equal(b.mode, 'win');
    assert.deepEqual(JSON.parse(data.get('ls.trials.1'))[0].reward, {
        first: false,
        base: 30,
        bonus: 10,
        amount: 40,
    });
    tap([360, 887]);
    assert.equal(app.b.gate, 1050);
    assert.equal(app.b.coins, 500);
    assert.equal(app.b.highest, 1);
    assert.equal(rules.gate, 1000);
    assert.equal(app.profile.silver, 40);
    assert.deepEqual(JSON.parse(data.get(main)), app.profile);
});

test('M5-06 second victory unlocks armory, any two distinct buildings earn village once', () => {
    const { updateQuests, claimQuest } = require('../temp/test/Quests.js');
    const p = { ...fresh(), silver: 600, hall: 1 };
    const buy = () => upgrade(p, rules.village, 'armory');
    for (let i = 0; i < 2; i++) {
        const before = structuredClone(p);
        assert.equal(buy(), false);
        assert.deepEqual(p, before);
        const b = new Battle(rules, i);
        b.mode = 'win';
        settleBattle(p, b);
    }
    assert.equal(p.cleared, 2);
    for (const [index, cost] of [100, 400, 1000].entries()) {
        p.silver = cost - 1;
        assert.equal(buy(), false);
        assert.equal(p.silver, cost - 1);
        p.silver++;
        assert.ok(buy());
        assert.equal(p.armory, index + 1);
        assert.equal(p.silver, 0);
        updateQuests(p, rules.quests);
        assert.equal(claimQuest(p, rules.quests, 'village'), index === 0);
    }
    p.silver = 900;
    assert.equal(buy(), false);
    assert.deepEqual([p.armory, p.silver], [3, 900]);
});

test('M5-06 old v5, restart, corrupt armory and locked saves', () => {
    const s = memory();
    const p = {
        ...fresh(),
        cleared: 2,
        unlocked: rules.campaign.slice(0, 3),
        silver: 1600,
        treasury: 2,
        endlessBest: 12,
    };
    s.setItem(main, JSON.stringify(p));
    assert.deepEqual(read(s, rules.campaign), p);
    for (let i = 1; i <= 3; i++) {
        assert.ok(upgrade(p, rules.village, 'armory'));
        assert.ok(save(s, p));
        assert.deepEqual(read(s, rules.campaign), p);
    }
    for (const change of [
        { cleared: 1, unlocked: rules.campaign.slice(0, 2) },
        ...[null, -1, 1.5, 4, '2'].map((armory) => ({ armory })),
    ]) {
        const bad = { ...p, ...change };
        assert.equal(save(s, bad), false);
        s.setItem(main, JSON.stringify(bad));
        assert.deepEqual(read(s, rules.campaign), p);
    }
    const c = structuredClone(rules);
    c.village.armory.perLevel = 0;
    assert.throws(() => validate(c), /village.armory/);
});

test('M5-06 campaign and endless add armory, Zhu and Wall once, boss bypasses shield', () => {
    const { battleRules } = require('../temp/test/Progress.js');
    for (const endless of [false, true]) {
        for (let level = 0; level <= 3; level++) {
            const c = battleRules(rules, { ...fresh(), cleared: 2, hall: 3, armory: level });
            const start = () => new Battle(c, 0, rules.adviserPool.indexOf('zhu-wu'), () => 0, endless);
            const b = start();
            const shield = 200 + 50 * level;
            assert.deepEqual([b.gate, b.shield], [1150, shield]);
            assert.equal(new Battle(c).shield, 50 * level);
            b.mode = 'choice';
            const wall = rules.buffPool.indexOf('wall');
            b.options = [wall];
            assert.ok(b.choose(wall));
            assert.equal(b.shield, shield + 300);
            b.mode = 'fight';
            b.mobs = [enemy(b.road, b.road.length - 0.01, 0, 5000)];
            b.tick(1 / 30);
            assert.deepEqual([b.shield, b.gate], [shield + 230, 1150]);
            b.mobs = [enemy(b.road, b.road.length - 0.01, 4, 5000)];
            b.tick(1 / 30);
            assert.ok(b.bossReached);
            assert.equal(b.mode, 'loss');
            assert.equal(start().shield, shield);
        }
    }
});

test('BAL-02 campaign income and full upgrade budget', () => {
    const { rewardFor } = require('../temp/test/Growth.js');
    const { train } = require('../temp/test/Training.js');
    const p = fresh();
    for (let i = 0; i < 30; i++) {
        const first = rewardFor(rules, p, i).amount;
        assert.equal(first, i < 6 ? 100 + 50 * i : 360 + 10 * (i - 6));
        p.silver += first;
        p.cleared++;
        assert.equal(rewardFor(rules, p, i).amount, first * 0.3);
        if (p.cleared % 6 === 0) assert.equal(p.silver, [1350, 3660, 6330, 9360, 12750][p.cleared / 6 - 1]);
    }
    for (const id of Object.keys(rules.village))
        for (let level = 0; level < 3; level++) assert.ok(upgrade(p, rules.village, id));
    for (const { heroId } of rules.heroes)
        for (const [level, cost] of rules.trainingCosts.entries())
            assert.ok(train(p, rules, { heroId, level, cost }));
    for (const [level, cost] of rules.shockMastery.costs.entries())
        assert.ok(train(p, rules, { heroId: 'lu', level, cost, shock: true }));
    assert.equal(p.silver, 1500);
});
