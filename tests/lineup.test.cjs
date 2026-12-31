const test = require('node:test');
const assert = require('node:assert/strict');
const { rules, enemy, levelPoint, adviserPoint } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const { Battle, validate } = require('../temp/test/Battle.js');
const { battleRules, read, save } = require('../temp/test/Progress.js');
const { train } = require('../temp/test/Training.js');
const { openings } = require('../tools/compare-lineups.cjs');

const incoming = 'shi-jin';
const swap = (outgoing) => ({ incoming, outgoing });
const old = (name) => structuredClone(require('../docs/v13/m4-03/' + name + '.json').progress);
const profile = (outgoing) => ({ ...old('fresh'), training: { [incoming]: 1 }, swap: swap(outgoing) });
const main = 'ls.progress.5';

test('M4-04 reject a sixth default, duplicate, wrong unlock, unequal weights and invalid fast attacks', () => {
    for (const change of [
        (c) => c.recruitPool.push(incoming),
        (c) => (c.recruitPool[0] = 'li'),
        (c) => (c.heroes[5].unlock = 'initial'),
        (c) => (c.heroes[0].unlock = 'unknown'),
        (c) => (c.heroes[5].heroId = 'lin'),
        (c) => (c.heroes[5].weight = 2),
        (c) => (c.heroes[2].weight = 0),
        (c) => (c.heroes[5].priority = 'gate'),
        (c) => (c.heroes[5].melee = false),
        (c) => (c.heroes[5].limit = 2),
        (c) => (c.heroes[5].interval = 0),
    ]) {
        const c = structuredClone(rules);
        change(c);
        assert.throws(() => validate(c));
    }
});

for (const name of ['fresh', 'legacy'])
    test('M4-04 ' + name + ' six clears, stable IDs, corrupted swap and backup recovery', () => {
        const p = { ...old(name), unlocked: rules.campaign.slice(0, 7) },
            data = new Map([[main, JSON.stringify(p)]]);
        const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
        const load = (c = rules) => read(store, c.campaign, c, c.quests);
        assert.deepEqual(load(), p);
        assert.deepEqual(battleRules(rules, load()).recruitPool, rules.recruitPool);
        const locked = { ...p, swap: swap('lin') };
        assert.equal(save(store, locked, rules, rules.quests), false);
        data.set(main, JSON.stringify(locked));
        assert.deepEqual(load(), p);
        assert.deepEqual(battleRules(rules, locked).recruitPool, rules.recruitPool);
        const offer = { heroId: incoming, level: 0, cost: 50 };
        assert.ok(train(p, rules, offer));
        assert.ok(!train(p, rules, offer));
        assert.deepEqual(battleRules(rules, p).recruitPool, [...rules.recruitPool, incoming]);
        assert.ok(save(store, p, rules, rules.quests));
        for (const bad of [
            null,
            [],
            [incoming, 'lu'],
            {},
            swap('unknown'),
            swap(incoming),
            { incoming: 'lu', outgoing: 'li' },
            { incoming: 'ghost', outgoing: 'lin' },
        ]) {
            const broken = { ...p, swap: bad, silver: p.silver + 1 };
            assert.equal(save(store, broken, rules, rules.quests), false);
            data.set(main, JSON.stringify(broken));
            assert.deepEqual(load(), { ...p, silver: p.silver + 1 });
        }
        p.swap = swap('lin');
        assert.ok(save(store, p, rules, rules.quests));
        assert.equal(data.get(main), data.get(main + '.backup'));
        for (const text of ['{', JSON.stringify({ ...p, training: { [incoming]: 4 } })]) {
            data.set(main, text);
            assert.deepEqual(load(), p);
        }
        const reversed = validate({
            ...rules,
            heroes: rules.heroes.slice().reverse(),
            recruitPool: rules.recruitPool.slice().reverse(),
        });
        assert.deepEqual(load(reversed), p);
        assert.deepEqual(battleRules(reversed, load(reversed)).recruitPool, [
            ...reversed.recruitPool,
            incoming,
        ]);
    });

