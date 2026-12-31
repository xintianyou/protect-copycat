const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle } = require('../temp/test/Battle.js');
const { Targeting } = require('../temp/test/Targeting.js');
const { rules, fourBuffs, enemy } = require('./fixtures.cjs');

const { playRidge } = require('../tools/compare-ranges.cjs');

const stage = rules.campaign.indexOf('birthday-gifts');
const post = (b, id) => {
    const i = b.fieldMap.slots.findIndex((p) => p.slotId === id);
    assert.notEqual(i, -1, id);
    return i;
};

test('M2-03 黄泥冈 has two opposing arms, boss clearance and 13 melee-accessible posts', () => {
    const b = new Battle(rules, stage);
    const { map, road, slots, distances } = b.fieldMap;
    assert.equal(map.mapId, 'yellow-ridge');
    assert.equal(map.name, '黄泥冈');
    assert.equal(map.backgroundRef, 'ridge');
    assert.equal(b.field, 13);
    assert.equal(b.slots.length - b.field, 5);
    assert.equal(b.level.waves.length, 7);
    assert.ok(map.path.width >= rules.enemies.find((e) => e.enemyId === 'boss').size);
    const start = road.sample(0),
        bottom = road.sample(road.length / 2),
        end = road.sample(road.length);
    assert.ok(start.x > bottom.x && bottom.x > end.x);
    assert.ok(start.y < bottom.y && end.y < bottom.y);
    assert.ok(road.sample(100).y > start.y && road.sample(road.length - 100).y > end.y);
    const nearestReach = Math.min(...rules.heroes.map((h) => h.reach));
    for (const [i, p] of slots.entries()) {
        assert.ok(distances[i] > map.path.width / 2 + p.radius, p.slotId);
        assert.ok(distances[i] < nearestReach, p.slotId);
        for (const q of slots.slice(0, i)) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > p.radius + q.radius);
    }
});

test('M2-03 inward archer covers both arms, prefers return traffic and axe hits around the bend', () => {
    const b = new Battle(rules, stage);
    const t = new Targeting(b.road);
    const hero = (id) => rules.heroes.find((h) => h.heroId === id);
    const from = (id) => b.stand(post(b, id));
    const incoming = enemy(b.road, 197),
        returning = enemy(b.road, b.road.length - 197, 0, 100, 2);
    const pick = (slot, kind, ...mobs) => t.selectTarget(from(slot), hero(kind), mobs);
    assert.equal(pick('east-ledge', 'hua', incoming), incoming);
    assert.equal(pick('east-ledge', 'hua', incoming, returning), returning);
    assert.equal(pick('east-pine', 'hua', returning), undefined);
    assert.equal(pick('east-ledge', 'wu-song', returning), undefined);
    assert.equal(pick('west-ledge', 'wu-song', incoming), undefined);
    const last = enemy(b.road, b.road.length - 1);
    assert.equal(pick('gate-watch', 'wu-song', last), last);
    const group = [-80, 0, 80].map((offset, i) => enemy(b.road, b.road.length / 2 + offset, 0, 100, i + 1));
    const target = pick('bend', 'li', ...group);
    assert.equal(target, group[1]);
    assert.equal(t.resolveHits(from('bend'), hero('li'), target, group).length, 3);
});

test('M2-03 seven waves: cross-arm shots land and changing only 武松 can stop the boss', () => {
    const cross = playRidge(rules, 'west-turn', 'east-ledge');
    assert.equal(cross.b.bossReached, true);
    assert.ok(cross.attacks.outbound && cross.attacks.return);
    // BAL-01.1: five opening draws alone no longer stop the boss, even with fury.
    const current = playRidge(rules, 'east-ledge', 'west-pine');
    assert.deepEqual(
        current.b.buffs.map((i) => rules.buffPool[i]),
        ['fury', 'wealth'],
    );
    assert.equal(current.b.bossReached, true);
    const front = playRidge(fourBuffs, 'east-ledge', 'west-pine');
    const rear = playRidge(fourBuffs, 'west-ledge', 'west-pine');
    assert.deepEqual(front.b.buffs, rear.b.buffs);
    assert.equal(front.b.bossReached, true);
    assert.equal(front.b.mode, 'loss');
    assert.ok(rear.attacks.boss > front.attacks.boss);
    assert.equal(rear.b.mode, 'win');
    assert.equal(rear.b.gate, rules.gate);
});

test('PROD-03.3 wine stall clears all thirteen drag targets and the painted road matches the route', async () => {
    const { app, drag } = require('./scene.cjs').scene({ guided: true, cleared: 1 });
    app.stage = 1;
    app.newGame(1);
    const b = app.b;
    let sign;
    app.p.text = (name, x, y) => {
        if (name === '酒') sign = { x, y };
    };
    app.render();
    assert.equal(sign, undefined); // The flag is printed on the terrain.
    b.recruit();
    for (const [i, s] of b.fieldMap.slots.entries()) {
        // Conservative bounds for the flag, upper roof, eaves and counter.
        for (const [left, top, right, bottom] of [
            [354, 40, 406, 159],
            [343, 144, 417, 165],
            [331, 165, 429, 197],
            [341, 197, 419, 229],
        ]) {
            const dx = Math.max(0, left - s.x, s.x - right),
                dy = Math.max(0, top - s.y, s.y - bottom);
            assert.ok(Math.hypot(dx, dy) > s.radius, s.slotId);
        }
        drag(b.field, i);
        assert.ok(b.slots[i], s.slotId);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});
