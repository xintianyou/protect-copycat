const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, describe, validate } = require('../temp/test/Battle.js');
const { settleBattle } = require('../temp/test/Progress.js');
const { rules, enemy } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const burst = rules.buffPool.indexOf('burst');

function fight(adviser = 0, config = rules) {
    const b = new Battle(config, 0, adviser);
    b.mode = 'fight';
    b.buffs = [burst];
    return b;
}
function put(b, slot, hero = 'lin', level = 1, cd = 0) {
    b.slots[slot] = { id: ++b.serial, kind: b.c.recruitPool.indexOf(hero), level, cd };
}
function near(b, slot, dx = 0, kind = 0, hp = 1000) {
    const { x, y } = b.stand(slot);
    const e = { ...enemy(b.road, 1, kind, hp, ++b.serial), x: x + dx, y };
    b.mobs.push(e);
    return e;
}

test('M4-09 card validates radius, integer damage and non-stacking, follows reordered effect and description', () => {
    const c = structuredClone(rules);
    const card = c.buffs[burst];
    for (const patch of [
        { value: 0 },
        { value: 1.5 },
        { radius: undefined },
        { radius: NaN },
        { radius: Infinity },
        { radius: -1 },
        { radius: 0 },
        { stackable: true },
    ]) {
        c.buffs[burst] = { ...card, ...patch };
        assert.throws(() => validate(c), /强化配置/);
    }
    c.buffs[burst] = { ...card, value: 55, radius: 99 };
    c.buffPool.unshift(...c.buffPool.splice(burst, 1));
    const b = new Battle(validate(c));
    b.mode = 'choice';
    b.options = [0, 1, 2];
    assert.ok(b.choose(0));
    assert.ok(!b.choose(0));
    assert.match(describe(b.c.buffs[0]), /半径 99\n造成 55/);
    b.mode = 'fight';
    put(b, 0);
    put(b, 1);
    const targets = [near(b, 1, 99), near(b, 1, 100)];
    b.move(0, 1);
    assert.deepEqual(
        targets.map((e) => e.hp),
        [945, 1000],
    );
});

test('M4-09 field merge uses destination, inclusive radius, eligible enemies, one hit per ID and no attack or reroll', () => {
    const b = fight();
    put(b, 0, 'hua', 1, 0.2);
    put(b, 10, 'hua', 1, 0.6);
    const src = near(b, 0),
        center = near(b, 10),
        edge = near(b, 10, 180, 1),
        outside = near(b, 10, -180.001),
        past = near(b, 10);
    past.s = b.road.length;
    const duplicate = near(b, 10, 12);
    duplicate.id = center.id;
    b.onAttack = b.rng = () => assert.fail('Unexpected attack or draw');
    for (let i = 0; i < 5; i++) assert.equal(b.result(0, 10), 'merge');
    assert.equal(b.move(0, 10), 'merge');
    assert.equal(b.move(0, 10), 'cancel');
    assert.deepEqual(
        [src, center, edge, outside, past, duplicate].map((e) => e.hp),
        [1000, 800, 809, 1000, 1000, 1000],
    );
    assert.deepEqual(
        [b.bursts, b.burstHits, b.burstKills, b.slots[10].cd, b.slots[10].level],
        [1, 2, 0, 0.6, 2],
    );
    put(b, b.field, 'hua', 2);
    assert.equal(b.move(b.field, 10), 'merge');
    assert.deepEqual([center.hp, edge.hp, b.bursts, b.burstHits], [600, 618, 2, 4]);
});

test('M4-09 post-merge area bond and adviser add before armor, no melee, ranged, critical or slow effects', () => {
    for (const hero of ['lu', 'li', 'lin', 'wu-song']) {
        const b = fight(1);
        b.buffs.push(rules.buffPool.indexOf('fury'));
        for (const [i, id] of rules.recruitPool.entries()) put(b, i, id);
        put(b, b.field, hero);
        const dest = rules.recruitPool.indexOf(hero);
        const boss = near(b, dest, 0, 4),
            elite = near(b, dest, 1, 3);
        b.move(b.field, dest);
        for (const g of rules.bonds)
            assert.equal(
                b.hasBond(g.id),
                g.members.every((id) => rules.recruitPool.includes(id)),
            );
        assert.deepEqual([boss.hp, elite.hp, boss.slow, elite.left], [782, 780, 0, 0]);
    }
    const b = fight();
    b.c = structuredClone(rules);
    b.c.enemies[1].armor = 500;
    put(b, 0);
    put(b, 1);
    const armor = near(b, 0, 0, 1);
    b.move(1, 0);
    assert.equal(armor.hp, 999);
});

