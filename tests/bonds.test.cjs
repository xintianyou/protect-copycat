const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, validate } = require('../temp/test/Battle.js');
const { battleRules } = require('../temp/test/Progress.js');
const { rules, enemy } = require('./fixtures.cjs');
const { compare } = require('../tools/compare-bonds.cjs');

const state = (b) => [b.hasBond('lu-wu'), b.hasBond('lin-hua')];
const both = [true, true];
function deploy(b, id, slot) {
    const kind = b.c.recruitPool.indexOf(id);
    assert.notEqual(kind, -1);
    b.rng = () => (kind + 0.5) / b.c.recruitPool.length;
    const from = b.slots.indexOf(null, b.field);
    assert.ok(b.recruit());
    assert.equal(b.move(from, slot), 'move');
}

test('M4-05 reject malformed bonds, invalid scopes and incorrect attack tags', () => {
    for (const mutate of [
        (c) => delete c.bonds,
        (c) => c.bonds.splice(0),
        (c) => (c.bonds[1].id = 'lu-wu'),
        (c) => (c.bonds[1].name = ' '),
        (c) => (c.bonds[1].members = ['lin', 'lin']),
        (c) => (c.bonds[1].members = ['lin', 'missing']),
        (c) => c.bonds[1].members.pop(),
        (c) => (c.bonds[1].scope = 'team'),
        (c) => (c.bonds[1].target = 'other'),
        (c) => (c.bonds[1].bonus = 0),
        (c) => (c.bonds[1].bonus = Infinity),
        (c) => (c.heroes[1].melee = true),
        (c) => delete c.heroes[3].melee,
    ]) {
        const c = structuredClone(rules);
        mutate(c);
        assert.throws(() => validate(c), /羁绊|角色/);
    }
});

test('M4-05 IDs survive reordered heroes and bonds, field swaps and merges into or out of reserve', () => {
    const c = structuredClone(rules);
    c.heroes.reverse();
    c.recruitPool.reverse();
    c.bonds.reverse();
    const b = new Battle(validate(c));
    for (const [i, id] of ['lin', 'lu', 'wu-song', 'lin', 'hua'].entries()) deploy(b, id, i);
    assert.deepEqual(state(b), both);
    assert.equal(b.hasBond('unknown'), false);
    assert.ok(b.start());
    assert.equal(b.move(0, 1), 'swap');
    assert.deepEqual(state(b), both);
    assert.equal(b.move(3, b.field), 'move');
    assert.deepEqual(state(b), both);
    assert.equal(b.move(1, b.field), 'merge');
    assert.equal(b.slots[b.field].level, 2);
    assert.deepEqual(state(b), [true, false]);
    assert.equal(b.move(b.field, 2), 'swap');
    assert.deepEqual(state(b), [false, true]);
    assert.equal(b.move(b.field, 3), 'move');
    assert.deepEqual(state(b), both);
    b.coins = c.price;
    deploy(b, 'hua', 5);
    assert.equal(b.move(4, 5), 'merge');
    assert.deepEqual(state(b), both);
    assert.equal(b.move(5, b.field), 'move');
    assert.deepEqual(state(b), [true, false]);
    assert.ok(b.dismiss(b.field));
    assert.deepEqual(state(b), [true, false]);
});

test('M4-05 only pairs with missing members are disabled in each saved lineup, Shi Jin cannot substitute for an original member', () => {
    for (const outgoing of rules.recruitPool) {
        const c = battleRules(rules, {
            hall: 0,
            training: { 'shi-jin': 1 },
            swap: { incoming: 'shi-jin', outgoing },
        });
        const b = new Battle(c);
        c.recruitPool.filter((id) => id !== outgoing).forEach((id, i) => deploy(b, id, i));
        assert.deepEqual(state(b), [
            !['lu', 'wu-song'].includes(outgoing),
            !['lin', 'hua'].includes(outgoing),
        ]);
        assert.equal(b.hasBond('li-lu'), !['li', 'lu'].includes(outgoing));
    }
});

