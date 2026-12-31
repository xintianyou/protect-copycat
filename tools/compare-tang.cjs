const assert = require('node:assert/strict');
const { beforeTang, beforeWuHua: rules } = require('../tests/fixtures.cjs');
const { play, seeds, strategies } = require('./compare-balance.cjs');
const { stats } = require('./compare-advisers.cjs');
const batch = seeds.slice(0, 25);
const report = {
    before: beforeTang.version,
    after: rules.version,
    seeds: batch,
    strategies,
    runs: 0,
    unchanged: 0,
    modes: {},
};
for (const [mode, options] of Object.entries({
    choices: { afterChoices: [5, 3] },
    delayed: { afterChoices: [0, 8] },
    opening: { openingOnly: true },
})) {
    const stages = (report.modes[mode] = {});
    for (const [stage, id] of rules.campaign.entries()) {
        const group = (stages[id] = {});
        for (const [index, adviser] of rules.adviserPool.entries()) {
            const rows = [];
            for (const strategy of strategies)
                for (const seed of batch) {
                    function run(c, i) {
                        let battle;
                        const row = play(c, stage, i, strategy, seed, {
                            ...options,
                            observe: (b) => (battle = b),
                        });
                        report.runs++;
                        return { ...row, shield: battle.shield, arrowHits: battle.arrowHits };
                    }
                    const row = run(rules, index);
                    const old = beforeTang.adviserPool.indexOf(adviser);
                    if (old >= 0) {
                        assert.deepEqual({ ...run(beforeTang, old), version: rules.version }, row);
                        report.unchanged++;
                    } else assert.equal(adviser, 'tang-long');
                    rows.push(row);
                }
            group[adviser] = stats(rows);
        }
    }
}
console.log(JSON.stringify(report, null, 2));