test('M4-04 equal intervals, repeated draws and one RNG call per purchase for each lineup across all stages', () => {
    for (const id of [null, ...rules.recruitPool]) {
        const p = id ? profile(id) : old('legacy');
        const c = battleRules(rules, p);
        const expected = id ? [...rules.recruitPool, incoming] : rules.recruitPool;
        assert.deepEqual(
            c.heroes.map((h) => h.heroId),
            expected,
        );
        for (const stage of c.stages.keys()) {
            for (const offset of [0, 0.5, 0.99999999]) {
                let calls = 0;
                const b = new Battle(c, stage, 0, () => (calls++ + offset) / expected.length);
                for (let i = 0; i < 5; i++) {
                    assert.ok(b.recruit());
                    const u = b.slots[b.field + i];
                    assert.equal(b.c.heroes[u.kind].heroId, expected[i]);
                    assert.equal(u.level, 1);
                }
                assert.equal(b.firstPair, -1);
                assert.equal(b.recruit(), false);
                assert.equal(calls, 5);
            }
        }
        if (!id)
            assert.deepEqual(openings(c), {
                runs: 3125,
                paired: 3005,
                firstMergeByDraw: { 2: 625, 3: 1000, 4: 900, 5: 480 },
                sixthAttempts: 600,
                sixthMerged: 600,
            });
    }
});

test('M4-04/M4-17 Shi Jin receives melee and single bonuses independently', () => {
    for (const id of rules.recruitPool) {
        const c = battleRules(rules, profile(id));
        const b = new Battle(c);
        const shi = rules.recruitPool.indexOf(id);
        for (let i = 0; i < 5; i++) {
            b.rng = () => ((i === shi ? 5 : i) + 0.5) / 6;
            assert.ok(b.recruit());
            b.move(b.field, i);
            b.slots[i].cd = i === shi ? 0 : 10;
        }
        const active = !['lu', 'wu-song'].includes(id);
        assert.equal(b.hasBond('lu-wu'), active);
        if (active) {
            b.move(2, b.field);
            assert.equal(b.hasBond('lu-wu'), false);
            b.move(b.field, 2);
            b.slots[6] = { ...b.slots[0], id: 66 };
            assert.equal(b.hasBond('lu-wu'), true);
        }
        b.start();
        b.plan = [];
        const origin = b.stand(shi);
        const near = { ...enemy(b.road, 300, 0, 500), x: origin.x + 80, y: origin.y };
        const far = { ...enemy(b.road, 500, 0, 500, 2), x: origin.x + 100, y: origin.y };
        b.mobs = [far, near];
        b.tick(1 / 30);
        const single = !['wu-song', 'hua'].includes(id);
        assert.equal(b.hasBond('wu-hua'), single);
        const bonus = (active ? 0.15 : 0) + (single ? 0.03 : 0);
        assert.equal(500 - near.hp, Math.floor(34 * (1 + bonus)));
        assert.equal(far.hp, 500);
        assert.equal(b.hasBond('shi-lu'), id !== 'lu');
        assert.equal(b.slots[shi].cd, 0.4 / (id === 'lu' ? 1 : 1.05));
        b.slots[shi].cd = 0;
        Object.assign(near, { x: origin.x + 80, y: origin.y });
        b.buffs.push(c.buffs.findIndex((h) => h.effect === 'melee'));
        const before = near.hp;
        b.tick(1 / 30);
        assert.equal(before - near.hp, Math.floor(34 * (1.25 + bonus)));
    }
});

test('JYT-05 hall lists ownership without a formation action', () => {
    const { app, tap, labels } = scene(old('legacy'));
    app.home();
    app.render();
    tap([496, 1155]);
    tap([545, 184]);
    assert.equal(app.page, 'heroes');
    assert.doesNotMatch(labels(), /招募即入召唤池/);
    assert.doesNotMatch(labels(), /出战阵容|换人/);
});

