const { rules } = require('../tests/fixtures.cjs');
const { play } = require('./compare-balance.cjs');
const rows = [];
for (const seed of [1, 17, 50, 1234])
    for (const adviser of rules.adviserPool.keys())
        rows.push(play(rules, 0, adviser, 'fill-entry', seed, { afterChoices: [5, 3] }));
console.log(JSON.stringify(rows, null, 2));
