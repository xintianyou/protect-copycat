const assert = require('node:assert/strict');
const { rules } = require('../tests/fixtures.cjs');
const { battleRules, initialProgress, settleBattle, endlessReceipt } = require('../temp/test/Progress.js');
const { play, seeds, strategies } = require('./compare-balance.cjs');

// Restore the v0.4.1 multiplier only in the control arm.
function baseline(b) {
    const spawn = b.spawn;
    b.spawn = function (s) {
        spawn.call(this, s);
        const m = this.mobs.at(-1);
        m.hp = m.max = Math.round(
            this.c.enemies[m.kind].hp * (1 + 0.055 * this.wave + 0.012 * Math.max(0, this.wave - 19) ** 2),
        );
    };
}
function summarize(rows) {
    const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
    const round = (x) => +x.toFixed(4);
    const dist = {};
    for (const r of rows) dist[r.wave] = (dist[r.wave] || 0) + 1;
    const sorted = rows.map((r) => r.wave).sort((a, b) => a - b);
    const bosses = {};
    for (let wave = 10; wave <= sorted.at(-1); wave += 10) {
        const reached = rows.filter((r) => r.wave >= wave).length;
        const lost = dist[wave] || 0;
        bosses[wave] = { reached, lost, rate: round(lost / reached) };
    }
    const minutes = sum('seconds') / 60;
    return {
        n: rows.length,
        dist,
        p10_50_90: [0.1, 0.5, 0.9].map((p) => sorted[Math.ceil(rows.length * p) - 1]),
        bossWaveLoss: round(rows.filter((r) => r.wave % 10 === 0).length / rows.length),
        bossReached: rows.filter((r) => r.bossReached).length,
        bosses,
        meanMinutes: round(minutes / rows.length),
        meanSilver: round(sum('silver') / rows.length),
        firstSilverPerMinute: round(sum('silver') / minutes),
        seriesSilverPerMinute: round(sum('increment') / minutes),
    };
}
function compare(batch = seeds.slice(0, 32)) {
    const p = { ...initialProgress(rules.campaign), training: { 'shi-jin': 1 } };
    const report = {
        version: rules.version,
        seeds: batch,
        adviser: rules.adviserPool[0],
        training: p.training,
        pools: {},
    };
    for (const arm of ['before', 'after']) {
        const rows = [];
        for (const outgoing of [null, ...rules.recruitPool]) {
            const lineup = outgoing ?? 'default';
            const c = battleRules(rules, {
                ...p,
                swap: outgoing ? { incoming: 'shi-jin', outgoing } : undefined,
            });
            report.pools[lineup] = c.recruitPool;
            for (const strategy of strategies) {
                let best = 0;
                for (const seed of batch) {
                    let battle;
                    const row = play(c, 0, 0, strategy, seed, {
                        endless: true,
                        observe(b) {
                            battle = b;
                            if (arm === 'before') baseline(b);
                        },
                    });
                    assert.equal(row.result, 'loss');
                    const save = { ...p, endlessBest: best };
                    settleBattle(save, battle);
                    const receipt = endlessReceipt(battle);
                    best = receipt.best;
                    const fresh = { ...p };
                    // The first-run equivalent uses the same settlement rule with no prior record.
                    settleBattle(fresh, { over: true, endless: true, mode: 'loss', wave: battle.wave });
                    rows.push({
                        lineup,
                        strategy,
                        seed,
                        wave: battle.wave + 1,
                        seconds: row.seconds,
                        bossReached: row.bossReached,
                        silver: fresh.silver,
                        increment: receipt.amount,
                    });
                }
            }
        }
        const group = (k) =>
            Object.fromEntries(
                Object.entries(Object.groupBy(rows, (r) => r[k])).map(([id, g]) => [id, summarize(g)]),
            );
        report[arm] = {
            total: summarize(rows),
            lineups: group('lineup'),
            strategies: group('strategy'),
            rows,
        };
    }
    return report;
}
if (require.main === module) console.log(JSON.stringify(compare(), null, 2));
module.exports = { compare, summarize };
