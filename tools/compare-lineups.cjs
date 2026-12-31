const assert = require('node:assert/strict');
const { rules } = require('../tests/fixtures.cjs');
const { Battle } = require('../temp/test/Battle.js');
const { battleRules, initialProgress } = require('../temp/test/Progress.js');
const { train } = require('../temp/test/Training.js');
const { seeds, strategies, play, summarize } = require('./compare-balance.cjs');

// All five-unit openings, then every possible sixth draw when the first five differ.
// Keep the first recruit of each kind on the field and merge at the first opportunity.
function openings(c) {
    const n = c.recruitPool.length;
    const result = { runs: n ** 5, paired: 0, firstMergeByDraw: {}, sixthAttempts: 0, sixthMerged: 0 };
    function playOpening(code) {
        const b = new Battle(c, 0, 0, () => {
            const roll = ((code % n) + 0.5) / n;
            code = Math.floor(code / n);
            return roll;
        });
        for (let draw = 1; draw <= 5; draw++) {
            assert.ok(b.recruit());
            const at = b.slots[b.field].kind;
            if (b.slots[at]) {
                assert.equal(b.move(b.field, at), 'merge');
                assert.equal(b.firstMerge, 0);
                result.paired++;
                result.firstMergeByDraw[draw] = (result.firstMergeByDraw[draw] ?? 0) + 1;
                return true;
            }
            assert.equal(b.move(b.field, at), 'move');
        }
        assert.equal(b.firstPair, -1);
        assert.ok(b.start());
        while (b.blocked && !b.over) b.tick(1 / 30);
        result.sixthAttempts++;
        assert.ok(b.recruit());
        const target = b.slots[b.field].kind;
        const expected = b.slots[target] ? 'merge' : 'move';
        assert.equal(b.move(b.field, target), expected);
        if (b.firstMerge >= 0) result.sixthMerged++;
        return false;
    }
    for (let i = 0; i < result.runs; i++) {
        if (!playOpening(i)) for (let k = 1; k < n; k++) playOpening(i + k * result.runs);
    }
    return result;
}

function compare(batch = seeds, incoming = 'shi-jin') {
    const p = initialProgress(rules.campaign);
    p.silver = 50;
    assert.ok(train(p, rules, { heroId: incoming, level: 0, cost: 50 }));
    const output = { version: rules.version, incoming, seeds: batch, strategies, runs: 0, groups: {} };
    for (const [name, training] of Object.entries({
        default: {},
        [incoming]: p.training,
        all: Object.fromEntries(rules.reservePool.map((id) => [id, 1])),
    })) {
        const c = battleRules(rules, { ...p, training });
        const group = (output.groups[name] = {
            pool: c.recruitPool,
            opening: openings(c),
            stages: {},
        });

        for (const [stage, id] of c.campaign.entries()) {
            const stats = (group.stages[id] = {});
            for (const mode of ['opening', 'choices']) {
                const rows = [];
                for (const adviser of c.advisers.keys())
                    for (const strategy of strategies)
                        for (const seed of batch) {
                            const row = play(
                                c,
                                stage,
                                adviser,
                                strategy,
                                seed,
                                mode === 'opening' ? { openingOnly: true } : { afterChoices: [5, 3] },
                            );
                            assert.ok(row.opening.split('|').every((id) => c.recruitPool.includes(id)));
                            rows.push(row);
                        }
                const s = summarize(rows);
                stats[mode] = {
                    n: s.n,
                    wins: s.wins,
                    cleanWins: s.cleanWins,
                    meanRecruits: s.recruits,
                    merged: s.merged,
                    mergedInPrep: rows.filter((r) => r.merge === 0).length,
                    meanLeaks: s.leaks,
                };
                output.runs += rows.length;
            }
        }
    }
    return output;
}
if (require.main === module) {
    const report = process.argv.includes('--qin-ming') ? compare(seeds.slice(0, 8), 'qin-ming') : compare();
    console.log(JSON.stringify(report, null, 2));
}
module.exports = { openings };