test('JYT-02 malformed, duplicate, incomplete, unknown or unowned lineups never overwrite either copy', () => {
    const p = profile('lin');
    delete p.swap;
    p.lineup = ['lu', incoming, 'wu-song', 'hua', 'li'];
    const data = new Map();
    const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
    assert.ok(save(store, p, rules, rules.quests));
    const original = new Map(data);
    const load = () => read(store, rules.campaign, rules, rules.quests);
    for (const lineup of [
        null,
        {},
        'lu',
        [],
        p.lineup.slice(1),
        [...p.lineup, 'lin'],
        [, 'lin', 'li', 'hua', 'lu'],
        ...[qin, 'ghost', 'lu', null, 1].map((id) => [id, ...rules.recruitPool.slice(0, 3), 'li']),
    ]) {
        const broken = { ...p, lineup, silver: p.silver + 1 };
        assert.equal(save(store, broken, rules, rules.quests), false);
        assert.deepEqual(data, original);
        data.set(main, JSON.stringify(broken));
        assert.deepEqual(load().lineup, p.lineup);
        assert.equal(load().silver, broken.silver);
        data.set(main, original.get(main));
    }
    data.set(main, JSON.stringify({ ...p, training: {} }));
    assert.deepEqual(battleRules(rules, load()).recruitPool, rules.recruitPool);
    data.set(main, '{');
    assert.deepEqual(load().lineup, p.lineup);
});

test('JYT-02 all 21 five-hero combinations round trip with slot order, training and field bonds', () => {
    const ids = rules.heroes.map((h) => h.heroId);
    const p = { ...old('fresh'), training: { [qin]: 2, [incoming]: 3, lu: 3 }, shockLevel: 2 };
    const data = new Map(),
        store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
    let count = 0;
    for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++) {
            const lineup = ids.filter((_, k) => k !== i && k !== j).reverse();
            assert.ok(save(store, { ...p, lineup }, rules, rules.quests));
            const restored = read(store, rules.campaign, rules, rules.quests);
            assert.deepEqual(restored.lineup, lineup);
            const c = battleRules(rules, restored);
            assert.deepEqual(c.recruitPool, ids);
            const b = new Battle(c);
            for (const [index, id] of lineup.entries()) {
                b.rng = () => (ids.indexOf(id) + 0.5) / ids.length;
                assert.ok(b.recruit());
                b.move(b.field, index);
                const hero = c.heroes[b.slots[index].kind];
                assert.equal(hero.heroId, id);
                assert.equal(hero.trainingLevel, p.training[id] ?? 0);
                if (id === 'lu') assert.equal(hero.shockLevel, 2);
            }
            for (const bond of c.bonds)
                assert.equal(
                    b.hasBond(bond.id),
                    bond.members.every((id) => lineup.includes(id)),
                );
            count++;
        }
    assert.equal(count, 21);
});

test('M4-04 switch stages, same-name same-rank merges and defeat retry start with the same trained six', () => {
    const p = profile('lin');
    const { app, tap, drag, labels } = scene(p);
    app.home();
    app.render();
    tap([360, 1082]);
    tap(levelPoint(2));
    tap(levelPoint(5));
    tap([360, 970]);
    const b = app.b;
    b.rng = () => 0.95;
    for (let i = 0; i < 3; i++) tap([196, 1214]);
    drag(b.field, 0);
    drag(b.field + 1, 0);
    assert.match(labels(), /史进  升至 2 级/);
    assert.equal(b.result(b.field + 2, 0), 'swap');
    b.rng = () => 0.5;
    tap([196, 1214]);
    assert.equal(b.result(b.field, b.field + 2), 'swap');
    tap([544, 1214]);
    b.plan = [];
    b.mobs = [enemy(b.road, b.road.length - 0.1, 4, 5000)];
    app.update(0.05);
    assert.equal(b.mode, 'loss');
    tap([360, 819]);
    assert.notEqual(app.b, b);
    assert.equal(app.b.stage, 5);
    assert.equal(app.b.coins, 500);
    assert.ok(app.b.slots.every((u) => !u));
    assert.deepEqual(app.b.c.recruitPool, b.c.recruitPool);
    assert.equal(app.b.c.heroes[5].damage, 34);
    assert.equal(app.b.c.heroes[5].heroId, incoming);
});

