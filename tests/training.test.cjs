const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, randomStream, validate } = require('../temp/test/Battle.js');
const { initialProgress, read, save } = require('../temp/test/Progress.js');
const { train, trainedHeroes, trainingInfo } = require('../temp/test/Training.js');
const { scene } = require('./scene.cjs');
const { rules, enemy } = require('./fixtures.cjs');

const main = 'ls.progress.5';
const fresh = (silver) => ({ ...initialProgress(rules.campaign), silver });
const offer = (heroId, level) => ({ heroId, level, cost: rules.trainingCosts[level] });

test('M3-02 training definitions validate costs, biography and integer bonuses', () => {
    for (const costs of [null, [50, 100], [0, 100, 150], [0.5, 100, 150], [50, 100, 1000000]]) {
        assert.throws(() => validate({ ...rules, trainingCosts: costs }), /trainingCosts/);
    }
    for (const change of [
        { story: '' },
        { title: 42 },
        { attack: 0 },
        { attack: 1.2 },
        { attack: Infinity },
    ]) {
        const c = structuredClone(rules);
        Object.assign(c.heroes[0].training, change);
        assert.throws(() => validate(c), /lu.*training/);
    }
});

test('M3-02 all seven heroes train individually, no skipping ranks, stale offers or overspend', () => {
    const p = fresh(0);
    const original = structuredClone(rules);
    for (const [index, h] of rules.heroes.entries()) {
        const id = h.heroId;
        const step = [2, 3, 4, 2, 1, 2, 6][index];
        assert.equal(p.training[id], undefined);
        assert.equal(h.unlock, index < 5 ? 'initial' : 'training');
        for (const [level, cost] of [50, 200, 500].entries()) {
            const request = offer(id, level);
            const damage = h.damage + step * level;
            assert.deepEqual(trainingInfo(h, p.training, rules.trainingCosts), {
                level,
                cost,
                damage,
                nextDamage: damage + step,
            });
            p.silver = cost - 1;
            assert.equal(train(p, rules, request), false);
            assert.equal(p.silver, cost - 1);
            p.silver = 500;
            for (const stale of [offer('missing', level), offer(id, level + 1), { ...request, cost: 1 }]) {
                assert.equal(train(p, rules, stale), false);
            }
            assert.ok(train(p, rules, request));
            assert.equal(train(p, rules, request), false);
            assert.equal(p.training[id], level + 1);
            assert.equal(p.silver, 500 - cost);
        }
        const before = structuredClone(p);
        assert.equal(train(p, rules, offer(id, 3)), false);
        assert.deepEqual(p, before);
    }
    assert.deepEqual(
        trainedHeroes(rules, p.training).map((h) => h.damage),
        [54, 75, 110, 43, 28, 38, 168],
    );
    assert.deepEqual(rules, original);
});

test('M3-02 v3 migration is read-only, v4 uses stable IDs, invalid training prefers the backup', () => {
    for (const suffix of ['', '.backup']) {
        const data = new Map();
        const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
        const load = () => read(store, rules.campaign, rules);
        const old = {
            version: 3,
            cleared: 2,
            unlocked: rules.campaign.slice(0, 3),
            sound: false,
            guided: true,
            mergeGuide: 'skipped',
            hall: 2,
            treasury: 1,
            silver: 310,
        };
        const key = 'ls.progress.3' + suffix;
        const raw = JSON.stringify({ ...old, training: { lin: 3 }, level: 5, coins: 450 });
        data.set('ls.progress.3', '{');
        data.set(key, raw);
        const p = load();
        assert.deepEqual(p, { ...old, version: 5, quests: {}, training: {} });
        assert.equal(data.has(main), false);
        assert.ok(train(p, rules, offer('wu-song', 0)));
        assert.ok(save(store, { ...p, level: 5, coins: 1000, slots: [], buffs: [0] }, rules));
        assert.equal(data.get(key), raw);
        assert.deepEqual(JSON.parse(data.get(main)), p);
        const c = validate({ ...rules, recruitPool: rules.recruitPool.slice().reverse() });
        const roster = trainedHeroes(c, load().training);
        assert.equal(roster.find((h) => h.heroId === 'wu-song').damage, 102);
        assert.ok(train(p, rules, offer('lin', 0)));
        assert.ok(save(store, p, c));
        assert.equal(trainedHeroes(c, load().training).find((h) => h.heroId === 'lin').damage, 69);
        for (const training of [
            null,
            undefined,
            [],
            { ghost: 1 },
            { lin: '2' },
            { lin: 0 },
            { lin: 4 },
            { lin: -1 },
            { lin: 1.5 },
            { lin: { level: 1 } },
        ]) {
            const bad = { ...p, training };
            assert.equal(save(store, bad, c), false);
            data.set(main, JSON.stringify(bad));
            assert.deepEqual(load(), p);
            assert.deepEqual(JSON.parse(data.get(main + '.backup')), p);
        }
    }
});

