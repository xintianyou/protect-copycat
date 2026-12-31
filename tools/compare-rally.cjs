const assert = require('node:assert/strict');
const { fiveBuffs, sixBuffs: rules } = require('../tests/fixtures.cjs');
const { compareBuff } = require('./compare-buffs.cjs');
const { play } = require('./compare-balance.cjs');

const compare = (batch) => compareBuff('rally', { five: fiveBuffs }, rules, batch);

// Replay each fixed-count reversal. Waiting until the second pick to spend the
// saving on one extra recruit keeps both card draws identical.
function recover(report) {
    const cases = [];
    for (const [stage, id] of rules.campaign.entries()) {
        for (const loss of report.stages[id].choices.losses) {
            if (loss.name !== 'five') continue;
            const adviser = rules.adviserPool.indexOf(loss.adviser);
            const run = (strategy, count) =>
                play(rules, stage, adviser, strategy, loss.seed, { afterChoices: [5, count] });
            const before = run(loss.strategy, 3);
            const alternate = loss.strategy.endsWith('entry') ? 'spread' : 'entry';
            const after = before.freeRecruits
                ? run(loss.strategy, 4)
                : run(loss.strategy.split('-')[0] + '-' + alternate, 3);
            assert.ok(before.bossReached);
            assert.equal(after.opening, before.opening);
            assert.equal(after.buffs, before.buffs);
            assert.equal(after.recruits - after.freeRecruits, 13);
            assert.equal(after.result, 'win');
            cases.push({ before, after });
        }
    }
    return cases;
}
if (require.main === module) {
    const result = process.argv.includes('--recover')
        ? recover(require('../docs/v13/m4-08/balance.json'))
        : compare();
    console.log(JSON.stringify(result, null, 2));
}
module.exports = { compare, recover };
