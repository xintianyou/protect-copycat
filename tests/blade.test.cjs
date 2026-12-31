const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, validate } = require('../temp/test/Battle.js');
const { rules, beforeTwin, beforeBlade, enemy } = require('./fixtures.cjs');
const kind = rules.waveColumns.indexOf('blade');
const dt = 1 / 30;

function setup() {
    const b = new Battle(rules, 5, null);
    b.mode = 'fight';
    b.plan = [{ at: 0, kind }];
    b.tick(dt);
    return { b, e: b.mobs[0] };
}

test('M4-15 replaces two cavalry in waves 7, 11 and 13 and validates sprint speed', () => {
    assert.deepEqual(rules.waveColumns, [...beforeBlade.waveColumns, 'blade']);
    assert.deepEqual(beforeTwin.stages.slice(0, 5), beforeBlade.stages.slice(0, 5));
    const b = new Battle(rules, 5);
    for (const [i, w] of b.level.waves.entries()) {
        const expected = [...beforeBlade.stages[5].waves[i]];
        if ([7, 11, 13].includes(i + 1)) {
            expected[2] -= 2;
            expected.push(0, 0, 2);
        }
        assert.deepEqual(w, expected);
        b.wave = i;
        b.mode = 'break';
        assert.equal(b.forecast.enemies.includes('快刀兵'), !!w[kind]);
        assert.equal(b.forecast.warning.includes('半血后移速 ×2'), !!w[kind]);
    }
    for (const value of [undefined, 1, -2, Infinity]) {
        const c = structuredClone(rules);
        c.enemies[kind].sprintMultiplier = value;
        assert.throws(() => validate(c));
    }
});

test('M4-15 closest to gate wins, a hit to exactly half starts sprint in the same step', () => {
    const { b, e } = setup();
    assert.deepEqual([e.hp, e.max, e.s], [288, 288, 2.5]);
    e.hp = 179;
    Object.assign(e, b.stand(0), { s: 120 });
    const other = { ...enemy(b.road, 110, 0, 100, 2), ...b.stand(0) };
    b.mobs.unshift(other);
    assert.equal(b.range(0, 3).target, e);
    other.s = 130;
    assert.equal(b.range(0, 3).target, other);
    other.s = 110;
    b.slots[0] = { id: 3, kind: 3, level: 1, cd: 0 };
    b.tick(dt);
    assert.deepEqual([other.hp, e.hp, e.s], [100, 144, 125]);
    b.buffs.push(rules.buffPool.indexOf('fear'));
    e.left = dt;
    e.slow = 0.4;
    b.tick(dt);
    assert.equal(e.s, 128);
    b.tick(dt);
    assert.equal(e.s, 132.25);
});

test('M4-15 sprint leak consumes shield then gate once with no reward', () => {
    const { b, e } = setup();
    b.shield = 85;
    e.s = b.road.length - 4;
    e.hp = 144;
    b.tick(dt);
    b.tick(dt);
    assert.deepEqual([b.shield, b.gate, b.leaks[0], b.earned, b.kills, b.mobs.length], [0, 950, 1, 0, 0, 0]);
});

test('M4-15 gate-side kill pays once and recycled blade starts at normal speed', () => {
    const { b, e } = setup();
    Object.assign(e, b.stand(0), { s: b.road.length - 1, hp: 1 });
    b.slots[0] = { id: 3, kind: 2, level: 1, cd: 0 };
    const coins = b.coins;
    b.tick(dt);
    b.tick(dt);
    assert.deepEqual([b.coins - coins, b.earned, b.kills, b.leaks[0], b.gate], [30, 30, 1, 0, 1000]);
    b.mode = 'fight';
    b.cursor = 0;
    b.plan = [{ at: 0, kind }];
    b.tick(dt);
    assert.equal(b.mobs[0], e);
    assert.deepEqual([e.hp, e.s], [403, 2.5]);
});

test('PROD-03.2 half health changes lean and scarf together and preserves sprint at exit', () => {
    const { app } = require('./scene.cjs').scene({ guided: true, cleared: 5 });
    app.stage = 5;
    app.newGame(1);
    const b = app.b;
    b.mode = 'fight';
    b.plan = [];
    const runner = enemy(b.road, 180, kind, 160, 101);
    runner.hp = 81;
    b.mobs = [runner];
    const poses = [],
        labels = [];
    app.p.art = (name, x, y, w, h, angle) => {
        if (name === 'dash-body' || name === 'dash-scarf') poses.push(angle);
    };
    app.p.text = (text) => labels.push(text);
    app.render();
    assert.ok(labels.includes('快刀兵'));
    runner.hp = 80;
    app.render();
    assert.ok(labels.includes('疾跑'));
    assert.equal(Math.round(poses[0] - poses[2]), 24);
    assert.equal(Math.round(poses[1] - poses[3]), 16);
    b.onHit(runner);
    app.render();
    assert.ok(poses[5] > poses[3]);
    runner.s = b.road.length - 1;
    b.road.sample(runner.s, runner);
    const gate = b.gate;
    app.flow.tick(dt);
    assert.equal(b.gate, gate - 135);
    assert.equal(app.flow.exits[0].fast, true);
    assert.ok(!app.flow.impacts.has(101));
});