test('M3-02 hiding cancels confirmation, repeated touch and save retry spend once, reopening keeps the story', () => {
    const { app, events, tap, touch, data, labels } = scene({ guided: true, silver: 100 });
    app.home();
    app.render();
    tap([496, 1155]);
    tap([360, 431]);
    assert.match(labels(), /豹子头.*已拥有.*雪夜上梁山.*培养升至 1 级/);
    const buy = [360, 975],
        yes = [485, 745];
    tap(buy);
    touch('down', yes);
    events.hide();
    touch('up', yes);
    events.show();
    tap(yes);
    assert.equal(app.profile.silver, 100);
    assert.doesNotMatch(labels(), /确认培养/);
    tap(buy);
    const set = data.set;
    data.set = () => {
        throw Error('quota');
    };
    touch('down', yes, 1);
    touch('down', yes, 2);
    touch('up', yes, 1);
    touch('up', yes, 2);
    tap(yes);
    assert.match(labels(), /保存失败/);
    assert.equal(app.profile.silver, 50);
    assert.deepEqual(app.profile.training, { lin: 1 });
    data.set = set;
    tap([360, 57]);
    assert.doesNotMatch(labels(), /保存失败/);
    assert.match(labels(), /豹子头.*雪夜上梁山.*还差 150 两/);
    tap(buy);
    tap(yes);
    assert.equal(app.profile.silver, 50);
    const p = read({ getItem: (k) => data.get(k) }, rules.campaign, rules);
    assert.deepEqual(p, app.profile);
    const next = scene(p);
    next.app.home();
    next.app.render();
    next.tap([496, 1155]);
    next.tap([360, 431]);
    assert.match(next.labels(), /豹子头.*攻击 69/);
});

test('M3-02 identical seeds retain all five recruits, caps and level-one starts across stages', () => {
    const all = Object.fromEntries(rules.recruitPool.map((id) => [id, 3]));
    const trained = { ...rules, heroes: trainedHeroes(rules, all) };
    const seen = new Set();
    assert.deepEqual(
        trained.heroes.map((h) => h.weight),
        [1, 1, 1, 1, 1],
    );
    for (const stage of rules.stages.keys())
        for (let seed = 1; seed <= 20; seed++) {
            const a = new Battle(rules, stage, 0, randomStream(seed));
            const b = new Battle(trained, stage, 0, randomStream(seed));
            for (let i = 0; i < 5; i++) {
                assert.ok(a.recruit() && b.recruit());
                seen.add(b.slots[b.field + i].kind);
                assert.equal(b.slots[b.field + i].level, 1);
            }
            assert.deepEqual(a.slots, b.slots);
            assert.equal(b.coins, 0);
            assert.equal(b.c.cap, 5);
        }
    assert.equal(seen.size, 5);
});

test('M3-02 training precedes merge and adviser multipliers, actual defeat retry never stacks', () => {
    const { app, tap, drag, labels } = scene({ cleared: 3, guided: true, training: { lin: 3 }, hall: 1 });
    for (const stage of [0, 1, 2, 0]) {
        app.stage = stage;
        app.adviser = 1;
        app.newGame(1);
        app.render();
        const b = app.b;
        assert.equal(b.c.heroes[1].damage, 75);
        assert.equal(b.gate, 1050);
        assert.equal(b.coins, 500);
        for (let i = 0; i < 2; i++) {
            tap([196, 1214]);
            assert.equal(b.slots[b.field].kind, 1);
            drag(b.field, 0);
        }
        assert.equal(b.slots[0].level, 2);
        tap([544, 1214]);
        b.plan = [];
        const mob = { ...enemy(b.road, 500, 1, 1000), x: b.stand(0).x + 100, y: b.stand(0).y };
        b.mobs = [mob];
        app.update(1 / 30);
        assert.equal(1000 - mob.hp, Math.floor(75 * 2.2 * 1.1) - 9);
        b.mobs = [enemy(b.road, b.road.length - 0.1, 4, 5000)];
        app.update(0.05);
        assert.equal(b.mode, 'loss');
        assert.match(labels(), /寨门失守/);
        tap([360, 819]);
        assert.notEqual(app.b, b);
        assert.equal(app.b.highest, 1);
        assert.equal(app.b.c.heroes[1].damage, 75);
        assert.equal(app.b.gate, 1050);
        assert.equal(app.b.coins, 500);
        assert.equal(rules.heroes[1].damage, 66);
    }
});

