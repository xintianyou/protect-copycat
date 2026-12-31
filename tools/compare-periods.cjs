// M5-05: replay one run per week from each fixed lineup and strategy.
const assert = require('node:assert/strict');
const { after, seeds } = require('../docs/v13/m5-03/balance.json');
const groups = new Map();
for (const row of after.rows) {
    const key = row.lineup + '/' + row.strategy;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
}
assert.equal(groups.size, 24);
assert.equal(seeds.length, 32);
function replay(weeks) {
    const payouts = [];
    for (const rows of groups.values()) {
        assert.deepEqual(
            rows.map((r) => r.seed),
            seeds,
        );
        let total = 0;
        for (let i = 0; i < rows.length; i += weeks) {
            // Each row's silver is the cumulative payout from zero up to that run's record.
            total += Math.max(...rows.slice(i, i + weeks).map((r) => r.silver));
        }
        if (weeks === seeds.length)
            assert.equal(
                total,
                rows.reduce((n, r) => n + r.increment, 0),
            );
        payouts.push(total);
    }
    return {
        periods: seeds.length / weeks,
        min: Math.min(...payouts),
        mean: +(payouts.reduce((a, b) => a + b, 0) / groups.size).toFixed(2),
        max: Math.max(...payouts),
    };
}
console.log(
    JSON.stringify(
        {
            groups: groups.size,
            weeks: seeds.length,
            lifetime: replay(seeds.length),
            weekly: replay(1),
            fortnightly: replay(2),
            fourWeeks: replay(4),
        },
        null,
        2,
    ),
);