test('M4-04 Shi Jin attacks every 12 simulation steps with a continuous target', () => {
    const b = new Battle(battleRules(rules, profile('lin')), 0, 0, () => 0.95);
    b.recruit();
    b.move(b.field, 0);
    b.start();
    b.plan = [];
    const frames = [];
    let frame = 0;
    b.onAttack = () => frames.push(frame);
    for (frame = 1; frame <= 61; frame++) {
        b.mobs = [{ ...enemy(b.road, 400, 0, 1000), x: b.stand(0).x + 70, y: b.stand(0).y }];
        b.tick(1 / 30);
    }
    assert.deepEqual(frames, [1, 13, 25, 37, 49, 61]);
});

const qin = 'qin-ming';
test('M4-14 rejects duplicate or missing reserves, extra hits and elite bonuses', () => {
    for (const change of [
        (c) => (c.reservePool[1] = incoming),
        (c) => c.reservePool.pop(),
        (c) => (c.heroes[6].bonus = 2),
        (c) => (c.heroes[6].limit = 2),
        (c) => (c.heroes[6].priority = 'gate'),
    ]) {
        const c = structuredClone(rules);
        change(c);
        assert.throws(() => validate(c));
    }
});

test('JYT-05 old Shi Jin save adds Qin Ming directly without losing training', () => {
    const p = structuredClone(require('../docs/v13/m4-11/lineup-fresh.json').selected);
    const { app, tap, data } = scene(p);
    app.home();
    app.render();
    tap([496, 1155]);
    tap([360, 983]);
    tap([360, 975]);
    tap([485, 745]);
    const c = battleRules(rules, JSON.parse(data.get(main)));
    assert.deepEqual(c.recruitPool, [...rules.recruitPool, incoming, qin]);
    assert.deepEqual(
        c.heroes.slice(5).map((h) => h.trainingLevel),
        [3, 1],
    );
});

test('M4-14 Qin Ming retains equal odds with six heroes and merges only at equal rank and identity', () => {
    for (const outgoing of rules.recruitPool) {
        const p = { ...old('legacy'), swap: { incoming: qin, outgoing } };
        assert.deepEqual(battleRules(rules, p).recruitPool, rules.recruitPool);
        p.training[qin] = 3;
        const c = battleRules(rules, p);
        assert.deepEqual(c.recruitPool, [...rules.recruitPool, qin]);
        const kind = c.recruitPool.indexOf(qin);
        const b = new Battle(c, 0, 0, () => (kind + 0.5) / 6);
        for (let i = 0; i < 3; i++) assert.ok(b.recruit());
        assert.equal(b.slots[b.field].kind, kind);
        b.move(b.field, 0);
        assert.equal(b.move(b.field + 1, 0), 'merge');
        assert.equal(b.result(b.field + 2, 0), 'swap');
        b.rng = () => (((kind + 1) % 6) + 0.5) / 6;
        assert.ok(b.recruit());
        assert.equal(b.result(b.field, b.field + 2), 'swap');
        assert.equal(c.heroes[kind].damage, 168);
    }
});

