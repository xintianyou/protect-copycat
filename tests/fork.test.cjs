const test = require('node:test');
const assert = require('node:assert/strict');
const { rules, beforeFork, enemy } = require('./fixtures.cjs');
const { Battle, validate } = require('../temp/test/Battle.js');
const { scene } = require('./scene.cjs');
const dt = 1 / 30;
function fight(config = rules) {
    const b = new Battle(config, 3, null);
    b.mode = 'fight';
    return b;
}

test('MAP-03 reject missing or reversed junctions, overlapping arms, off-map bends and blocked shortcuts', () => {
    for (const mutate of [
        (b) => (b.fromNodeId = 'missing'),
        (b) => (b.toNodeId = 'split'),
        (b, m) => (b.via = m.path.nodes.slice(2, 6)),
        (b) => (b.via[1].x = 760),
        (b, m) => Object.assign(m.slots[1], { x: 640, y: 350 }),
    ]) {
        const c = structuredClone(rules);
        const m = c.maps.find((m) => m.mapId === 'fork-pass');
        mutate(m.path.branch, m);
        assert.throws(() => validate(c), /chained-cavalry.*fork-pass.*(branch|slots|path.nodes)/);
    }
});

test('MAP-03 one entrance preserves all 220 spawn times and types, rotates the lead arm and resets pooled mobs', () => {
    const b = fight(),
        old = fight(beforeFork);
    assert.equal(b.fieldMap.entrances, 1);
    const ids = new Set();
    for (let wave = 0; wave < 12; wave++) {
        assert.equal(b.wave, wave);
        assert.deepEqual(
            b.plan.map(({ at, kind }) => ({ at, kind })),
            old.plan,
        );
        for (const battle of [b, old]) {
            let i = 0;
            const count = battle.plan.length;
            for (let step = 0; step < 900 && !battle.over && battle.wave === wave; step++) {
                if (battle.mode === 'choice') {
                    battle.choose(battle.options[0]);
                    break;
                }
                battle.tick(dt);
                for (const e of battle.mobs) {
                    if (battle === b) {
                        assert.equal(e.route, (wave + i) % 2);
                        assert.equal(e.x, 380);
                        ids.add(e.id);
                    }
                    i++;
                    e.hp = 0;
                }
            }
            assert.equal(i, count);
        }
    }
    assert.deepEqual([b.mode, b.kills, ids.size], ['win', 220, 220]);
});

test('MAP-03 second infantry overtakes on the short arm, both traverse the common exit and leak exactly once', () => {
    const b = fight();
    b.plan = b.plan.slice(0, 2);
    const leaks = [],
        arms = new Set(),
        joined = new Set();
    b.onLeak = (e) => leaks.push([e.id, e.x, e.y]);
    for (let i = 0; i < 900 && b.mode === 'fight'; i++) {
        b.tick(dt);
        for (const e of b.mobs) {
            assert.equal(e.route, e.id - 1);
            if (e.y < 190) assert.equal(e.x, 380);
            if (e.y > 250 && e.y < 455) {
                assert.equal(e.x, e.route ? 640 : 64);
                arms.add(e.route);
            }
            if (e.y > 515) {
                joined.add(e.route);
                assert.equal(e.x, 380);
                assert.ok(Math.abs(b.targeting.roadFor(e).remainingDistance(e.s) - (680 - e.y)) < 1e-8);
            }
        }
    }
    assert.equal(arms.size, 2);
    assert.equal(joined.size, 2);
    assert.deepEqual(leaks, [
        [2, 380, 680],
        [1, 380, 680],
    ]);
    assert.deepEqual(
        [b.mode, b.gate, b.kills, b.earned],
        ['break', rules.gate - 2 * rules.enemies[0].hit, 0, 0],
    );
});