test('M5-07 shock mastery validates config, prerequisites, exact price, stale offers and cap', () => {
    for (const patch of [{ costs: [1] }, { costs: [0, 1] }, { radiusPerLevel: -1 }]) {
        assert.throws(
            () => validate({ ...rules, shockMastery: { ...rules.shockMastery, ...patch } }),
            /shockMastery/,
        );
    }
    const p = { ...fresh(1500), training: { lu: 2 } };
    const buy = (level, cost, heroId = 'lu') => train(p, rules, { shock: true, level, cost, heroId });
    assert.equal(buy(0, 500), false);
    p.training.lu = 3;
    assert.equal(buy(0, 500, 'lin'), false);
    for (const [i, price] of [500, 1000].entries()) {
        p.silver = price - 1;
        assert.equal(buy(i, price), false);
        assert.equal(p.silver, price - 1);
        p.silver = price;
        assert.equal(buy(i, price - 1), false);
        assert.ok(buy(i, price));
        assert.equal(p.silver, 0);
        p.silver = 999;
        assert.equal(buy(i, price), false);
        assert.equal(p.shockLevel, i + 1);
    }
    assert.equal(buy(2, 300), false);
    assert.equal(p.silver, 999);
    assert.deepEqual(p.training, { lu: 3 });
});

test('M5-07 legacy v5 keeps wallet and progress, invalid mastery falls back to backup', () => {
    const old = require('../docs/v13/m4-06/legacy.json').progress;
    const data = new Map([[main, JSON.stringify(old)]]);
    const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
    const load = () => read(store, rules.campaign, rules, rules.quests);
    assert.deepEqual(load(), { ...old, unlocked: rules.campaign.slice(0, 7) });
    const p = {
        ...old,
        unlocked: rules.campaign.slice(0, 7),
        training: { ...old.training, lu: 3 },
        shockLevel: 2,
        silver: 490,
    };
    assert.ok(save(store, p, rules, rules.quests));
    assert.deepEqual(load(), p);
    for (const patch of [
        { training: { lu: 2 } },
        ...[null, -1, 1.5, 3, '2'].map((shockLevel) => ({ shockLevel })),
    ]) {
        const bad = { ...p, ...patch, silver: 888 };
        assert.equal(save(store, bad, rules, rules.quests), false);
        data.set(main, JSON.stringify(bad));
        assert.deepEqual(load(), p);
    }
});

test('M5-07 shock hits through the exact radius, keeps reach and slow, and follows the active roster', () => {
    const { battleRules } = require('../temp/test/Progress.js');
    const { Trial } = require('../temp/test/Trial.js');
    for (const endless of [false, true])
        for (const shockLevel of [0, 1, 2]) {
            const p = { ...fresh(0), training: { lu: 3, 'shi-jin': 1 }, shockLevel };
            const c = battleRules(rules, p);
            const b = new Battle(c, 0, 0, randomStream(1), endless);
            const radius = 155 + 5 * shockLevel;
            const h = c.heroes[0];
            assert.deepEqual([h.radius, h.reach, h.damage, h.limit], [radius, 167, 54, 6]);
            const origin = b.stand(0);
            b.mobs = [-70, radius - 70, radius - 69].map((x, i) => ({
                ...enemy(b.road, 500, 0, 1000, i + 1),
                x: origin.x + x,
                y: origin.y,
            }));
            b.attack(0, { kind: 0, level: 1, cd: 0 }, 0);
            assert.deepEqual(
                b.mobs.map((m) => m.left),
                [1.6, 1.6, 0],
            );
            assert.equal(new Trial(b, 1).summary().shockLevel ?? 0, shockLevel);
            const swapped = battleRules(rules, { ...p, swap: { incoming: 'shi-jin', outgoing: 'lu' } });
            assert.deepEqual(swapped.heroes, battleRules(rules, p).heroes);
            assert.equal(battleRules(rules, p).heroes[0].radius, radius);
            assert.equal(rules.heroes[0].radius, 155);
        }
});