test('M4-14 Qin Ming strikes only the nearest target every 54 steps, including melee bond damage', () => {
    for (const outgoing of ['lu', 'lin']) {
        const c = battleRules(rules, {
            ...old('fresh'),
            training: { [qin]: 1 },
            swap: { incoming: qin, outgoing },
        });
        const b = new Battle(c);
        const kind = rules.recruitPool.indexOf(outgoing);
        for (const i of [0, 1, 2]) {
            b.rng = () => ((i === kind ? 5 : i) + 0.5) / 6;
            b.recruit();
            b.move(b.field, i);
            b.slots[i].cd = i === kind ? 0 : 10;
        }
        b.start();
        b.plan = [];
        const origin = b.stand(kind);
        const frames = [];
        for (let frame = 1; frame <= 109; frame++) {
            const near = { ...enemy(b.road, 300, 0, 500), x: origin.x + 80, y: origin.y };
            const far = { ...enemy(b.road, 500, 0, 500, 2), x: origin.x + 100, y: origin.y };
            b.mobs = [far, near];
            b.tick(1 / 30);
            assert.equal(far.hp, 500);
            if (near.hp < 500) {
                frames.push(frame);
                assert.equal(500 - near.hp, outgoing === 'lu' ? 156 : 179);
            }
        }
        assert.deepEqual(frames, [1, 55, 109]);
    }
});

test('JYT-03 level selection has no formation hit area and starts the saved party with the chosen adviser', () => {
    const lineup = ['lu', incoming, qin, 'hua', 'li'];
    const current = { ...old('fresh'), training: { [incoming]: 3, [qin]: 1 }, lineup };
    for (const [p, expected] of [
        [{}, rules.recruitPool],
        [profile('lin'), [...rules.recruitPool, incoming]],
        [current, [...rules.recruitPool, incoming, qin]],
    ]) {
        const { app, tap, labels } = scene(p);
        app.home();
        app.render();
        tap([360, 1018]);
        assert.doesNotMatch(labels(), /招募阵容|出战阵容|史进替换/);
        assert.ok(
            !app.hits.some(
                ({ x, y, w, h }) => Math.abs(x - 494) < 125 + w / 2 && Math.abs(y - 739) < 28.5 + h / 2,
            ),
        );
        tap([494, 739]);
        assert.equal(app.page, 'levels');
        tap(adviserPoint(1));
        assert.equal(app.adviser, 1);
        tap([360, 970]);
        assert.equal(app.page, 'battle');
        assert.deepEqual(app.b.c.recruitPool, expected);
        assert.deepEqual(
            app.b.c.heroes.map((hero) => hero.heroId),
            expected,
        );
        assert.equal(app.b.adviser, 1);
    }
});

test('JYT-04 each paid draw uses one independent seventh of the owned pool, including repeats on the field', () => {
    const lineup = ['qin-ming', 'li', 'lu', 'shi-jin', 'lin'];
    const c = battleRules(rules, { ...old('fresh'), training: { 'shi-jin': 3, 'qin-ming': 2 }, lineup });
    for (const [i, id] of [...rules.recruitPool, incoming, qin].entries()) {
        const rolls = [i / 7, (i + 1) / 7 - Number.EPSILON, (i + 0.5) / 7];
        const b = new Battle(c, 0, 0, () => rolls.shift());
        for (let j = 0; j < 3; j++) {
            assert.ok(b.recruit());
            assert.equal(b.coins, 500 - 100 * (j + 1));
            assert.equal(rolls.length, 2 - j);
            assert.equal(b.move(b.field, j), 'move');
            assert.equal(b.c.heroes[b.slots[j].kind].heroId, id);
            assert.equal(b.slots[j].level, 1);
        }
        assert.equal(b.move(0, 1), 'merge');
        assert.equal(b.slots[1].level, 2);
        assert.equal(b.result(2, 1), 'swap');
        assert.equal(b.recruits, 3);
    }
});

test('JYT-05 endless draws every owned hero even with a legacy formation', () => {
    const { app, tap } = scene({
        guided: true,
        cleared: 6,
        training: { [incoming]: 1, [qin]: 2 },
        lineup: rules.recruitPool,
    });
    app.home();
    app.render();
    tap([609, 913]);
    app.render();
    tap([360, 970]);
    const b = app.b;
    assert.ok(b.endless);
    assert.deepEqual(b.c.recruitPool, [...rules.recruitPool, incoming, qin]);
    for (const i of [5, 6]) {
        b.rng = () => (i + 0.5) / 7;
        tap([196, 1214]);
        assert.equal(b.slots[b.field + i - 5].kind, i);
    }
});
