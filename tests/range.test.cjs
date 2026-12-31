const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle } = require('../temp/test/Battle.js');
const { effectiveReach } = require('../temp/test/Targeting.js');
const { rules, beforeLoop, enemy } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const { compareRanges } = require('../tools/compare-ranges.cjs');

const kind = (id) => rules.heroes.findIndex((h) => h.heroId === id);
const hua = kind('hua'),
    lin = kind('lin');

test('UX-02 花荣 has the longest effective range and only hits a single threat through the edge', () => {
    const arrow = rules.heroes[hua],
        spear = rules.heroes[lin];
    assert.deepEqual([effectiveReach(arrow), effectiveReach(spear)], [380, 360]);
    assert.ok(rules.heroes.every((h) => h === arrow || effectiveReach(h) < effectiveReach(arrow)));
    for (const distance of [359.99, 360, 360.01, 379.99, 380, 380.01]) {
        const b = new Battle(rules);
        const post = b.stand(9);
        const edge = { ...enemy(b.road, 800), x: post.x + distance, y: post.y };
        const nearer = { ...enemy(b.road, 600, 0, 100, 2), x: post.x + 100, y: post.y };
        b.mobs = [nearer, edge];
        assert.equal(b.range(9, lin).target, distance <= 360 ? edge : nearer);
        assert.equal(b.range(9, hua).target, distance <= 380 ? edge : nearer);
        b.recruit();
        b.slots[b.field].kind = hua;
        b.move(b.field, 9);
        b.start();
        b.plan = [];
        b.tick(1 / 30);
        assert.deepEqual([nearer.hp, edge.hp], distance <= 380 ? [100, 63] : [63, 100]);
    }
});

test('UX-02 on all three stages, the extra reach picks a later threat over a closer one', () => {
    for (const [stage, id, early, late] of [
        [0, 'post-10', 650, 1590],
        [1, 'east-ledge', 197, 930],
        [2, 'post-11', 700, 1525],
    ]) {
        const b = new Battle(beforeLoop, stage);
        const slot = b.fieldMap.slots.findIndex((p) => p.slotId === id);
        const a = enemy(b.road, early),
            z = enemy(b.road, late, 0, 100, 2);
        const origin = b.stand(slot);
        const distance = Math.hypot(origin.x - z.x, origin.y - z.y);
        assert.ok(distance > 370 && distance < 380);
        b.mobs = [a, z];
        assert.equal(b.range(slot, lin).target, a);
        assert.equal(b.range(slot, hua).target, z);
        b.recruit();
        b.slots[b.field].kind = hua;
        b.move(b.field, slot);
        b.start();
        b.plan = [];
        b.tick(1 / 30);
        assert.deepEqual([a.hp, z.hp], [100, 63]);
        z.hp = 0;
        assert.equal(b.range(slot, hua).target, a);
    }
});

test('UX-02 the hero list and tap preview use the shorter of spear length and reach', () => {
    const config = structuredClone(rules);
    config.heroes[lin].length = 330;
    const { app, b, tap, slot, labels } = scene({ guided: true }, config);
    b.recruit();
    b.slots[b.field].kind = lin;
    b.move(b.field, 0);
    const circles = [];
    app.p.ring = (x, y, r, color) => {
        if (color === '#edffed') circles.push(r);
    };
    tap(slot(0));
    assert.deepEqual(circles, [330 * app.mapScale]);
    app.home();
    app.render();
    tap([496, 1155]);
    assert.match(labels(), /林冲.*射程 330.*花荣.*射程 380/);
});

test('UX-02 preserves the archived four runs and compares single changes on identical waves', () => {
    const before = structuredClone(rules);
    const { variants, selected } = compareRanges();
    assert.deepEqual(rules, before);
    const base = variants[0];
    assert.deepEqual([base.hua, base.lin, base.wave7[1].bossReachedHp], [341, 360, 131]);
    const current = variants.find((x) => x.hua === selected.hua && x.lin === selected.lin);
    assert.ok(current);
    for (const variant of variants) {
        assert.ok(variant.hua === base.hua || variant.lin === base.lin);
        for (const run of variant.fullRidge) assert.deepEqual(run.buffs, base.fullRidge[0].buffs);
    }
    assert.deepEqual(
        current.fullRidge.map((r) => r.result),
        ['loss', 'win'],
    );
    assert.deepEqual(
        current.wave7.map((r) => r.huaBossHits),
        [20, 19, 16, 21],
    );
    for (const [i, stage] of current.archerCoverage.entries()) {
        const posts = Object.entries(stage.postsPct);
        assert.equal(posts.length, [15, 13, 13, 12, 12, 12][i]);
        assert.ok(posts.every(([id, pct]) => pct > base.archerCoverage[i].postsPct[id] && pct < 100));
    }
    assert.ok(!('post-4' in current.archerCoverage[2].postsPct));
    assert.ok(!('post-13' in current.archerCoverage[2].postsPct));
});
