const test = require('node:test');
const assert = require('node:assert/strict');
const { rules, beforeTwin, enemy } = require('./fixtures.cjs');
const { Battle, validate } = require('../temp/test/Battle.js');
const { scene } = require('./scene.cjs');
const dt = 1 / 30;
function fight() {
    const b = new Battle(rules, 4, null);
    b.mode = 'fight';
    return b;
}

test('MAP-02 rejects a duplicate entry, mismatched gate, blocked second route and off-map bend', () => {
    for (const mutate of [
        (r, m) => {
            r.entranceNodeId = r.nodes[0].nodeId = m.entranceNodeId;
        },
        (r) => r.nodes.at(-1).x++,
        (r, m) => Object.assign(m.slots[0], { x: 490, y: 200 }),
        (r) => (r.nodes[2].x = 760),
    ]) {
        const c = structuredClone(rules);
        const m = c.maps.find((m) => m.mapId === 'twin-pass');
        mutate(m.path.additionalRoutes[0], m);
        assert.throws(() => validate(c), /heroes-assembly.*twin-pass.*(entranceNodeId|slots|path.nodes)/);
    }
});

test('MAP-02 both first infantry follow their own bends and reach the same gate once', () => {
    const b = fight();
    b.plan = b.plan.slice(0, 2);
    const leaks = [];
    b.onLeak = (e) => leaks.push([e.route, e.x, e.y]);
    b.tick(dt);
    assert.deepEqual(
        b.mobs.map((e) => e.route),
        [0, 1],
    );
    for (let i = 0; i < 1200 && b.mode === 'fight'; i++) {
        for (const e of b.mobs) assert.deepEqual({ x: e.x, y: e.y }, b.fieldMap.roads[e.route].sample(e.s));
        if (leaks.length === 1) assert.equal(b.wave, 0);
        b.tick(dt);
    }
    assert.deepEqual(leaks, [
        [1, 380, 650],
        [0, 380, 650],
    ]);
    assert.deepEqual(
        [b.wave, b.mode, b.leaks, b.gate, b.earned],
        [1, 'break', [2, 0], rules.gate - 2 * rules.enemies[0].hit, 0],
    );
});

test('MAP-02 prioritize remaining distance over progress and retarget after a kill', () => {
    const b = fight();
    const [west, east] = b.fieldMap.roads;
    const a = { ...enemy(west, west.length - 60), route: 0 };
    const z = { ...enemy(east, east.length - 45, 0, 100, 2), route: 1 };
    assert.ok(a.s > z.s);
    const pick = () =>
        b.targeting.selectTarget(
            b.stand(1),
            rules.heroes.find((h) => h.heroId === 'hua'),
            [a, z],
        );
    assert.equal(pick(), z);
    z.hp = 0;
    assert.equal(pick(), a);
});

test('MAP-02 all 14 waves share 274 unique spawns, pooled enemies switch routes and choices wait for both sides', () => {
    const b = fight();
    assert.deepEqual(b.level.waves, beforeTwin.stages[4].waves);
    const seen = new Set(),
        choices = [];
    let bosses = 0;
    b.onBoss = () => bosses++;
    b.onKill = (e) => {
        assert.ok(!seen.has(e.id));
        seen.add(e.id);
    };
    for (const [wave, counts] of b.level.waves.entries()) {
        assert.equal(b.wave, wave);
        const plan = b.plan;
        assert.deepEqual(
            counts.map((_, kind) => plan.filter((s) => s.kind === kind).length),
            counts,
        );
        assert.equal(plan.at(-1).at, b.level.span);
        for (const [i, s] of plan.entries()) {
            assert.equal(s.route, (i + wave) % 2);
            if (i % 2) assert.equal(s.at, plan[i - 1].at);
        }
        let spawned = 0;
        for (let i = 0; i < 900 && b.wave === wave && !b.over; i++) {
            if (b.mode === 'choice') {
                choices.push(wave + 1);
                assert.equal(spawned, plan.length);
                assert.equal(b.mobs.length, 0);
                b.choose(b.options[0]);
                break;
            }
            b.tick(dt);
            for (const e of b.mobs) {
                const s = plan[spawned++];
                assert.deepEqual([e.kind, e.route], [s.kind, s.route]);
                e.hp = 0;
            }
        }
        assert.equal(spawned, plan.length);
    }
    assert.deepEqual([b.mode, b.kills, seen.size, bosses, choices], ['win', 274, 274, 1, [2, 4]]);
});

test('MAP-02 final boss kill waits for the other route and a lethal last leak takes precedence', () => {
    for (const outcome of ['kill', 'leak', 'fatal']) {
        const b = fight();
        b.wave = 13;
        b.leaks = Array(14).fill(0);
        b.plan = [
            { at: 0, kind: 4, route: 0 },
            { at: 0, kind: 0, route: 1 },
        ];
        b.tick(dt);
        b.mobs[0].hp = 0;
        b.tick(dt);
        assert.deepEqual([b.mode, b.kills, b.bossDead], ['fight', 1, true]);
        const last = b.mobs[0];
        last.s = b.fieldMap.roads[1].length - 0.01;
        if (outcome === 'kill') last.hp = 0;
        if (outcome === 'fatal') b.gate = 1;
        b.tick(dt);
        b.tick(dt);
        assert.equal(b.mode, outcome === 'fatal' ? 'loss' : 'win');
        assert.deepEqual([b.kills, b.leaks[13]], outcome === 'kill' ? [2, 0] : [1, 1]);
        assert.equal(b.earned, rules.enemies[4].reward + (outcome === 'kill' ? rules.enemies[0].reward : 0));
    }
});
test('MAP-02 fifth stage defeat, retry, simultaneous restart and abandon leave progress intact', () => {
    const { app, tap, drag, data } = scene(structuredClone(require('../docs/v13/m4-01/fresh.json').progress));
    app.stage = 4;
    app.newGame(1);
    app.render();
    const before = structuredClone(app.profile);
    function start() {
        tap([196, 1214]);
        drag(app.b.field, 0);
        tap([544, 1214]);
        app.update(0.1);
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
        ['twin-pass', 0, 0, 0, 0],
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

test('MAP-02 seed 1 clears both lanes without leaks using the campaign opening', () => {
    const { campaignPlan, reinforceCampaign } = require('./fixtures.cjs');
    const { randomStream } = require('../temp/test/Battle.js');
    const plan = campaignPlan(4);
    const b = new Battle(rules, 4, plan.adviser, randomStream(1));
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
        ['win', 274, Array(14).fill(0), 1000, 55],
    );
});

test('PROD-03.3 both twin approaches follow the painted road and all 12 posts accept drops', async () => {
    const { app, drag } = scene({ guided: true, cleared: 4 });
    app.stage = 4;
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
    assert.equal(b.fieldMap.map.backgroundRef, 'streams');
});