test('M4-09 no burst on swap, move, cancellation, capped pair, pause, or unselected buff', () => {
    const b = fight(),
        e = near(b, 0);
    put(b, 0);
    put(b, 1, 'li');
    put(b, 2, 'lin', 2);
    put(b, 3, 'lin', rules.cap);
    put(b, 4, 'lin', rules.cap);
    assert.equal(b.move(3, 4), 'cancel');
    assert.equal(b.move(0, 0), 'cancel');
    assert.equal(b.move(0, -1), 'cancel');
    assert.equal(b.move(1, 0), 'swap');
    assert.equal(b.move(2, 1), 'swap');
    assert.equal(b.move(2, 5), 'move');
    put(b, 6);
    b.hide();
    assert.equal(b.move(6, 5), 'cancel');
    b.show();
    assert.equal(b.move(6, 5), 'cancel');
    b.paused = false;
    b.buffs = [];
    assert.equal(b.move(6, 5), 'merge');
    assert.deepEqual([b.bursts, e.hp], [0, 1000]);
});

test('M4-09 reserve destinations, ready and breaks only upgrade, empty burst never carries forward', () => {
    for (const [mode, from, to] of [
        ['ready', 0, 1],
        ['break', 0, 1],
        ['fight', 0, 15],
        ['fight', 16, 15],
        ['fight', 0, 1],
    ]) {
        const b = fight();
        assert.equal(b.field, 15);
        b.mode = mode;
        put(b, from);
        put(b, to);
        assert.equal(b.move(from, to), 'merge');
        assert.equal(b.slots[to].level, 2);
        assert.equal(b.bursts, Number(mode === 'fight' && to < b.field));
        if (to >= b.field) b.move(to, 1);
        b.mode = 'fight';
        b.slots[1].cd = 1;
        b.plan = [{ at: 0, kind: 0 }];
        b.tick(1 / 30);
        assert.deepEqual([b.burstHits, b.mobs[0].hp], [0, 100]);
    }
});

test('M4-09 immediate multi-kill pays wealth and Wu Yong once, waits for later spawn before next draw', () => {
    const b = fight();
    b.buffs.push(rules.buffPool.indexOf('wealth'));
    b.plan = [{ at: 1, kind: 0 }];
    const gold = [];
    b.onKill = (e, n) => gold.push(n);
    put(b, 0);
    put(b, 1);
    near(b, 0, 0, 0, 200);
    near(b, 0, 1, 3, 190);
    b.move(1, 0);
    assert.deepEqual(
        [b.mode, b.mobs.length, b.kills, b.coins, b.earned, gold],
        ['fight', 0, 2, 605, 105, [35, 70]],
    );
    b.tick(0.25);
    assert.deepEqual([b.mode, b.kills, b.earned], ['fight', 2, 105]);
});

test('M4-09 clearing the fourth wave opens exactly one choice without repeating burst', () => {
    const b = fight();
    b.wave = 3;
    b.leaks = [0, 0, 0, 0];
    b.plan = [];
    put(b, 0, 'lin', 2);
    put(b, 1, 'lin', 2);
    near(b, 0, 0, 0, 200);
    b.move(1, 0);
    assert.deepEqual(
        [b.mode, b.options.length, b.options.includes(burst), b.kills, b.earned],
        ['choice', 3, false, 1, 28],
    );
    const offers = [...b.options];
    b.hide();
    b.show();
    b.tick(1);
    assert.deepEqual(b.options, offers);
});