// Only one attacker is off cooldown. Read real HP deltas, including a second armored pierce target.
function damage(
    id,
    {
        adviser = 0,
        fury = false,
        training = {},
        level = 1,
        duplicate = false,
        bonds = rules.bonds,
        off = false,
        area = false,
        single = false,
        withdraw,
        extra,
    } = {},
) {
    const c = battleRules({ ...rules, bonds }, { hall: 0, training });
    if (!single) c.bonds = c.bonds.filter((bond) => bond.id !== 'wu-hua');
    if (!area) c.bonds = c.bonds.filter((bond) => bond.id !== 'li-lu');
    const b = new Battle(c, 0, adviser);
    const team = ['lu', 'wu-song', 'lin', 'hua'];
    team.push(duplicate ? 'lin' : 'li');
    team.forEach((hero, i) => deploy(b, hero, i));
    if (extra) {
        b.coins = c.price;
        deploy(b, extra, team.length);
    }
    if (withdraw) assert.equal(b.move(team.indexOf(withdraw), b.field), 'move');
    const slot = team.indexOf(id);
    if (off) b.move(team.indexOf(id === 'lin' ? 'hua' : 'lin'), b.field);
    if (fury) b.buffs.push(c.buffs.findIndex((v) => v.id === 'fury'));
    b.slots[slot].level = level;
    for (const [i, u] of b.slots.entries()) if (u && i !== slot) u.cd = 5;
    assert.ok(b.start());
    b.plan = [];
    const pos = b.stand(slot);
    const mobs = [0, 1].map((kind) => ({
        ...enemy(b.road, 500 - kind * 60, kind, 1000, kind + 1),
        x: pos.x + 70 + kind * 40,
        y: pos.y,
    }));
    if (area) mobs.push({ ...enemy(b.road, 200, 0, 1000, 3), x: pos.x + 230, y: pos.y });
    b.mobs = mobs;
    b.onAttack = (_, target) => assert.equal(target, mobs[0]);
    b.tick(1 / 30);
    return mobs.map((m) => 1000 - m.hp);
}

test('M4-05 single ranged bonus on both pierce hits and one arrow, never on melee or M1', () => {
    assert.deepEqual(damage('lin', { off: true }), [66, 57]);
    assert.deepEqual(damage('lin'), [67, 58]);
    assert.deepEqual(damage('lin', { duplicate: true }), [67, 58]);
    assert.deepEqual(damage('hua', { off: true }), [37, 0]);
    assert.deepEqual(damage('hua', { duplicate: true }), [38, 0]);
    assert.deepEqual(damage('lin', { adviser: null }), [66, 57]);
    assert.equal(damage('lu', { adviser: null })[0], 48);
    for (const [id, expected] of [
        ['lu', 55],
        ['wu-song', 112],
        ['li', 28],
    ]) {
        assert.equal(damage(id)[0], expected);
        assert.equal(damage(id, { off: true })[0], expected);
    }
});

test('M4-05 additive adviser and melee buff, training and merge before one floor, armor afterwards', () => {
    const opts = { adviser: 1, fury: true };
    assert.deepEqual(damage('lin', opts), [74, 65]);
    assert.deepEqual(damage('hua', opts), [41, 0]);
    assert.deepEqual(damage('lin', { ...opts, training: { lin: 1 }, level: 2 }), [171, 162]);
    assert.equal(damage('lu', opts)[0], 72);
    assert.equal(damage('wu-song', opts)[0], 147);
    assert.equal(damage('li', opts)[0], 37);
    assert.deepEqual(damage('lin', { fury: true }), [67, 58]);
});

test('M4-05 paired runs isolate the bonus and reproduce both losses and recoveries by changing positions', () => {
    const before = structuredClone(rules);
    const report = compare([1126909559, 2563011911], true);
    assert.deepEqual(rules, before);
    assert.equal(report.runs, 384);
    assert.deepEqual(
        report.losses.map((r) => [r.after.row.stage, r.after.hits.at(-1).remaining, r.alternate.result]),
        [
            ['zhu-manor', 60, 'win'],
            ['chained-cavalry', 134, 'win'],
        ],
    );
    for (const { before, after, alternate } of report.losses) {
        assert.equal(before.row.buffs, after.row.buffs);
        assert.equal(after.row.buffs, alternate.buffs);
        assert.equal(after.row.opening, alternate.opening);
        assert.ok(after.row.bossReached);
    }
});

