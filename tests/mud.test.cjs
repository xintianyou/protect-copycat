const test = require('node:test');
const assert = require('node:assert/strict');
const { rules, beforeMud, enemy } = require('./fixtures.cjs');
const { Battle, validate } = require('../temp/test/Battle.js');
const { scene } = require('./scene.cjs');
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' vs ' + expected);
const road = new Battle(rules, 2, null).road;
const [
    {
        start: { s: a },
        end: { s: z },
    },
] = road.mud;
test('MAP-05 rejects unknown, stacked, invalid or misplaced terrain', () => {
    for (const patch of [
        null,
        { type: 'ice' },
        { fromNodeId: 'absent' },
        { toNodeId: 'gate' },
        { fromNodeId: 'entry', toNodeId: 'turn' },
        { fromNodeId: 'north', toNodeId: 'ne' },
        ...[0, -1, 100, 1.5, '25'].map((slowPercent) => ({ slowPercent })),
    ]) {
        const c = structuredClone(rules);
        const m = c.maps.find((m) => m.mapId === 'loop-pass');
        if (patch) Object.assign(m.specialRules[0], patch);
        else m.specialRules.push(m.specialRules[0]);
        assert.throws(() => validate(c), /zhu-manor.*specialRules/);
    }
});
test('MAP-05 mud covers the east straight only, including entry and excluding exit', () => {
    assert.deepEqual(
        [road.sample(a), road.sample(z)],
        [
            { x: 660, y: 230 },
            { x: 660, y: 510 },
        ],
    );
    assert.deepEqual(
        [a - 0.001, a, z - 0.001, z].map((s) => road.inMud(s)),
        [false, true, true, false],
    );
    near(road.travel(a - 1, 3), a + 1.5);
    near(road.travel(a, 4), a + 3);
    near(road.travel(z - 1.5, 3), z + 1);
    near(road.travel(z, 4), z + 4);
    near(road.travel(a - 2, 2 + 280 / 0.75 + 3), z + 3);
    near(new Battle(beforeMud, 2, null).road.travel(a, 4), a + 4);
});
test('MAP-05 each lap charges exactly one slowdown and preserves physical distance', () => {
    const c = structuredClone(rules);
    c.maps.find((m) => m.mapId === 'loop-pass').path.loop.laps = 3;
    const r = new Battle(validate(c), 2, null).road;
    assert.equal(r.mud.length, 3);
    near(r.travel(0, r.length - 10 + (3 * 280) / 3), r.length - 10);
    for (const { start, end } of r.mud) near(r.remainingDistance(start.s) - r.remainingDistance(end.s), 280);
});
test('MAP-05 each enemy recovers its own speed on exit including boss, sprint and active skill slow', () => {
    const b = new Battle(rules, 2, null);
    b.mode = 'fight';
    b.plan = [];
    const dt = 1 / 30;
    const rows = [0, 4, 7, 0].map((kind, i) => {
        const e = enemy(b.road, z, kind, 100, i + 1);
        if (i === 2) e.hp = 40;
        if (i === 3) Object.assign(e, { left: 1, slow: 0.4 });
        const d = rules.enemies[kind];
        const step = d.speed * dt * (i === 2 ? d.sprintMultiplier : i === 3 ? 0.6 : 1);
        e.s = z - step * 0.75 * 1.5;
        b.road.sample(e.s, e);
        return { e, step };
    });
    b.mobs = rows.map((row) => row.e);
    for (const offset of [-0.375, 0.5, 1.5]) {
        b.tick(dt);
        for (const { e, step } of rows) near(e.s, z + offset * step);
    }
    near(rows[3].e.left, 0.9);
    assert.equal(rows[0].e.slow, 0);
});
test('MAP-05 preparation and combat show the configured penalty only on the affected map', () => {
    const { app, labels } = scene({ cleared: 5 });
    for (const stage of [2, 1, 2]) {
        app.stage = stage;
        app.newGame(1);
        for (const mode of ['ready', 'fight']) {
            app.b.mode = mode;
            app.render();
            assert.equal(labels().includes('敌军在泥地减速 25%，离开后恢复原速'), stage === 2);
            assert.equal(labels().includes('泥地 敌速 -25%'), false);
        }
    }
});
test('MAP-05 mud badges follow actual movement at all battle speeds and clear on exit', () => {
    const { app, labels } = scene({ guided: true, cleared: 2 });
    app.stage = 2;
    for (const speed of [1, 2, 3]) {
        app.newGame(1);
        const b = app.b;
        b.mode = 'fight';
        b.plan = [];
        app.flow.speed = speed;
        const soldier = enemy(b.road, a - 1);
        b.mobs = [soldier];
        const step = (rules.enemies[0].speed * speed) / 30;
        app.flow.tick(1 / 30);
        near(soldier.s, a + (step - 1) * 0.75);
        assert.ok(app.p.labels.includes('慢'));
        assert.match(labels(), /泥地减速 25%.*1 名敌军受影响/);
        const y = soldier.y;
        app.flow.tick(1 / 30);
        near(soldier.y - y, step * 0.75);
        soldier.s = z - 1;
        app.flow.tick(1 / 30);
        near(soldier.s, z + step - 1 / 0.75);
        assert.ok(!app.p.labels.includes('慢'));
        assert.doesNotMatch(labels(), /名敌军受影响/);
    }
});
test('MAP-05 crowded enemies share a badge but count individually, excluding skill-only slows', () => {
    const { app, labels } = scene({ guided: true, cleared: 2 });
    app.stage = 2;
    app.newGame(1);
    const b = app.b;
    b.mode = 'fight';
    b.mobs = [
        enemy(b.road, a, 0, 100, 1),
        enemy(b.road, a + 20, 0, 100, 2),
        { ...enemy(b.road, z, 0, 100, 3), left: 1, slow: 0.4 },
    ];
    app.render();
    assert.equal(app.p.labels.filter((label) => label === '慢').length, 1);
    assert.match(labels(), /泥地减速 25%.*2 名敌军受影响/);
});