test('M4-09 last boss dies on touch, even a second END and another frame cannot duplicate settlement', () => {
    const { app, b, tap, drag, touch, slot, labels, data } = scene({ guided: true });
    for (let i = 0; i < 2; i++) tap([196, 1214]);
    drag(b.field, 0);
    tap([544, 1214]);
    b.buffs = [burst];
    b.wave = b.level.waves.length - 1;
    b.leaks = Array(b.wave + 1).fill(0);
    b.plan = [];
    near(b, 0, 0, 4, 188);
    near(b, 0, 1, 0, 100);
    drag(b.field + 1, 0);
    assert.equal(b.mode, 'win');
    assert.match(labels(), /守寨大捷.*首胜奖励.*100 两/);
    touch('up', slot(0));
    app.update(1);
    settleBattle(app.profile, b);
    assert.deepEqual(
        [
            app.profile.silver,
            app.profile.cleared,
            app.profile.quests.repel.progress,
            app.profile.quests.combine.progress,
        ],
        [100, 1, 2, 1],
    );
    assert.deepEqual([b.bossReached, b.kills, b.earned, b.coins, b.gate], [false, 2, 28, 328, 1000]);
    assert.equal(data.get('ls.progress.5'), data.get('ls.progress.5.backup'));
    tap([360, 887]);
    const history = JSON.parse(data.get('ls.trials.1'));
    assert.equal(history.length, 1);
    const [r] = history;
    assert.deepEqual(
        [r.bursts, r.burstHits, r.burstKills, r.reward.amount, r.mergeAt.action],
        [1, 2, 2, 100, 4],
    );
    assert.deepEqual(
        [app.b.buffs, app.b.bursts, app.b.burstHits, app.b.burstKills, app.profile.silver],
        [[], 0, 0, 0, 100],
    );
});

test('M4-09 hide or cancel while dragging preserves a pair, a missed boss ends the run and retry clears burst', () => {
    const original = require('../docs/v13/m4-06/legacy.json').progress;
    const { app, b, tap, drag, touch, events, slot } = scene(structuredClone(original));
    for (let i = 0; i < 2; i++) tap([196, 1214]);
    drag(b.field, 0);
    tap([544, 1214]);
    b.buffs = [burst];
    b.plan = [];
    const boss = near(b, 0, 0, 4, 999);
    boss.s = b.road.length - 0.1;
    for (const hide of [false, true]) {
        touch('down', slot(b.field + 1));
        touch('move', slot(0));
        if (hide) {
            events.hide();
            events.show();
        } else touch('cancel', slot(0));
        touch('up', slot(0));
        if (hide) tap([360, 742]);
        assert.deepEqual([b.bursts, boss.hp, b.slots[0].level], [0, 999, 1]);
    }
    tap(slot(b.field + 1));
    tap(slot(0));
    assert.deepEqual([b.bursts, boss.hp, b.slots[0].level], [1, 811, 2]);
    app.update(0.05);
    app.update(0.05);
    assert.equal(b.mode, 'loss');
    tap([360, 819]);
    assert.deepEqual(app.profile, { ...original, unlocked: rules.campaign.slice(0, 7) });
    assert.deepEqual([app.b.buffs, app.b.bursts, app.b.burstHits, app.b.burstKills], [[], 0, 0, 0]);
});

test('M4-09 matched natural boss interception at post-2 reverses the loss without changing the draw', () => {
    const { timed } = require('../tools/compare-burst.cjs');
    const { beforeHunt } = require('./fixtures.cjs');
    const off = structuredClone(beforeHunt);
    off.buffs[burst].value = 0;
    const run = (c) => timed(c, 0, 0, 'fill-entry', 3189639220, true);
    const a = run(off),
        b = run(beforeHunt);
    assert.deepEqual(a.offers, b.offers);
    assert.equal(a.event.second, b.event.second);
    assert.deepEqual(
        [a.row.bossReached, b.row.bossKill, b.event.slot, b.event.hp, b.event.remaining],
        [true, 220.867, 'post-2', 2745, 2547],
    );
});

test('M4-16 Tang applies penetration separately to every burst victim, including a boss', () => {
    // Hunt affects basic attacks only.
    const { beforeChapter } = require('./fixtures.cjs');
    const b = fight(beforeChapter.adviserPool.indexOf('tang-long'), beforeChapter);
    b.buffs.push(beforeChapter.buffPool.indexOf('hunt'));
    put(b, 0);
    put(b, 1);
    const targets = [0, 1, 2, 4].map((kind) => near(b, 1, 10, kind));
    assert.equal(b.move(0, 1), 'merge');
    assert.deepEqual(
        targets.map((e) => 1000 - e.hp),
        [200, 196, 200, 193],
    );
});
