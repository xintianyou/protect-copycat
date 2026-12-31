const test = require('node:test');
const assert = require('node:assert/strict');
const { rules } = require('./fixtures.cjs');
const { Battle, randomStream } = require('../temp/test/Battle.js');
const { postOrder, play, simulate, summarize, seeds, strategies } = require('../tools/compare-balance.cjs');

test('UX-03 both layouts use each enabled post once, in road order or spaced apart', () => {
    for (const stage of rules.stages.keys()) {
        const b = new Battle(rules, stage);
        const entry = postOrder(b.fieldMap, false);
        const spread = postOrder(b.fieldMap, true);
        for (const order of [entry, spread])
            assert.deepEqual(
                [...order].sort((a, b) => a - b),
                b.fieldMap.slots.map((_, i) => i),
            );
        assert.equal(entry[0], spread[0]);
        assert.notEqual(entry[1], spread[1]);
        if (b.level.mapId === 'yellow-ridge') {
            assert.equal(b.stand(entry[0]).slotId, 'east-watch');
            assert.equal(b.stand(spread[1]).slotId, 'gate-watch');
        }
    }
});

test('UX-03 fixed seeds cover five opening heroes, and trials share openings without changing the rules', () => {
    assert.equal(new Set(seeds).size, 100);
    assert.equal(new Set(seeds.map((s) => Math.floor(randomStream(s)() * 5))).size, 5);
    const before = structuredClone(rules);
    const rows = simulate([17, 3154718011]);
    assert.deepEqual(rules, before);
    for (const trial of ['base', 'hp2', 'hp3', 'opening']) {
        const group = rows.filter((r) => r.trial === trial);
        assert.equal(group.length, rules.stages.length * rules.advisers.length * strategies.length * 2);
        for (const seed of [17, 3154718011]) {
            const batch = group.filter((r) => r.seed === seed);
            assert.equal(new Set(batch.map((r) => r.opening)).size, 1);
            assert.equal(
                new Set(batch.map((r) => [r.stage, r.adviser, r.strategy].join('/'))).size,
                batch.length,
            );
        }
    }
    for (const row of rows) {
        assert.equal(row.version, rules.version);
        assert.equal(row.coins, rules.initial + row.earned - rules.price * (row.recruits - row.freeRecruits));
        assert.equal(
            row.leaks,
            row.waveLeaks.split('|').reduce((sum, n) => sum + Number(n), 0),
        );
        assert.equal(Number(row.waveEnds.split('|').at(-1)), row.seconds);
        if (row.trial === 'opening') assert.equal(row.recruits, 5);
        if (row.trial === 'stop3') assert.ok(row.highest <= 3);
        for (const [i, k] of ['merge', 'third', 'fourth', 'fifth'].entries())
            assert.equal(row[k] != null, row.highest >= i + 2);
    }
    const failed = rows.find(
        (r) =>
            r.trial === 'hp3' &&
            r.stage === 'heroes-assembly' &&
            r.adviser === 'wu-yong' &&
            r.strategy === 'merge-entry' &&
            r.seed === 3154718011,
    );
    assert.equal(failed.result, 'loss');
    assert.equal(failed.gate, 0);
    assert.equal(failed.bossKill, null);
    assert.equal(failed.waveLeaks, '9|2');
});

test('UX-03 effective time includes wave breaks and ignores time spent choosing', () => {
    const fill = play(rules, 0, 0, 'fill-entry', 17);
    const eager = play(rules, 0, 0, 'merge-entry', 17);
    assert.deepEqual(play(rules, 0, 0, 'merge-entry', 17), eager);
    assert.equal(fill.waveEnds, '35|73.433|111.467|149.5|187.533');
    assert.equal(fill.kills, 81);
    assert.ok(fill.merge > 0 && fill.third > eager.third);
    assert.equal(eager.merge, 0);
    const stats = summarize([fill, eager]);
    assert.equal(stats.inTarget, 2);
    assert.equal(stats.cleanWins, 2);
    assert.equal(stats.merged, 2);
    assert.equal(stats.third, 2);
});

test('UX-03 designated draw reaches level five on earned gold, voluntary level three limit holds', () => {
    for (const forced of rules.recruitPool.keys()) {
        const max = play(rules, 0, 0, 'merge-entry', 17, { forced });
        const stop = play(rules, 0, 0, 'merge-entry', 17, { forced, limit: 3 });
        assert.equal(max.highest, 5);
        assert.ok(max.recruits >= 16 && max.fifth > max.fourth && max.fourth > max.third);
        assert.equal(stop.highest, 3);
        assert.equal(stop.fourth, null);
    }
});

test('M4-02 the two-choice budget keeps the original five draws and adds at most five then three', () => {
    const rows = simulate([1], true);
    assert.equal(rows.length, 3 * rules.advisers.length * strategies.length);
    assert.deepEqual([...new Set(rows.map((row) => row.stage))], rules.campaign.slice(3, 6));
    for (const row of rows) {
        const stage = rules.campaign.indexOf(row.stage);
        const adviser = rules.advisers.findIndex((a) => a.id === row.adviser);
        const start = play(rules, stage, adviser, row.strategy, row.seed, { openingOnly: true });
        assert.deepEqual(play(rules, stage, adviser, row.strategy, row.seed, { afterChoices: [] }), start);
        assert.equal(row.opening, start.opening);
        assert.equal(row.recruits, 13);
        assert.equal(row.coins, rules.initial + row.earned - rules.price * (13 - row.freeRecruits));
    }
});
