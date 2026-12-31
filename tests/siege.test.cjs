const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, validate } = require('../temp/test/Battle.js');
const { beforeArcher: rules, beforeSiege, enemy } = require('./fixtures.cjs');
const siege = rules.waveColumns.indexOf('siege');
const zhu = rules.adviserPool.indexOf('zhu-wu');
const wall = rules.buffPool.indexOf('wall');

test('M4-12 permits legacy waves and appends only siege, with stable boss and enemy IDs', () => {
    assert.deepEqual(rules.waveColumns, [...beforeSiege.waveColumns, 'siege']);
    assert.deepEqual(rules.stages.slice(0, 5), beforeSiege.stages.slice(0, 5));
    const raw = structuredClone(rules);
    raw.enemies.reverse();
    assert.deepEqual(validate(raw).enemies, rules.enemies);
    const old = new Battle(validate(beforeSiege), 5);
    const b = new Battle(rules, 5);
    assert.deepEqual(b.plan, old.plan);
    assert.deepEqual(
        b.level.waves.flatMap((w, i) => (w[siege] ? [[i + 1, w[siege]]] : [])),
        [
            [5, 1],
            [8, 1],
            [12, 2],
            [14, 2],
        ],
    );
    for (const [i, w] of b.level.waves.entries()) {
        const sum = (wave) => wave.reduce((a, v) => a + v, 0);
        assert.equal(sum(w), sum(old.level.waves[i]));
    }
    for (const change of [
        (c) => c.waveColumns.reverse(),
        (c) => c.enemies.pop(),
        (c) => (c.enemies[siege].ability = 'breakGate'),
        (c) => (c.enemies[siege].hit = 0),
        (c) => c.stages[5].waves[4].push(1),
        (c) => (c.stages[5].waves[4][siege] = -1),
        (c) => (c.stages[5].waves[4][siege] = 1.5),
        (c) => (c.stages[5].waves[4][4] = 1),
        (c) => c.stages[5].waves.at(-1).splice(4, 1, 0, 1),
    ]) {
        const copy = structuredClone(rules);
        change(copy);
        assert.throws(() => validate(copy));
    }
    const legacy = structuredClone(beforeSiege);
    legacy.stages[0].waves[0].push(1);
    assert.throws(() => validate(legacy), /waves/);
});

test('M4-12 forecast follows choices and per-enemy damage, boss and siege warnings coexist', () => {
    const c = structuredClone(rules);
    c.enemies[siege].hit = 375;
    c.stages[5].waves.at(-1).push(1);
    const b = new Battle(validate(c), 5);
    b.wave = 3;
    assert.equal(b.forecast.warning, '');
    b.mode = 'choice';
    b.options = [wall];
    const preview = b.forecast;
    assert.equal(preview.warning, '攻城兵每人对寨门造成 375 点伤害');
    assert.ok(b.choose(wall));
    assert.deepEqual(b.forecast, preview);
    assert.equal(b.plan.filter((s) => s.kind === siege).length, 1);
    b.wave = 15;
    assert.match(b.forecast.warning, /首领抵达寨门直接失败.*攻城兵.*375/);
});

function fight(adviser = zhu) {
    const b = new Battle(rules, 5, adviser);
    b.mode = 'fight';
    b.plan = [];
    return b;
}
const atGate = (b, kind = siege, hp = 864, id = 1) => enemy(b.road, b.road.length - 0.01, kind, hp, id);

test('M4-12 scaled siege spawn and kill grant gold exactly once, with Wu Yong and wealth', () => {
    for (const [adviser, wealth, expected] of [
        [zhu, false, 40],
        [0, false, 46],
        [zhu, true, 50],
        [0, true, 56],
    ]) {
        const b = fight(adviser);
        if (wealth) b.buffs = [rules.buffPool.indexOf('wealth')];
        b.plan = [{ kind: siege, at: 0 }];
        const events = [];
        b.onBoss = () => assert.fail('siege is ordinary');
        b.onKill = (mob, gold) => events.push([mob.kind, gold]);
        b.tick(1 / 30);
        const e = b.mobs[0];
        assert.deepEqual([e.hp, e.max, e.s], [864, 864, 41 / 30]);
        e.hp = 1;
        e.s = b.road.length - 0.01;
        Object.assign(e, b.stand(0));
        b.slots[0] = { kind: 2, id: 2, level: 1, cd: 0 };
        b.tick(0.1);
        b.tick(0.2);
        assert.deepEqual(events, [[siege, expected]]);
        assert.deepEqual(
            [b.kills, b.earned, b.coins, b.mobs.length, b.gate, b.leaks[0]],
            [1, expected, 500 + expected, 0, 1000, 0],
        );
    }
});

test('M4-12 siege damage consumes Zhu Wu and wall before gate, without kill credit', () => {
    for (const [adviser, stack, count, gate, shield] of [
        [null, false, 1, 600, 0],
        [zhu, false, 1, 800, 0],
        [zhu, true, 1, 1000, 100],
        [zhu, true, 2, 700, 0],
    ]) {
        const b = fight(adviser);
        if (stack) {
            b.mode = 'choice';
            b.options = [wall];
            assert.ok(b.choose(wall));
            b.mode = 'fight';
            b.plan = [];
        }
        let leaks = 0;
        b.onLeak = () => leaks++;
        b.mobs = Array.from({ length: count }, (_, i) => atGate(b, siege, 864, i + 1));
        b.tick(0.1);
        b.tick(0.1);
        assert.deepEqual(
            [leaks, b.leaks[Number(stack)], b.shield, b.gate, b.earned, b.kills, b.bossReached],
            [count, count, shield, gate, 0, 0, false],
        );
    }
});