test('M4-06 last Lu controls two bonds across swaps, field and reserve merges and dismissal', () => {
    const c = structuredClone(rules);
    c.bonds.reverse();
    c.recruitPool.reverse();
    const b = new Battle(validate(c));
    const check = (melee, area) => assert.deepEqual([...state(b), b.hasBond('li-lu')], [melee, true, area]);
    ['lin', 'li', 'lu', 'wu-song', 'hua'].forEach((id, i) => deploy(b, id, i));
    assert.ok(b.start());
    check(true, true);
    b.coins = 2 * c.price;
    deploy(b, 'lu', 5);
    assert.equal(b.move(5, b.field), 'move');
    check(true, true);
    assert.equal(b.move(2, b.field), 'merge');
    check(false, false);
    assert.equal(b.move(b.field, 1), 'swap');
    check(true, false);
    assert.equal(b.move(b.field, 2), 'move');
    check(true, true);
    assert.equal(b.move(1, 3), 'swap');
    check(true, true);
    deploy(b, 'li', 5);
    assert.equal(b.move(2, 5), 'merge');
    check(true, true);
    assert.equal(b.move(3, b.field), 'move');
    assert.ok(b.dismiss(b.field));
    check(false, false);
});

test('M4-06 main, armored secondary and outside HP deltas for shock and axes with shared members', () => {
    for (const [id, base, solo, combined] of [
        ['lu', 48, 50, 57],
        ['li', 25, 26, 30],
    ]) {
        const hits = (n) => [n, n - 9, 0];
        const attack = (opts) => damage(id, { area: true, ...opts });
        assert.deepEqual(attack({ adviser: null }), hits(base));
        assert.deepEqual(attack({ withdraw: 'wu-song' }), hits(solo));
        assert.deepEqual(attack(), hits(combined));
        for (const extra of ['lu', 'li']) assert.deepEqual(attack({ extra }), hits(combined));
    }
    assert.deepEqual(damage('li', { area: true, withdraw: 'lu' }), [25, 16, 0]);
    assert.deepEqual(damage('lu', { area: true, withdraw: 'li' }), [55, 46, 0]);
    assert.deepEqual(damage('lin', { area: true }), [67, 58, 67]);
    assert.deepEqual(damage('hua', { area: true }), [38, 0, 0]);
    assert.deepEqual(damage('wu-song', { area: true }), [112, 0, 0]);
});

test('M4-06 area, melee, adviser and fury add before rounding and armor', () => {
    const opts = { area: true, adviser: 1, fury: true };
    assert.deepEqual(damage('lu', opts), [74, 65, 0]);
    assert.deepEqual(damage('li', opts), [38, 29, 0]);
    assert.deepEqual(damage('lu', { ...opts, level: 2, training: { lu: 1 } }), [170, 161, 0]);
    assert.deepEqual(damage('li', { ...opts, level: 2, training: { li: 1 } }), [88, 79, 0]);
});

test('M4-06 paired boss interceptions preserve the effect of deployment with all three bonds', () => {
    const original = structuredClone(rules);
    const report = compare([50]);
    assert.deepEqual(rules, original);
    assert.equal(report.runs, 192);
    assert.equal(report.bond.id, 'li-lu');
    const [off, on] = [0, report.bond.bonus].map(
        (n) => report.cavalry.samples.find((s) => s.bonus === n).layouts,
    );
    assert.deepEqual([off[0].killedAt, on[0].killedAt], [326.5, 323.167]);
    assert.deepEqual([off[1].remaining, on[1].remaining], [564, 502]);
});

test('M4-06/M4-17 defeat retry clears all four active bonds and allows the same lineup to reactivate', () => {
    const { scene } = require('./scene.cjs');
    const { app, b, tap } = scene({ guided: true });
    const active = (battle) => rules.bonds.filter((bond) => battle.hasBond(bond.id)).length;
    const fill = (battle) => rules.recruitPool.forEach((id, i) => deploy(battle, id, i));
    fill(b);
    assert.equal(active(b), 4);
    tap([544, 1214]);
    b.plan = [];
    b.mobs = [enemy(b.road, b.road.length - 0.1, 4, 5000)];
    app.update(0.05);
    assert.equal(b.mode, 'loss');
    tap([360, 819]);
    assert.notEqual(app.b, b);
    assert.equal(active(app.b), 0);
    assert.ok(app.b.slots.every((u) => !u));
    fill(app.b);
    assert.equal(active(app.b), 4);
});

