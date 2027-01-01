const assert = require('node:assert/strict');
const test = require('node:test');
const { measure, economy } = require('../tools/compare-release.cjs');
const { rules } = require('./fixtures.cjs');
const live = require('../server/src/config-69.json');
test('ADMIN-05 paired outcomes repeat and use only spawned bosses', () => {
    const a = measure(rules, 0, [17]);
    assert.deepEqual(a, measure(rules, 0, [17]));
    assert.ok(a.winRate >= 0 && a.winRate <= 1 && a.leaks >= 0);
    assert.ok(a.bosses ? a.bossHP >= 0 : a.bossHP === null);
});
test('ADMIN-05 first win and seven training purchases', () => {
    const draft = structuredClone(live);
    draft.stages[0].firstRewards[0].amount += 60;
    draft.trainingCosts[0] += 15;
    const a = economy(live),
        b = economy(draft);
    assert.deepEqual([b.income - a.income, b.expense - a.expense, b.net - a.net], [60, 105, -45]);
});