test('M4-12 same step boss death cannot override lethal siege damage, and the last survivor matters', () => {
    for (const gate of [400, 401]) {
        const b = fight(null);
        b.gate = gate;
        b.wave = b.level.waves.length - 1;
        b.leaks = Array(b.wave + 1).fill(0);
        b.mobs = [atGate(b), atGate(b, 4, 0, 2)];
        b.tick(0.1);
        assert.deepEqual(
            [b.mode, b.gate, b.kills, b.leaks.at(-1), b.bossReached],
            [gate === 400 ? 'loss' : 'win', gate - 400, 1, 1, false],
        );
    }
});

test('M4-12 simultaneous siege kill and boss arrival preserve the award and bypass 500 shield', () => {
    const b = fight();
    b.mode = 'choice';
    b.options = [wall];
    b.choose(wall);
    b.mode = 'fight';
    b.plan = [];
    b.mobs = [atGate(b, 4, 5400), atGate(b, siege, 0, 2)];
    const events = [];
    b.onKill = (_, gold) => events.push(gold);
    b.onLeak = () => events.push('gate');
    b.tick(0.1);
    b.tick(0.2);
    assert.deepEqual(events, [40, 'gate']);
    assert.deepEqual(
        [b.mode, b.bossReached, b.shield, b.gate, b.earned, b.mobs.length],
        ['loss', true, 500, 0, 40, 0],
    );
});

test('M4-12 charging riders do not cover the ram or reorder combat targets', () => {
    const { app, b } = require('./scene.cjs').scene({ guided: true });
    const art = [];
    app.p.art = (name) => art.push(name);
    b.mobs = [enemy(b.road, 500, siege, 864, 1), enemy(b.road, 500, 2, 200, 2)];
    app.render();
    assert.deepEqual(
        art.filter((n) => n.startsWith('ram-') || n.startsWith('horse-')),
        [
            ...Array(4).fill('horse-leg'),
            'horse-mount',
            'horse-rider',
            'horse-lance',
            'ram-cart',
            'ram-beam',
            'ram-wheel',
            'ram-wheel',
        ],
    );
    assert.ok(app.p.labels.includes('攻城兵'));
    assert.deepEqual(
        b.mobs.map((m) => m.id),
        [1, 2],
    );
});

test('M4-12 a ram cannot complete the boss objective or grant silver after a simultaneous defeat', () => {
    const { app, data } = require('./scene.cjs').scene({ guided: true, cleared: 5, silver: 310 });
    app.stage = 5;
    app.newGame(1);
    const b = app.b;
    b.wave = b.level.waves.length - 1;
    b.leaks = Array(b.wave + 1).fill(0);
    b.mode = 'fight';
    b.plan = [{ kind: 4, at: 10 }];
    b.mobs = [atGate(b, siege, 0)];
    app.update(0.1);
    assert.equal(b.mode, 'fight');
    assert.equal(b.bossDead, false);
    assert.equal(b.earned, 46);
    b.gate = 400;
    b.plan = [];
    b.mobs = [atGate(b, 4, 0, 2), atGate(b, siege, 864, 3)];
    app.update(0.1);
    app.update(0.1);
    assert.deepEqual([b.mode, app.profile.silver, app.profile.cleared], ['loss', 310, 5]);
    const trials = JSON.parse(data.get('ls.trials.1'));
    assert.equal(trials.length, 1);
    const [run] = trials;
    assert.deepEqual(
        [run.levelId, run.reward, run.leaks.at(-1), run.kills, run.coins],
        ['tong-guan', null, 1, 2, 546],
    );
});

test('PROD-03.2 ram retracts on hit and impacts once at the gate', () => {
    const { app } = require('./scene.cjs').scene({ guided: true, cleared: 5 });
    app.stage = 5;
    app.newGame(1);
    const b = app.b,
        gate = b.gate;
    b.mode = 'fight';
    b.plan = [];
    const ram = enemy(b.road, b.road.length - 0.5, siege, 864, 101);
    b.mobs = [ram, enemy(b.road, 50, 0, 500, 102)];
    const beam = [];
    app.p.art = (name, x) => {
        if (name === 'ram-beam') beam.push(x);
    };
    app.render();
    assert.ok(app.p.labels.includes('撞门 400'));
    b.onHit(ram);
    app.render();
    assert.ok(beam[1] < beam[0]);
    assert.equal(b.gate, gate);
    app.flow.tick(1 / 30);
    assert.equal(b.gate, gate - 400);
    assert.ok(beam.at(-1) > beam[1]);
    for (let i = 0; i < 9; i++) app.flow.tick(1 / 30);
    assert.equal(b.gate, gate - 400);
    assert.equal(app.flow.exits.length, 0);
});
