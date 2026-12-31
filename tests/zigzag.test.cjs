const test = require('node:test');
const assert = require('node:assert/strict');
const { beforeChapter: rules, enemy } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const { Battle } = require('../temp/test/Battle.js');
const { Targeting, effectiveReach } = require('../temp/test/Targeting.js');

test('MAP-01 all twelve posts clear the road, reach traffic and reject touches outside their rims', () => {
    const { app } = scene({ cleared: 5 }, rules);
    app.stage = 5;
    app.newGame(1);
    app.render();
    const { slots, distances, map } = app.b.fieldMap;
    assert.equal(slots.length, 12);
    const shortest = Math.min(...rules.heroes.map(effectiveReach));
    for (const [i, p] of slots.entries()) {
        assert.ok(distances[i] > p.radius + map.path.width / 2 && distances[i] < shortest, p.slotId);
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]) {
            const at = (r) => app.at(app.screen({ x: p.x + dx * r, y: p.y + dy * r }));
            assert.equal(at(p.radius - 1), i);
            assert.equal(at(p.radius + 1), -1);
        }
    }
});

test('MAP-01 upper elbow covers three legs and prioritizes the last leg over closer traffic', () => {
    const b = new Battle(rules, 5);
    const t = new Targeting(b.road);
    const top = enemy(b.road, 185),
        mid = enemy(b.road, b.road.length / 2, 0, 100, 2),
        bottom = enemy(b.road, b.road.length - 205, 0, 100, 3);
    const pick = (id, hero, ...mobs) =>
        t.selectTarget(
            b.fieldMap.slots.find((s) => s.slotId === id),
            rules.heroes.find((h) => h.heroId === hero),
            mobs,
        );
    for (const e of [top, mid, bottom]) assert.equal(pick('upper-elbow', 'hua', e), e);
    assert.equal(pick('entry-watch', 'hua', bottom), undefined);
    assert.equal(pick('upper-elbow', 'hua', mid, bottom, top), bottom);
    assert.equal(pick('upper-elbow', 'wu-song', mid, top), top);
    bottom.hp = 0;
    assert.equal(pick('upper-elbow', 'hua', mid, bottom, top), mid);
});

test('MAP-01 a soldier walks both turns to the gate once, a last-frame kill pays once instead', () => {
    const b = new Battle(rules, 5);
    const { road } = b;
    const nodes = b.fieldMap.map.path.nodes;
    const hits = [],
        kills = [];
    b.onLeak = (e) => hits.push(e.id);
    b.onKill = (e, gold) => kills.push([e.id, gold]);
    b.mode = 'fight';
    b.plan = [{ at: 0, kind: 0 }];
    const gate = b.gate,
        coins = b.coins;
    const passed = [];
    let last = 0;
    for (let i = 0; i < 3000 && b.mode === 'fight'; i++) {
        b.tick(1 / 30);
        const e = b.mobs[0];
        if (!e) break;
        assert.ok(e.s > last);
        last = e.s;
        const n = nodes[passed.length];
        if (n && Math.hypot(n.x - e.x, n.y - e.y) < 4) passed.push(n.nodeId);
    }
    assert.deepEqual(passed, ['entry', 'upper', 'descent', 'foot', 'lower', 'gate']);
    assert.equal(b.mode, 'break');
    assert.equal(hits.length, 1);
    assert.equal(b.gate, gate - rules.enemies[0].hit);
    assert.equal(b.coins, coins);
    b.mode = 'fight';
    b.plan = [];
    b.mobs = [enemy(road, road.length - 0.01, 0, 1, 999)];
    b.slots[b.fieldMap.slots.findIndex((p) => p.slotId === 'gate-watch')] = {
        id: 2,
        kind: 2,
        level: 1,
        cd: 0,
    };
    b.tick(1 / 30);
    b.tick(1 / 30);
    assert.equal(b.mobs.length, 0);
    assert.equal(kills.length, 1);
    assert.equal(kills[0][0], 999);
    assert.equal(b.coins, coins + kills[0][1]);
    assert.ok(kills[0][1] > 0);
    assert.equal(b.kills, 1);
    assert.equal(hits.length, 1);
    assert.equal(b.gate, gate - rules.enemies[0].hit);
});