test('MAP-03 gate priority switches as cavalry passes infantry at the join and switches back on kill', () => {
    const b = fight();
    const [west, east] = b.fieldMap.roads;
    assert.ok(Math.abs(west.length - east.length - 112) < 1e-8);
    for (const road of [west, east]) {
        assert.deepEqual(road.sample(130), { x: 380, y: 190 });
        const join = road.sample(road.length - 165);
        assert.ok(Math.hypot(join.x - 380, join.y - 515) < 1e-8);
    }
    const a = { ...enemy(west, west.length - 181, 2), route: 0 };
    const z = { ...enemy(east, east.length - 175, 0, 100, 2), route: 1 };
    b.plan = [];
    b.mobs = [a, z];
    const pick = () =>
        b.targeting.selectTarget(
            b.stand(1),
            rules.heroes.find((h) => h.heroId === 'hua'),
            b.mobs,
        );
    assert.ok(a.s > z.s);
    assert.equal(pick(), z);
    for (let i = 0; i < 9; i++) b.tick(dt);
    assert.ok(a.y > z.y && z.y > 515);
    assert.equal(pick(), a);
    a.hp = 0;
    assert.equal(pick(), z);
    z.s = east.length - 0.1;
    b.tick(dt);
    b.tick(dt);
    assert.deepEqual(
        [b.kills, b.earned, b.leaks[0], b.gate],
        [1, rules.enemies[2].reward, 1, rules.gate - rules.enemies[0].hit],
    );
});
test('MAP-03 fourth stage defeat, retry, alternating restart and abandon leave progress intact', () => {
    const { app, tap, drag, data } = scene(structuredClone(require('../docs/v13/m4-01/fresh.json').progress));
    app.stage = 3;
    app.newGame(1);
    app.render();
    const before = structuredClone(app.profile);
    function start() {
        tap([196, 1214]);
        drag(app.b.field, 0);
        tap([544, 1214]);
        for (let i = 0; i < 8; i++) app.update(0.2);
        assert.deepEqual(
            app.b.mobs.map((e) => e.route),
            [0, 1],
        );
    }
    start();
    for (let i = 0; i < 2400 && !app.b.over; i++) {
        if (app.b.mode === 'choice') tap([360, 548]);
        app.update(0.2);
    }
    assert.equal(app.b.mode, 'loss');
    tap([360, 819]);
    assert.deepEqual(
        [app.b.level.mapId, app.b.cursor, app.b.wave, app.b.kills, app.b.mobs.length],
        ['fork-pass', 0, 0, 0, 0],
    );
    start();
    tap([643, 37]);
    tap([360, 865]);
    assert.equal(app.page, 'home');
    assert.deepEqual(app.profile, before);
    assert.deepEqual(
        JSON.parse(data.get('ls.trials.1')).map((t) => [t.result, t.reward]),
        [
            ['loss', null],
            ['abandon', null],
        ],
    );
});
test('MAP-03 seed 1 clears both arms without leaks using the campaign opening', () => {
    const { campaignPlan, reinforceCampaign } = require('./fixtures.cjs');
    const { randomStream } = require('../temp/test/Battle.js');
    const plan = campaignPlan(3);
    const b = new Battle(rules, 3, plan.adviser, randomStream(1));
    const fill = (ids) => {
        for (const id of ids) {
            b.recruit();
            b.move(b.field, plan.ids.indexOf(id));
        }
    };
    fill(plan.opening);
    assert.ok(b.start());
    for (let i = 0; i < 3000 && !b.over; i++) {
        b.tick(0.25);
        if (b.mode === 'choice') {
            assert.ok(b.choose(b.options[0]));
            fill(plan.reinforcements[b.buffs.length - 1]);
        }
        reinforceCampaign(b);
    }
    assert.deepEqual(
        [b.mode, b.kills, b.leaks, b.gate, b.recruits],
        ['win', 220, Array(12).fill(0), 1000, 55],
    );
});

test('PROD-03.3 both fork arms follow the painted road and all 12 posts accept drops', async () => {
    const { app, drag } = scene({ guided: true, cleared: 3 });
    app.stage = 3;
    app.newGame(1);
    const b = app.b;
    b.recruit();
    assert.equal(b.field, 12);
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
    assert.equal(b.fieldMap.map.backgroundRef, 'crossroads');
});
