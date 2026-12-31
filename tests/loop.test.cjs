const test = require('node:test');
const assert = require('node:assert/strict');
const { rules, beforeLoop, enemy } = require('./fixtures.cjs');
const { Battle, validate } = require('../temp/test/Battle.js');
const { scene } = require('./scene.cjs');
const dt = 1 / 30;

function fight(laps = 1) {
    const c = structuredClone(rules);
    c.maps.find((m) => m.mapId === 'loop-pass').path.loop.laps = laps;
    const b = new Battle(validate(c), 2, null);
    b.mode = 'fight';
    return b;
}
test('MAP-04 rejects undeclared cycles, invalid counts, missing exits and extra crossings', () => {
    for (const change of [
        ...[0, -1, 1.5, 4, Infinity, '1'].map((n) => (p) => (p.loop.laps = n)),
        (p) => delete p.loop,
        (p) => (p.loop = null),
        (p) => (p.loop.fromNodeId = 'missing'),
        (p) => (p.loop.toNodeId = 'gate'),
        (p) => p.nodes.at(-2).x++,
        (p) => Object.assign(p.nodes.at(-1), { x: 400, y: 170 }),
        (p) => Object.assign(p.nodes[3], { x: 500, y: 640 }),
        (p) => (p.branch = {}),
    ]) {
        const c = structuredClone(rules);
        change(c.maps.find((m) => m.mapId === 'loop-pass').path);
        assert.throws(() => validate(c), /zhu-manor.*loop-pass.*path/);
    }
});
test('MAP-04 one to three laps pass the east straight exactly once per lap, then leak once', () => {
    for (const laps of [1, 2, 3]) {
        const b = fight(laps);
        b.plan = b.plan.slice(0, 1);
        const leaks = [];
        b.onLeak = (e) => leaks.push([e.id, e.x, e.y]);
        let previous = 0,
            crossings = 0,
            exits = 0;
        const bound = Math.ceil((b.road.length + (laps * 280) / 3) / rules.enemies[0].speed / dt) + 2;
        for (let i = 0; i < bound && b.mode === 'fight'; i++) {
            b.tick(dt);
            const e = b.mobs[0];
            if (!e) continue;
            assert.ok(e.s > previous);
            const last = b.road.sample(previous);
            if (e.x === 660 && last.y < 370 && e.y >= 370) crossings++;
            if (last.x >= 240 && e.x < 240 && e.y > 370) exits++;
            previous = e.s;
        }
        b.tick(dt);
        assert.deepEqual(
            [crossings, exits, leaks, b.mode, b.gate, b.kills, b.earned],
            [laps, 1, [[1, 65, 595]], 'break', rules.gate - rules.enemies[0].hit, 0, 0],
        );
    }
});
test('MAP-04 gate priority at identical coordinates uses remaining laps, kill and leak are exclusive', () => {
    const b = fight(2);
    const visits = b.road.points.filter((p) => p.x === 240 && p.y === 370);
    assert.equal(visits.length, 3);
    const [a, m, z] = visits.map((p, i) => enemy(b.road, p.s, 0, 100, i + 1));
    b.mobs = [a, m, z];
    b.plan = [];
    const pick = () =>
        b.targeting.selectTarget(
            b.stand(0),
            rules.heroes.find((h) => h.heroId === 'hua'),
            b.mobs,
        );
    assert.equal(pick(), z);
    z.hp = 0;
    assert.equal(pick(), m);
    m.hp = 0;
    assert.equal(pick(), a);
    z.s = m.s = a.s = b.road.length - 0.1;
    b.tick(dt);
    b.tick(dt);
    assert.deepEqual(
        [b.kills, b.earned, b.leaks[0], b.gate],
        [2, 2 * rules.enemies[0].reward, 1, rules.gate - rules.enemies[0].hit],
    );
});
test('MAP-04 all ten wave schedules match configuration 37, including boss arrival at the gate', () => {
    const b = fight(),
        old = new Battle(beforeLoop, 2, null);
    for (const battle of [b, old]) {
        battle.mode = 'fight';
        battle.gate = 1e6;
    }
    const ids = new Set();
    b.onLeak = (e) => {
        assert.deepEqual([e.x, e.y], [65, 595]);
        assert.ok(!ids.has(e.id));
        ids.add(e.id);
    };
    for (let wave = 0; wave < 10; wave++) {
        assert.deepEqual(b.plan, old.plan);
        for (const battle of [b, old]) {
            assert.equal(battle.wave, wave);
            for (let i = 0; i < 800 && !battle.over && battle.wave === wave; i++) {
                if (battle.mode === 'choice') battle.choose(battle.options[0]);
                else battle.tick(0.25);
            }
        }
    }
    assert.deepEqual([b.mode, b.bossReached, b.kills, ids.size], ['loss', true, 0, 160]);
});
test('MAP-04 third stage defeat, retry, clean restart and abandon leave progress intact', () => {
    const { app, tap, drag, data } = scene(structuredClone(require('../docs/v13/m4-01/fresh.json').progress));
    app.stage = 2;
    app.newGame(1);
    app.render();
    const before = structuredClone(app.profile);
    function start() {
        tap([196, 1214]);
        drag(app.b.field, 11);
        tap([544, 1214]);
        for (let i = 0; i < 8; i++) app.update(0.2);
        assert.equal(app.b.mobs.length, 1);
        const first = app.b.mobs[0];
        assert.ok(first.s > 0 && first.x < 240 && first.y < 370);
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
        ['loop-pass', 0, 0, 0, 0],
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
test('MAP-04 seed 1 clears all ten waves without leaks using the campaign opening', () => {
    const { campaignPlan, reinforceCampaign } = require('./fixtures.cjs');
    const { randomStream } = require('../temp/test/Battle.js');
    const plan = campaignPlan(2);
    const b = new Battle(rules, 2, plan.adviser, randomStream(1));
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
        ['win', 160, Array(10).fill(0), 1000, 50],
    );
});

test('PROD-03.3 loop plate follows the road and mud boundaries with all 13 posts usable', async () => {
    const { app, drag } = scene({ guided: true, cleared: 2 });
    app.stage = 2;
    app.newGame(1);
    const b = app.b;
    b.recruit();
    assert.equal(b.field, 13);
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    const ctx = await require('./field-art.cjs')(b.fieldMap);
    const { start, end } = b.road.mud[0];
    // The wooden edges and chevrons span the transition into and out of mud.
    for (const x of [636, 684]) {
        const red = (y) =>
            ctx
                .getImageData(x - 3, y - 3, 7, 7)
                .data.filter((_, i) => i % 4 === 0)
                .sort()[24];
        for (const y of [start.y - 20, end.y + 20]) assert.ok(red(y) > 190);
        for (const y of [start.y + 45, end.y - 45]) assert.ok(red(y) < 190);
    }
});
