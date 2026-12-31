const assert = require('node:assert/strict');
const { rules, beforeMud, beforeLoop, beforeTwin, beforeFork } = require('../tests/fixtures.cjs');
const { play, strategies, seeds } = require('./compare-balance.cjs');
const mud = process.argv.includes('--mud');
const loop = mud || process.argv.includes('--loop');
const fork = process.argv.includes('--fork');
const stage = rules.campaign.indexOf(loop ? 'zhu-manor' : fork ? 'chained-cavalry' : 'heroes-assembly');
const oldOnly = mud ? 'dryOnly' : loop ? 'passOnly' : fork ? 'ridgeOnly' : 'passOnly',
    newOnly = mud ? 'mudOnly' : loop ? 'loopOnly' : fork ? 'forkOnly' : 'twinOnly';
const report = [];
for (const options of [{ openingOnly: true }, { afterChoices: [5, 3] }]) {
    for (const strategy of strategies) {
        const counts = { strategy, options, bothWin: 0, bothLose: 0, [oldOnly]: 0, [newOnly]: 0 };
        for (const adviser of rules.adviserPool.keys())
            for (const seed of seeds.slice(0, 25)) {
                const [a, b] = [
                    mud ? beforeMud : loop ? beforeLoop : fork ? beforeFork : beforeTwin,
                    mud || !loop ? rules : beforeMud,
                ].map((c) => play(c, stage, adviser, strategy, seed, options));
                assert.equal(a.opening, b.opening);
                const key =
                    a.result === b.result
                        ? a.result === 'win'
                            ? 'bothWin'
                            : 'bothLose'
                        : a.result === 'win'
                          ? oldOnly
                          : newOnly;
                counts[key]++;
            }
        report.push(counts);
    }
}
console.log(JSON.stringify(report, null, 2));