test('M4-17 Wu and Hua must both be deployed, field and reserve merges use the final slots', () => {
    for (const id of ['wu-song', 'hua']) {
        const b = new Battle(rules);
        const partner = id === 'hua' ? 'wu-song' : 'hua';
        const active = () => b.hasBond('wu-hua');
        deploy(b, partner, 0);
        assert.equal(active(), false);
        deploy(b, id, 1);
        assert.equal(active(), true);
        deploy(b, id, 2);
        assert.equal(b.move(2, 1), 'merge');
        assert.equal(active(), true);
        assert.equal(b.move(1, b.field), 'move');
        assert.equal(active(), false);
        deploy(b, id, 2);
        deploy(b, id, 3);
        assert.equal(b.move(3, 2), 'merge');
        assert.equal(active(), true);
        assert.equal(b.move(2, b.field), 'merge');
        assert.equal(active(), false);
        assert.equal(b.move(b.field, 1), 'move');
        assert.equal(active(), true);
    }
});

test('M4-17 single damage stacks once with melee or ranged and excludes strips, areas and standalone M1', () => {
    const opts = { single: true, area: true };
    assert.deepEqual(damage('hua', opts), [39, 0, 0]);
    assert.deepEqual(damage('hua', { ...opts, withdraw: 'wu-song' }), [38, 0, 0]);
    assert.deepEqual(damage('hua', { ...opts, extra: 'hua' }), [39, 0, 0]);
    assert.deepEqual(damage('wu-song', opts), [115, 0, 0]);
    assert.deepEqual(damage('wu-song', { ...opts, withdraw: 'hua' }), [112, 0, 0]);
    assert.deepEqual(damage('wu-song', { ...opts, adviser: 1, fury: true }), [149, 0, 0]);
    assert.deepEqual(damage('hua', { ...opts, adviser: null }), [37, 0, 0]);
    for (const id of ['lin', 'li', 'lu']) assert.deepEqual(damage(id, opts), damage(id, { area: true }));
});

test('BOND-01.1 shared ranged effects add once per pair and respect attacker scope', () => {
    const pair = {
        id: 'lin-lu',
        name: '测试',
        members: ['lin', 'lu'],
        target: 'ranged',
        scope: 'members',
        bonus: 0.5,
    };
    const { bonds } = validate(structuredClone({ ...rules, bonds: [...rules.bonds, pair] }));
    assert.deepEqual(damage('lin', { bonds, duplicate: true }), [100, 91]);
    assert.deepEqual(damage('hua', { bonds }), [38, 0]);
    assert.deepEqual(damage('lin', { bonds, withdraw: 'lu' }), [67, 58]);
    assert.deepEqual(damage('lin', { bonds, off: true }), [99, 90]);
    bonds.at(-1).scope = 'all';
    assert.deepEqual(damage('hua', { bonds }), [56, 0]);
});

test('BOND-01.2 catalog coverage includes future recruits and rejects invalid pairs', () => {
    const { validateBonds } = require('../temp/test/BondSystem.js');
    const pool = [...rules.recruitPool, ...rules.reservePool];
    assert.equal(new Set(rules.bonds.flatMap((g) => g.members)).size, 7);
    assert.throws(() => validateBonds(rules.bonds, [...pool, 'new-hero']), /new-hero/);
    for (const change of [
        (c) => c.bonds.pop(),
        (c) => (c.bonds.at(-1).members = ['qin-ming', 'unknown']),
        (c) => (c.bonds.at(-1).members = ['qin-ming', 'qin-ming']),
        (c) => (c.bonds.at(-1).id = 'shi-lu'),
    ]) {
        const c = structuredClone(rules);
        change(c);
        assert.throws(() => validate(c), /羁绊/);
    }
});

