const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, validate } = require('../temp/test/Battle.js');
const { Trial } = require('../temp/test/Trial.js');
const { rules, beforeTwin, beforeBlade, beforeArcher, enemy } = require('./fixtures.cjs');

const kind = rules.waveColumns.indexOf('archer');
const data = rules.enemies[kind];
const step = 1 / 30;

function setup(adviser = null) {
    const b = new Battle(rules, 5, adviser);
    b.mode = 'fight';
    b.plan = [];
    const e = enemy(b.road, b.road.length - data.shotRange, kind, 396);
    b.mobs.push(e);
    return { b, e };
}

function advance(b, steps) {
    for (let i = 0; i < steps; i++) b.tick(step);
}

test('M4-13 keeps five- and six-column waves and warns before the first archer wave', () => {
    assert.deepEqual(beforeBlade.waveColumns, [...beforeArcher.waveColumns, 'archer']);
    assert.deepEqual(beforeTwin.stages.slice(0, 5), beforeArcher.stages.slice(0, 5));
    const b = new Battle(rules, 5);
    const total = (w) => w.reduce((a, n) => a + n, 0);
    assert.deepEqual(b.level.waves.map(total), beforeArcher.stages[5].waves.map(total));
    assert.deepEqual(
        b.level.waves.flatMap((w, i) => (w[kind] ? [[i + 1, w[kind]]] : [])),
        [
            [6, 2],
            [10, 2],
            [15, 3],
        ],
    );
    b.wave = 5;
    b.mode = 'break';
    assert.match(b.forecast.enemies, /弓箭手/);
    assert.match(b.forecast.warning, /蓄力 1\.5 秒射门 · 150 伤害/);
    for (const [key, value] of [
        ['shotRange', 0],
        ['windup', Infinity],
        ['attack', 1.5],
        ['ability', 'leak'],
    ]) {
        const c = structuredClone(rules);
        c.enemies[kind][key] = value;
        assert.throws(() => validate(c), /角色数值/);
    }
});

test('M4-13 stops at the range boundary, fires once into shield and later leaks separately', () => {
    const { b, e } = setup(rules.adviserPool.indexOf('zhu-wu'));
    e.s -= 0.3;
    let shots = 0;
    b.onArrow = (mob, damage) => {
        assert.equal(mob, e);
        assert.equal(damage, 150);
        shots++;
    };
    advance(b, 1);
    assert.equal(e.s, b.road.length - data.shotRange);
    assert.equal(e.windupLeft, undefined);
    advance(b, 1);
    const at = e.s;
    advance(b, 44);
    assert.deepEqual([shots, b.gate, b.shield, e.s], [0, 1000, 200, at]);
    advance(b, 1);
    assert.deepEqual([shots, b.arrowHits, b.leaks[0], b.gate, b.shield, e.s], [1, 1, 0, 1000, 50, at]);
    advance(b, 240);
    assert.deepEqual([shots, b.leaks[0], b.gate, b.shield, b.earned], [1, 1, 950, 0, 0]);
    const report = new Trial(b, 1).summary();
    assert.deepEqual([report.arrowHits, report.leaks[0]], [1, 1]);
});

test('M4-13 paused and hidden archers freeze, and a same-step hero kill cancels the shot', () => {
    const { b, e } = setup();
    advance(b, 45);
    const remaining = e.windupLeft;
    b.paused = true;
    advance(b, 90);
    b.hide();
    advance(b, 90);
    b.show();
    advance(b, 90);
    assert.equal(e.windupLeft, remaining);
    assert.equal(b.arrowHits, 0);
    b.paused = false;
    Object.assign(e, b.stand(0), { hp: 1 });
    b.slots[0] = { id: 3, kind: 2, level: 1, cd: 0 };
    advance(b, 1);
    assert.deepEqual([b.arrowHits, b.kills, b.earned, b.shield, b.gate], [0, 1, 22, 0, 1000]);
    // A recycled archer must charge again.
    b.mode = 'fight';
    b.plan = [{ at: 0, kind }];
    advance(b, 1);
    assert.equal(b.mobs[0], e);
    assert.equal(e.windupLeft, undefined);
});

test('M4-13 lethal arrows outrank same-step boss death and leave leak count intact', () => {
    const { b } = setup();
    b.wave = 15;
    b.leaks = Array(16).fill(0);
    b.gate = 140;
    b.shield = 10;
    advance(b, 45);
    b.mobs.push(enemy(b.road, 0, 4, 0, 2));
    advance(b, 1);
    assert.deepEqual(
        [b.mode, b.arrowHits, b.leaks[15], b.bossReached, b.gate, b.earned],
        ['loss', 1, 0, false, 0, rules.enemies[4].reward],
    );
});

test('PROD-03.2 archer draw follows the windup, freezes on pause and releases exactly at damage', () => {
    const { app } = require('./scene.cjs').scene({ guided: true, cleared: 5 });
    app.stage = 5;
    app.newGame(1);
    const b = app.b,
        gate = b.gate;
    b.mode = 'fight';
    b.plan = [];
    const archer = enemy(b.road, b.road.length - data.shotRange, kind, 220, 101);
    b.mobs = [archer];
    const shafts = [];
    app.p.art = (name, x) => {
        if (name === 'bow-shaft') shafts.push(x);
    };
    app.flow.tick(step);
    const start = shafts.at(-1);
    for (let i = 0; i < 44; i++) app.flow.tick(step);
    assert.ok(shafts.at(-1) < start);
    assert.ok(app.p.labels.includes('放箭 0.1秒'));
    b.paused = true;
    app.flow.tick(0.2);
    assert.equal(b.gate, gate);
    b.paused = false;
    const n = shafts.length;
    app.flow.tick(step);
    assert.equal(shafts.length, n);
    assert.equal(b.gate, gate - 150);
    assert.equal(b.arrowHits, 1);
    assert.equal(app.fx.filter((f) => f.kind === 'arrow').length, 1);
});
