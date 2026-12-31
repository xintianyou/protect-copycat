const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, validate, randomStream } = require('../temp/test/Battle.js');
const { Road } = require('../temp/test/BattleMap.js');
const { Targeting } = require('../temp/test/Targeting.js');
const { rules, targets, previewLayout, enemy } = require('./fixtures.cjs');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b);
const road = new Battle(rules).road;
test('M1 map references, endpoints, footprint, curve and overlap errors identify stage and field', () => {
    for (const [field, corrupt] of [
        ['mapId', (_, r) => (r.maps = [])],
        ['mapId', (m, r) => r.maps.push(m)],
        ['chapterId', (m) => (m.chapterId = 4)],
        ['backgroundRef', (m) => (m.backgroundRef = m.artRefs.gate)],
        ['backgroundRef', (m) => (m.backgroundRef = m.artRefs.slot)],
        ['artRefs', (m) => (m.artRefs.slot = '')],
        ['size', (m) => (m.size.width = Infinity)],
        ['width', (m) => (m.path.width = 111)],
        ['entranceNodeId', (m) => (m.entranceNodeId = 'ridge')],
        ['gateNodeId', (m) => (m.gateNodeId = 'turn')],
        ['nodes', (m) => (m.path.nodes.length = 1)],
        ['nodeId', (m) => (m.path.nodes[2].nodeId = 'entry')],
        ['nodes', (m) => (m.path.nodes[1].x = 196)],
        ['type', (m) => delete m.path.nodes[4].type],
        ['control', (m) => delete m.path.nodes[2].control],
        ['nodes', (m) => (m.path.nodes[2].control.x = 910)],
        ['nodes', (m) => (m.path.nodes = [m.path.nodes[0], m.path.nodes.at(-1)])],
        ['nodes', (m) => Object.assign(m.path.nodes.at(-1), { x: 366, y: 684 })],
        ['slots', (m) => (m.slots[0].slotId = 'post-2')],
        ['slots', (m) => (m.slots[0].x = 10)],
        ['slots', (m) => (m.slots[0].x = '695')],
        ['slots', (m) => m.slots.forEach((p) => (p.enabled = false))],
        ['slots', (m) => Object.assign(m.slots[0], { x: 430, y: 110 })],
        // Interior of the quadratic, outside both node exclusion circles.
        ['slots', (m) => Object.assign(m.slots[0], { x: 143, y: 134 })],
        ['slots', (m) => Object.assign(m.slots[0], { x: 666, y: 190 })],
        ['slotOverrides', (_, r) => (r.stages[0].slotOverrides = { missing: false })],
    ]) {
        const raw = structuredClone(rules);
        corrupt(raw.maps[0], raw);
        assert.throws(() => validate(raw), new RegExp('liangshan.*s-pass.*' + field), field);
    }
});
test('all 15 posts clear the full road and are reachable by melee, overrides never mutate the template', () => {
    const cfg = structuredClone(rules);
    cfg.maps[0].slots[0].enabled = false;
    cfg.stages[0].slotOverrides = { 'post-1': true };
    const b = new Battle(validate(cfg));
    assert.equal(b.field, 15);
    assert.equal(b.slots.length, 20);
    for (const p of b.fieldMap.slots) {
        const d = road.clearance(p);
        assert.ok(d >= p.radius + 56 && d < 157);
    }
    delete cfg.stages[0].slotOverrides;
    assert.equal(new Battle(cfg).field, 14);
    assert.equal(cfg.maps[0].slots[0].enabled, false);
    const both = b.stand(6);
    assert.ok(
        [500, 700].every(
            (s) =>
                Math.hypot(road.sample(road.length - s).x - both.x, road.sample(road.length - s).y - both.y) <
                183,
        ),
    );
});
test('M2-01 preview preserves the seed-17 order and resolves enabled IDs on another map', () => {
    const cfg = structuredClone(rules);
    const first = previewLayout(cfg, cfg.campaign[0]);
    assert.deepEqual(
        first.ids,
        [4, 7, 14, 11, 6, 10, 3, 13, 5, 2, 9, 8, 12, 1, 15].map((n) => 'post-' + n),
    );
    const other = structuredClone(first.map);
    other.mapId = 'test-map';
    other.slots.reverse();
    for (const p of other.slots) p.slotId = 'alternate-' + p.slotId;
    other.slots[0].enabled = false;
    cfg.maps.unshift(other);
    Object.assign(cfg.stages[1], {
        mapId: other.mapId,
        slotOverrides: {
            'alternate-post-15': true,
            'alternate-post-14': false,
            'alternate-post-2': false,
        },
    });
    const b = new Battle(validate(cfg), 1);
    const second = previewLayout(cfg, b.level.levelId);
    assert.equal(second.map.mapId, 'test-map');
    assert.equal(second.ids.length, 13);
    assert.deepEqual(
        second.ids,
        targets(b.fieldMap).map((i) => b.stand(i).slotId),
    );
    assert.deepEqual(second.post('alternate-post-15'), b.stand(0));
    assert.throws(() => second.post('alternate-post-14'), /test-map.*alternate-post-14/);
    assert.throws(() => second.post('post-4'), /test-map.*post-4/);
    assert.deepEqual(previewLayout(cfg, cfg.campaign[0]).ids, first.ids);
});
test('line and quadratic arc length, unequal parameter intervals, multi-node advance and endpoint clamp', () => {
    const r = new Road([
        { nodeId: 'a', x: 0, y: 0 },
        { nodeId: 'b', x: 10, y: 0, type: 'line' },
        { nodeId: 'c', x: 110, y: 100, type: 'quadratic', control: { x: 110, y: 0 } },
        { nodeId: 'd', x: 110, y: 120, type: 'line' },
        { nodeId: 'e', x: 150, y: 120, type: 'line' },
    ]);
    assert.ok(Math.abs(r.length - 232.3225) < 0.05);
    assert.deepEqual(r.sample(7), { x: 7, y: 0 });
    const q = r.sample(10 + (r.length - 70) / 4);
    assert.ok(Math.abs(q.x - 50.1) < 0.2 && Math.abs(q.y - 5.1) < 0.2);
    const s = r.advance(6, r.length - 16);
    assert.deepEqual(r.sample(s), { x: 140, y: 120 });
    close(r.remainingDistance(s), 10);
    assert.equal(r.advance(s, 999), r.length);
    assert.deepEqual(r.sample(r.length + 10), { x: 150, y: 120 });
});
test('all six enemy kinds share the entrance, follow effective speed around curves and leak once', () => {
    for (const [kind, data] of rules.enemies.slice(0, 6).entries()) {
        const b = new Battle(rules);
        b.mode = 'fight';
        b.plan = [{ kind, at: 0 }];
        b.buffs = [3];
        b.tick(1 / 30);
        const e = b.mobs[0];
        close(e.s, (data.speed * 0.85) / 30);
        close(e.x, 196 + e.s);
        e.s = road.points[1].s - 0.01;
        e.left = 1 / 30;
        e.slow = 0.4;
        const before = e.s;
        b.tick(1 / 30);
        close(e.s, before + (data.speed * 0.6) / 30);
        b.tick(1 / 30);
        close(e.s, before + (data.speed * 1.45) / 30);
        assert.deepEqual({ x: e.x, y: e.y }, road.sample(e.s));
        let events = 0;
        b.onLeak = () => events++;
        e.s = road.length - 0.001;
        b.tick(0.1);
        b.tick(0.1);
        assert.equal(events, 1);
        assert.equal(b.mobs.length, 0);
        assert.equal(b.earned, 0);
        assert.equal(b.gate, 1000 - data.hit);
        assert.equal(b.bossReached, kind === 4);
    }
});
test('stable and variable frames agree on every leak time, pause and background freeze movement', () => {
    function run(frames) {
        const b = new Battle(rules, 0, null, randomStream(17));
        b.recruit();
        b.move(15, 6);
        b.start();
        b.move(6, 15);
        const leaks = [];
        b.onLeak = () => leaks.push(b.elapsed);
        for (let i = 0; i < 90; i++) b.tick(1 / 30);
        const snapshot = structuredClone(b.mobs);
        b.paused = true;
        b.tick(8);
        b.hide();
        b.tick(8);
        b.show();
        b.tick(8);
        assert.deepEqual(b.mobs, snapshot);
        b.paused = false;
        for (let i = 0; i < 20000 && !b.over; i++) b.tick(frames[i % frames.length]);
        assert.equal(b.mode, 'loss');
        assert.equal(b.kills, 0);
        assert.equal(leaks.length, 15);
        close(leaks[0], Math.ceil((road.length / 53) * 30) / 30);
        return [b.elapsed, b.leaks, b.gate, leaks];
    }
    assert.deepEqual(run([1 / 60]), run([0.011, 0.048, 0.016, 0.138, 0.023]));
});
const origin = { x: 0, y: 0 };
const aim = new Targeting(road);
const at = (x, y, s, id) => ({ ...enemy(road, s, 0, 500, id), x, y });
const [lu, lin, wu, hua, li] = rules.heroes;
test('U-turn: nearest to hero and closest in a straight line to gate is not the largest threat', () => {
    const u = new Road(
        [
            [0, 0],
            [0, 150],
            [60, 150],
            [60, 0],
        ].map(([x, y], i) => ({ nodeId: String(i), x, y, ...(i && { type: 'line' }) })),
    );
    const a = new Targeting(u),
        hero = { x: -20, y: 0 },
        first = enemy(u, 1),
        later = enemy(u, 265, 0, 100, 2);
    const list = [later, first];
    assert.ok(Math.hypot(first.x - 60, first.y) < Math.hypot(later.x - 60, later.y));
    for (const h of [lu, wu, li]) assert.equal(a.selectTarget(hero, h, list), first);
    for (const h of [lin, hua]) assert.equal(a.selectTarget(hero, h, list), later);
    for (const changed of [{ x: 999 }, { s: u.length }, { hp: 0 }, { s: -1 }])
        assert.equal(a.selectTarget(hero, hua, [{ ...later, ...changed }, first]), first);
    assert.equal(a.selectTarget(hero, hua, []), undefined);
    assert.equal(a.selectTarget(hero, wu, [{ ...first, id: 2 }, first]), first);
    assert.equal(a.selectTarget(hero, wu, [first, { ...first, s: 2, id: 3 }]).id, 3);
});
test('shock and axes apply different centers, a hard reach boundary, deduplication and target caps', () => {
    const target = at(70, 0, 100, 1);
    const mobs = [
        at(167.01, 0, 140, 5),
        at(-100, 0, 130, 3),
        at(167, 0, 150, 4),
        target,
        at(100, 0, 120, 2),
        target,
    ];
    const ids = (h) => aim.resolveHits(origin, h, target, mobs).map((e) => e.id);
    assert.deepEqual(ids(lu), [1, 2, 4]);
    assert.deepEqual(ids(li), [1, 3, 2, 4, 5]);
    assert.deepEqual(ids({ ...li, limit: 2 }), [1, 3]);
    assert.deepEqual(ids(wu), [1]);
    assert.equal(aim.selectTarget(origin, { ...li, radius: 60 }, mobs), undefined);
    assert.deepEqual(aim.resolveHits(origin, lu, target, []), []);
});
test('pierce keeps the primary target, checks front, projection, half-width, reach, order and cap', () => {
    const target = at(260, 0, 600, 1);
    const mobs = [
        target,
        at(20, 26, 70, 3),
        at(20, -26, 10, 2),
        at(-1, 0, 80, 4),
        at(60, 26.01, 90, 5),
        at(360, 0, 100, 6),
        at(360, 1, 110, 7),
        at(0, 0, 120, 8),
        at(300, 0, 130, 9),
        target,
    ];
    const ids = (h) => aim.resolveHits(origin, h, target, mobs).map((e) => e.id);
    assert.deepEqual(ids(lin), [1, 2, 3, 9, 6]);
    assert.deepEqual(ids({ ...lin, limit: 3 }), [1, 2, 3]);
    assert.deepEqual(ids({ ...lin, length: 260 }), [1, 2, 3]);
    assert.deepEqual(ids({ ...lin, length: 259 }), []);
    assert.equal(aim.selectTarget(origin, { ...lin, length: 259 }, [target]), undefined);
    for (const changed of [{ width: 0 }, { length: NaN }, { priority: 'bad' }, { direction: 'bad' }]) {
        const c = structuredClone(rules);
        Object.assign(c.heroes[1], changed);
        assert.throws(() => validate(c));
    }
});
test('an actual return segment is pierced and an intervening bend is outside the strip', () => {
    const r = new Road([
        { nodeId: 'a', x: 60, y: -80 },
        { nodeId: 'b', x: 60, y: 100, type: 'line' },
        { nodeId: 'c', x: 180, y: 100, type: 'line' },
        { nodeId: 'd', x: 180, y: -80, type: 'line' },
    ]);
    const select = new Targeting(r),
        list = [enemy(r, 80, 0, 200, 1), enemy(r, 245, 0, 200, 2), enemy(r, 400, 0, 200, 3)];
    const primary = select.selectTarget(origin, lin, list);
    assert.deepEqual(
        select.resolveHits(origin, lin, primary, list).map((e) => e.id),
        [3, 1],
    );
});
test('repeated shock refreshes its slow and attacks use only live targets, including after swaps', () => {
    const b = new Battle(rules, 0, null, () => 0);
    b.recruit();
    b.move(15, 14);
    b.start();
    b.plan = [];
    const e = enemy(road, 10, 0, 500);
    b.mobs = [e];
    b.tick(1 / 30);
    assert.equal(e.hp, 452);
    close(e.left, lu.duration - 1 / 30);
    e.left = 0.2;
    b.slots[14].cd = 0;
    b.tick(1 / 30);
    close(e.left, lu.duration - 1 / 30);
    assert.equal(e.hp, 404);
    b.move(14, 0);
    assert.equal(b.range(0, 0).target, undefined);
    b.tick(0.1);
    assert.equal(e.hp, 404);
});

