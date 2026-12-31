const assert = require('node:assert/strict');
const { beforeWuHua, beforeHunt: rules } = require('../tests/fixtures.cjs');
const { play, seeds, strategies, summarize } = require('./compare-balance.cjs');
const report = {
    before: beforeWuHua.version,
    after: rules.version,
    seeds: seeds.slice(0, 25),
    strategies,
    advisers: rules.adviserPool,
    runs: 0,
    modes: {},
};
for (const [mode, options] of Object.entries({
    choices: { afterChoices: [5, 3] },
    delayed: { afterChoices: [0, 8] },
    opening: { openingOnly: true },
})) {
    const group = (report.modes[mode] = { stages: {}, flips: [] });
    for (const [stage, id] of rules.campaign.entries()) {
        const before = [],
            after = [];
        for (const adviser of rules.adviserPool.keys())
            for (const strategy of strategies)
                for (const seed of report.seeds) {
                    const run = (c) => play(c, stage, adviser, strategy, seed, options);
                    const a = run(beforeWuHua),
                        b = run(rules);
                    assert.equal(a.opening, b.opening);
                    before.push(a);
                    after.push(b);
                    report.runs += 2;
                    if (a.result !== b.result)
                        group.flips.push({
                            id,
                            adviser: b.adviser,
                            strategy,
                            seed,
                            before: a.result,
                            after: b.result,
                        });
                }
        group.stages[id] = { before: summarize(before), after: summarize(after) };
    }
}
console.log(JSON.stringify(report, null, 2));
