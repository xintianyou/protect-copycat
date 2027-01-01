const fs = require('node:fs');
const assert = require('node:assert/strict');
const { validate } = require('../temp/test/Battle');
const { rules } = require('../tests/fixtures.cjs');
const { play, seeds } = require('./compare-balance.cjs');

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
function economy(c) {
    const income =
        sum(c.stages.map((s) => s.firstRewards[0].amount + s.repeatRewards[0].amount)) +
        sum(c.quests.map((q) => q.silver)) +
        c.challenge.silver +
        2 * (c.tuning?.['endless.milestoneSilver'] ?? 5) +
        (c.tuning?.['endless.bossSilver'] ?? 5);
    const expense =
        c.heroes.length * sum(c.trainingCosts.slice(0, c.tuning?.trainingLimit)) +
        sum(Object.values(c.village).map((v) => sum(v.costs))) +
        sum(c.shockMastery.costs);
    return { income, expense, net: income - expense };
}
function pair(live, draft) {
    const delta = {};
    for (const k of Object.keys(live))
        delta[k] = live[k] == null || draft[k] == null ? null : draft[k] - live[k];
    return { live, draft, delta };
}
function measure(c, index, batch) {
    const rows = [];
    for (const seed of batch)
        for (const strategy of ['fill-entry', 'merge-spread'])
            for (const adviser of [0, 1]) {
                const bosses = [];
                const row = play(c, index, adviser, strategy, seed, {
                    observe(b) {
                        // Snapshot before a defeated mob can be reused by the pool.
                        b.onBoss = () => bosses.push({ mob: b.mobs.at(-1) });
                        const kill = b.onKill;
                        function freeze(mob) {
                            const entry = bosses.find((x) => x.mob === mob);
                            if (entry) {
                                entry.hp = Math.max(0, mob.hp);
                                delete entry.mob;
                            }
                        }
                        b.onKill = (m, g) => {
                            freeze(m);
                            kill(m, g);
                        };
                        b.onLeak = freeze;
                    },
                });
                rows.push({
                    win: row.result === 'win',
                    leaks: row.leaks,
                    hp: bosses.map((x) => x.hp ?? Math.max(0, x.mob.hp)),
                });
            }
    const hp = rows.flatMap((r) => r.hp);
    const stage = c.stages.find((s) => s.levelId === c.campaign[index]);
    return {
        winRate: rows.filter((r) => r.win).length / rows.length,
        leaks: sum(rows.map((r) => r.leaks)) / rows.length,
        bosses: hp.length,
        bossHP: hp.length ? sum(hp) / hp.length : null,
        firstSilver: stage.firstRewards[0].amount,
        repeatSilver: stage.repeatRewards[0].amount,
    };
}
function compare({ id, live, draft, maps = rules.maps }, batch = seeds.slice(0, 8)) {
    const [a, b] = [live, draft].map((raw) => validate({ ...raw, maps }));
    for (const key of ['campaign', 'recruitPool', 'adviserPool'])
        assert.deepEqual(a[key], b[key], key + ' must match');
    const stages = a.campaign.map((level, i) => ({
        level,
        ...pair(measure(a, i, batch), measure(b, i, batch)),
    }));
    return {
        id,
        versions: [a.version, b.version],
        seeds: batch,
        advisers: a.adviserPool.slice(0, 2),
        strategies: ['fill-entry', 'merge-spread'],
        runsPerStage: batch.length * 4,
        economy: pair(economy(live), economy(draft)),
        stages,
        live,
        draft,
        maps,
    };
}
if (require.main === module) {
    const [, , input, output] = process.argv;
    if (!output) throw Error('Expected INPUT.json OUTPUT.json');
    const data = JSON.parse(fs.readFileSync(input, 'utf8'));
    const report = compare(data, data.seeds);
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    console.table(report.stages.map((s) => ({ level: s.level, ...s.delta })));
    console.table(report.economy);
}
module.exports = { compare, economy, measure };