test('M1 measured travel times and melee coverage along the S path', () => {
    const timings = [];
    for (const [kind, data] of rules.enemies.slice(0, 6).entries()) {
        const b = new Battle(rules, 0, null);
        b.mode = 'fight';
        b.plan = [{ kind, at: 0 }];
        while (b.mode === 'fight' && b.elapsed < 100) b.tick(1 / 30);
        assert.equal(b.leaks[0], 1);
        assert.equal(b.earned, 0);
        close(b.elapsed, Math.ceil((road.length / data.speed) * 30) / 30);
        timings.push([data.enemyId, b.elapsed.toFixed(2)]);
    }
    const posts = new Battle(rules).fieldMap.slots;
    const samples = posts.map(() => 0);
    for (let i = 0; i < road.length * 10; i++) {
        const point = road.sample(i / 10);
        posts.forEach((p, j) => {
            if (Math.hypot(point.x - p.x, point.y - p.y) <= wu.reach) samples[j]++;
        });
    }
    assert.ok(samples.every((n) => n > 0));
    const durations = samples.map((n) => (n / (10 * rules.enemies[0].speed)).toFixed(2));
    console.log('M1 length', road.length.toFixed(2), 'unopposed gate seconds', JSON.stringify(timings));
    console.log('M1 Wu Song coverage seconds by post', durations.join(', '));
});

test('M1 recycled mobs restart at the entrance without stale slow or a duplicate reward', () => {
    const b = new Battle(rules);
    b.mode = 'fight';
    b.plan = [
        { kind: 0, at: 0 },
        { kind: 2, at: 0.1 },
    ];
    b.tick(1 / 30);
    const old = b.mobs[0],
        id = old.id;
    Object.assign(old, { hp: 0, slow: 0.4, left: 1 });
    b.tick(1 / 30);
    assert.equal(b.kills, 1);
    assert.equal(b.mobs.length, 0);
    b.tick(1 / 30);
    const fresh = b.mobs[0];
    assert.equal(fresh, old);
    assert.ok(fresh.id > id);
    assert.equal(fresh.kind, 2);
    assert.equal(fresh.hp, 120);
    assert.equal(fresh.slow, 0);
    assert.ok(fresh.left <= 0);
    close(fresh.s, 89 / 30);
    assert.equal(b.kills, 1);
    assert.equal(b.earned, 28);
});
