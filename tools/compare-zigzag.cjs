const assert = require('node:assert/strict');
const { beforeChapter, rules, beforeZigzag } = require('../tests/fixtures.cjs');
const { play, strategies, seeds } = require('./compare-balance.cjs');
const stage = rules.campaign.indexOf('tong-guan');
const chapter = process.argv.includes('--chapter');
const configs = chapter ? [beforeChapter, rules] : [beforeZigzag, beforeChapter];
const oldOnly = chapter ? 'zigzagOnly' : 'ridgeOnly';
const newOnly = chapter ? 'jumaOnly' : 'zigzagOnly';
const report = [];
for (const options of [{ openingOnly: true }, { afterChoices: [5, 3] }]) {
    for (const strategy of strategies) {
        const counts = { strategy, options, bothWin: 0, bothLose: 0, [oldOnly]: 0, [newOnly]: 0 };
        for (const adviser of rules.adviserPool.keys())
            for (const seed of seeds.slice(0, 25)) {
                const [a, b] = configs.map((c) => play(c, stage, adviser, strategy, seed, options));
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