function strikeWithPair(id, kind, active) {
    const c = battleRules(rules, { hall: 0, training: { 'shi-jin': 1, 'qin-ming': 1 } });
    const b = new Battle(c, 0, 0);
    const team = ['shi-jin', 'lu', 'qin-ming', 'lin', 'hua'];
    b.coins = 1000;
    team.forEach((hero, i) => deploy(b, hero, i));
    const slot = team.indexOf(id);
    if (!active) {
        for (const pair of [
            [0, 1],
            [2, 3],
        ])
            assert.equal(
                b.move(pair[0] === slot ? pair[1] : pair[0], b.slots.indexOf(null, b.field)),
                'move',
            );
    }
    assert.equal(b.hasBond('shi-lu'), active);
    assert.equal(b.hasBond('qin-lin'), active);
    for (const [i, u] of b.slots.entries()) if (u && i !== slot) u.cd = 10;
    assert.ok(b.start());
    b.plan = [];
    const e = { ...enemy(b.road, 100, kind, 10000), ...b.stand(slot) };
    b.mobs = [e];
    b.tick(1 / 30);
    return [b.slots[slot].cd, 10000 - e.hp];
}

test('BOND-01.2 only Shi and Lu gain speed, only Qin and Lin gain boss damage', () => {
    for (const [id, interval, normal, elite, boss, boost] of [
        ['shi-jin', 0.4, 34, 24, 22, 22],
        ['lu', 1.2, 48, 38, 36, 36],
        ['qin-ming', 1.8, 156, 146, 144, 156],
        ['lin', 1.15, 67, 57, 55, 61],
        ['hua', 0.92, 38, 28, 26, 26],
    ]) {
        for (const [kind, damage] of [
            [0, normal],
            [3, elite],
            [4, boss],
        ]) {
            assert.deepEqual(strikeWithPair(id, kind, false), [interval, damage], id);
            const rate = ['lu', 'shi-jin'].includes(id) ? 1.05 : 1;
            assert.deepEqual(
                strikeWithPair(id, kind, true),
                [interval / rate, kind === 4 ? boost : damage],
                id,
            );
        }
    }
});

test('BOND-01.3 book and details preserve progress, pause ranks active and nearly active pairs and captures swipes', () => {
    const { app, tap, drag, touch, labels } = require('./scene.cjs').scene({ guided: true });
    app.home();
    app.render();
    const before = structuredClone(app.profile);
    tap([496, 1155]);
    tap([548, 184]);
    for (const g of rules.bonds) assert.ok(labels().includes(g.name));
    tap([360, 1102]);
    for (const [i, h] of rules.heroes.entries()) {
        tap([360, 287 + 116 * i]);
        for (const g of rules.bonds.filter((g) => g.members.includes(h.heroId))) {
            const partner = rules.heroes.find((x) => x !== h && g.members.includes(x.heroId));
            assert.ok(labels().includes(partner.name + ' · '));
        }
        tap([360, 1096]);
    }
    tap([360, 1102]);
    assert.deepEqual(app.profile, before);
    app.newGame(1975);
    app.render();
    for (let i = 0; i < 2; i++) {
        tap([196, 1214]);
        drag(app.b.field, i);
    }
    assert.match(labels(), /羁绊激活 · 鲁武羁绊.*1组羁绊生效/);
    tap([643, 32]);
    assert.match(labels(), /鲁智深与武松.*已激活.*差一人.*差一人/);
    touch('down', [360, 650]);
    touch('move', [360, 595]);
    assert.equal(app.bondOffset, 1);
    touch('up', [360, 450]);
    assert.match(labels(), /未上阵.*未招募.*未招募.*4–6/);
    touch('down', [360, 500]);
    touch('up', [360, 742]);
    assert.equal(app.bondOffset, 0);
    assert.equal(app.b.paused, true);
    tap([360, 742]);
    drag(1, app.b.field);
    assert.doesNotMatch(labels(), /羁绊激活/);
    tap([643, 32]);
    assert.match(labels(), /羁绊 0\/6 已激活.*差一人/);
    tap([360, 742]);
    drag(app.b.field, 1);
    assert.match(labels(), /羁绊激活 · 鲁武羁绊/);
});
