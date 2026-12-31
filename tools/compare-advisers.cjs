const assert = require('node:assert/strict');
const { beforeSiege: rules } = require('../tests/fixtures.cjs');
const { play, seeds, strategies, summarize } = require('./compare-balance.cjs');

function stats(rows) {
    const count = (fn) => rows.filter(fn).length;
    const mean = (fn) => +(rows.reduce((n, row) => n + fn(row), 0) / rows.length).toFixed(2);
    return {
        ...summarize(rows),
        shield: mean((r) => r.shield),
        ordinaryLeaks: mean((r) => r.leaks - Number(r.bossReached)),
        bossKills: count((r) => r.bossKill != null),
        bossReached: count((r) => r.bossReached),
        gateLosses: count((r) => r.result === 'loss' && !r.bossReached),
    };
}

function compare(batch = seeds) {
    const report = { version: rules.version, seeds: batch, strategies, runs: 0, modes: {} };
    for (const [mode, options] of Object.entries({
        opening: { openingOnly: true },
        choices: { afterChoices: [5, 3] },
        delayed: { afterChoices: [0, 8] },
    })) {
        const all = [];
        const byAdviser = (rows) =>
            Object.fromEntries(
                rules.adviserPool.map((id) => [id, stats(rows.filter((r) => r.adviser === id))]),
            );
        const group = (report.modes[mode] = {
            stages: {},
            saved: 0,
            songVsDamage: { gained: 0, lost: 0 },
            examples: {},
        });
        for (const [stage, id] of rules.campaign.entries()) {
            const rows = [];
            for (const strategy of strategies)
                for (const seed of batch) {
                    const matched = rules.advisers.map((a, index) => {
                        let battle;
                        const row = play(rules, stage, index, strategy, seed, {
                            ...options,
                            observe: (b) => {
                                battle = b;
                            },
                        });
                        if (row.bossReached) assert.deepEqual([row.result, row.gate], ['loss', 0]);
                        return { ...row, shield: battle.shield };
                    });
                    assert.equal(new Set(matched.map((r) => r.opening)).size, 1);
                    // With fixed recruitment counts Wu Yong's extra coins cannot change combat.
                    const wu = matched.find((r) => r.adviser === 'wu-yong');
                    const zhu = matched.find((r) => r.adviser === 'zhu-wu');
                    assert.deepEqual(
                        zhu.buffs
                            .split('|')
                            .slice(0, wu.buffs ? wu.buffs.split('|').length : 0)
                            .join('|'),
                        wu.buffs,
                    );
                    if (wu.result === 'win') assert.equal(zhu.result, 'win');
                    if (wu.bossReached) assert.equal(zhu.bossReached, true);
                    if (wu.result === 'loss' && zhu.result === 'win') {
                        group.saved++;
                        group.examples.saved ??= matched;
                    }
                    if (zhu.bossReached && zhu.shield > 0) group.examples.bypass ??= matched;
                    const song = matched.find((r) => r.adviser === 'song-jiang');
                    const damage = matched.find((r) => r.adviser === 'gong-sun-sheng');
                    if (song.result !== damage.result) {
                        const change = song.result === 'win' ? 'gained' : 'lost';
                        group.songVsDamage[change]++;
                        group.examples[change] ??= matched;
                    }
                    rows.push(...matched);
                }
            group.stages[id] = byAdviser(rows);
            // The previous release used the same seeds and all three recruitment schedules.
            if (batch === seeds) {
                const prior = require('../docs/v13/m4-10/balance.json').modes[mode].stages[id];
                for (const [adviser, previous] of Object.entries(prior))
                    assert.deepEqual(group.stages[id][adviser], previous, [mode, id, adviser].join('/'));
            }
            all.push(...rows);
        }
        group.total = byAdviser(all);
        report.runs += all.length;
    }
    return report;
}
// Replay the first reversal in each direction and try the same five heroes spread out.
function bossTraces() {
    const { inspectBoss } = require('./compare-growth.cjs');
    const options = { openingOnly: true };
    const traces = [];
    for (const [stage, seed] of [
        [0, 3063294144],
        [1, 887559167],
    ]) {
        for (const id of ['gong-sun-sheng', 'song-jiang']) {
            const adviser = rules.adviserPool.indexOf(id);
            const run = (strategy) => play(rules, stage, adviser, strategy, seed, options);
            const row = run('fill-entry');
            const spread = run('fill-spread');
            assert.deepEqual([spread.opening, spread.buffs], [row.opening, row.buffs]);
            traces.push({ ...inspectBoss(rules, stage, row, options), spread });
        }
    }
    return traces;
}

if (require.main === module)
    console.log(JSON.stringify(process.argv.includes('--boss') ? bossTraces() : compare(), null, 2));
module.exports = { compare, bossTraces, stats };
