const assert = require('node:assert/strict');
const { beforeTang: current, beforeBlade, beforeArcher } = require('../tests/fixtures.cjs');
const blade = process.argv.includes('--blade');
const rules = blade ? current : beforeBlade;
const baseline = blade ? beforeBlade : beforeArcher;
const { play, seeds, strategies } = require('./compare-balance.cjs');
const { stats } = require('./compare-advisers.cjs');

const batch = seeds.slice(0, 25);
const modes = {
    choices: { afterChoices: [5, 3] },
    delayed: { afterChoices: [0, 8] },
    opening: { openingOnly: true },
};

function run(config, stage, adviser, strategy, seed, options) {
    let battle;
    const row = play(config, stage, adviser, strategy, seed, { ...options, observe: (b) => (battle = b) });
    return { ...row, shield: battle.shield, arrowHits: battle.arrowHits };
}

const report = {
    before: baseline.version,
    after: rules.version,
    seeds: batch,
    strategies,
    runs: 0,
    modes: {},
};
for (const [mode, options] of Object.entries(modes)) {
    const stages = (report.modes[mode] = {});
    for (const [stage, id] of rules.campaign.entries()) {
        const before = [];
        const after = [];
        const changes = [];
        for (const adviser of rules.advisers.keys())
            for (const strategy of strategies)
                for (const seed of batch) {
                    const a = run(baseline, stage, adviser, strategy, seed, options);
                    const b = run(rules, stage, adviser, strategy, seed, options);
                    assert.equal(a.opening, b.opening);
                    if (stage < 5) assert.deepEqual({ ...a, version: b.version }, b);
                    if (a.result !== b.result) changes.push({ before: a, after: b });
                    before.push(a);
                    after.push(b);
                }
        stages[id] = {
            before: stats(before),
            after: stats(after),
            arrowHits: after.reduce((n, r) => n + r.arrowHits, 0),
            arrowHitRuns: after.filter((r) => r.arrowHits > 0).length,
            changes,
        };
        report.runs += before.length + after.length;
    }
    console.error(mode, report.runs);
}
console.log(JSON.stringify(report, null, 2));
