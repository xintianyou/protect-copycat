const test = require('node:test');
const assert = require('node:assert/strict');
const { Targeting } = require('../temp/test/Targeting.js');
const { Road } = require('../temp/test/BattleMap.js');
const { beforeAscent: rules, beforeWuHua, enemy } = require('./fixtures.cjs');
const { compare, coverage } = require('../tools/compare-maps.cjs');

const original = structuredClone(rules);
const report = compare(rules);
const [pass, ridge, ridgeRear, passRear] = report.runs;

test('M2-05 replays the same 19 spawns, builds and rewards without changing campaign data', () => {
    assert.deepEqual(rules, original);
    assert.deepEqual(compare(rules), report);
    const level = rules.stages.find((s) => s.levelId === report.source);
    const counts = level.waves[report.wave - 1];
    assert.equal(report.spawns.length, 19);
    for (const [i, e] of report.enemies.entries()) {
        assert.equal(report.spawns.filter((s) => s.enemy === e.enemyId).length, counts[i] ?? 0);
        assert.equal(e.hp, Math.round(rules.enemies[i].hp * level.hp));
        assert.equal(e.reward, rules.enemies[i].reward);
    }
    for (const [i, s] of report.spawns.entries()) {
        assert.ok(Math.abs(s.planned - (i * level.span) / 18) < 0.001);
        assert.ok(s.actual >= s.planned && s.actual - s.planned <= 1 / 30 + 0.001);
    }
    for (const run of report.runs) {
        assert.equal(run.adviser, 'wu-yong');
        assert.deepEqual(run.buffs, []);
        assert.deepEqual(Object.fromEntries(Object.entries(run.heroes).map(([id, h]) => [id, h.level])), {
            lin: 2,
            li: 1,
            'wu-song': 1,
            hua: 1,
        });
        assert.equal(run.kills + run.leaks.length, 19);
        assert.ok(run.heroes.lin.hits > run.heroes.lin.attacks, 'count secondary pierce hits');
    }
});

test('M2-05 computed coverage matches live targeting across both roads, including re-entry', () => {
    assert.equal(pass.heroes.lin.ranges.length, 2);
    for (const run of report.runs) {
        const map = rules.maps.find((m) => m.mapId === run.mapId);
        const road = new Road(map.path.nodes);
        const targeting = new Targeting(road);
        for (const [id, h] of Object.entries(run.heroes)) {
            const origin = map.slots.find((p) => p.slotId === h.slotId);
            const hero = rules.heroes.find((v) => v.heroId === id);
            const ranges = coverage(road, origin, h.reach);
            for (let s = 0; s < road.length; s += 1) {
                const eligible = targeting.selectTarget(origin, hero, [enemy(road, s)]);
                assert.equal(
                    ranges.some(([a, z]) => a <= s && s <= z),
                    !!eligible,
                    h.slotId + ' at ' + s,
                );
            }
        }
    }
});

test('M2-05 moving only 武松 to the return arm stops the ridge boss, but delays the pass kill', () => {
    for (const [front, rear] of [
        [ridge, ridgeRear],
        [pass, passRear],
    ]) {
        assert.equal(front.mapId, rear.mapId);
        const changed = Object.keys(front.heroes).filter(
            (id) => front.heroes[id].slotId !== rear.heroes[id].slotId,
        );
        assert.deepEqual(changed, ['wu-song']);
    }
    const front = ridge.heroes['wu-song'],
        rear = ridgeRear.heroes['wu-song'];
    assert.equal(front.bossSeconds, rear.bossSeconds);
    assert.deepEqual([front.bossHits, rear.bossHits], [2, 6]);
    assert.ok(ridge.strikes.some((e) => e.bossInReach && e.enemy !== 'boss'));
    assert.ok(ridgeRear.strikes.every((e) => e.enemy === 'boss'));
    const oldRidge = compare(beforeWuHua).runs[1];
    assert.equal(oldRidge.result, 'loss');
    assert.equal(oldRidge.leaks.length, 1);
    const leak = oldRidge.leaks[0];
    assert.equal(leak.enemy, 'boss');
    assert.equal(leak.s, ridge.length);
    // M4-17 now saves the front layout too.
    assert.deepEqual([leak.x, leak.y, leak.time, leak.hp], [180, 88, 66, 19]);
    assert.ok(ridgeRear.bossKill.time < leak.time && ridgeRear.bossKill.s < leak.s);
    assert.deepEqual([ridge.bossKill.time, ridgeRear.bossKill.time], [65.567, 62.6]);
    for (const run of [ridge, ridgeRear, pass, passRear]) {
        assert.equal(run.result, 'win');
        assert.equal(run.gate, rules.gate);
        assert.deepEqual(run.leaks, []);
    }
    assert.ok(pass.bossKill.time < passRear.bossKill.time);
    assert.equal(passRear.heroes['wu-song'].bossSeconds, 0);
});
