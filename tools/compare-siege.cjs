const assert = require('node:assert/strict');
const { beforeArcher: rules, beforeSiege } = require('../tests/fixtures.cjs');
const { play, seeds, strategies } = require('./compare-balance.cjs');
const { stats } = require('./compare-advisers.cjs');
const prior = require('../docs/v13/m4-11/balance.json');

function run(c, stage, adviser, strategy, seed, options) {
    let battle,
        kills = 0;
    const row = play(c, stage, adviser, strategy, seed, {
        ...options,
        observe(b) {
            battle = b;
            const onKill = b.onKill;
            b.onKill = (mob, gold) => {
                if (c.waveColumns[mob.kind] === 'siege') kills++;
                onKill(mob, gold);
            };
        },
    });
    const siege = c.waveColumns.indexOf('siege');
    const spawned =
        battle.level.waves.slice(0, battle.wave).reduce((n, w) => n + (w[siege] ?? 0), 0) +
        battle.plan.slice(0, battle.cursor).filter((s) => s.kind === siege).length;
    const leaks = spawned - kills - battle.mobs.filter((e) => e.kind === siege).length;
    assert.ok(leaks >= 0 && leaks <= row.leaks - Number(row.bossReached));
    return { ...row, shield: battle.shield, siegeKills: kills, siegeLeaks: leaks };
}

function compare(mode, options) {
    const stages = {};
    for (const [stage, id] of rules.campaign.entries()) {
        const before = [],
            after = [];
        const result = (stages[id] = { gained: 0, lost: 0, siegeLeaks: 0, siegeKills: 0, examples: {} });
        for (const adviser of rules.advisers.keys()) {
            const start = before.length;
            for (const strategy of strategies)
                for (const seed of seeds) {
                    const a = run(beforeSiege, stage, adviser, strategy, seed, options);
                    const b = run(rules, stage, adviser, strategy, seed, options);
                    if (id !== 'tong-guan') assert.deepEqual({ ...a, version: b.version }, b);
                    assert.equal(a.opening, b.opening);
                    result.siegeLeaks += b.siegeLeaks;
                    result.siegeKills += b.siegeKills;
                    if (b.siegeLeaks) result.examples.leak ??= [a, b];
                    if (a.result !== b.result) {
                        const change = b.result === 'win' ? 'gained' : 'lost';
                        result[change]++;
                        result.examples[change] ??= [a, b];
                    }
                    before.push(a);
                    after.push(b);
                }
            assert.deepEqual(
                stats(before.slice(start)),
                prior.modes[mode].stages[id][rules.adviserPool[adviser]],
            );
        }
        result.before = stats(before);
        result.after = stats(after);
    }
    return stages;
}

// Replay every changed opening-only result, then reinforce the same opening.
function bossTraces() {
    const { inspectBoss } = require('./compare-growth.cjs');
    const stage = rules.campaign.indexOf('tong-guan');
    const options = { openingOnly: true };
    const rows = [];
    for (const adviser of rules.advisers.keys())
        for (const strategy of strategies)
            for (const seed of seeds) {
                const replay = (c, opts = options) => play(c, stage, adviser, strategy, seed, opts);
                const a = replay(beforeSiege);
                const b = replay(rules);
                if (a.result === b.result) continue;
                assert.deepEqual([a.opening, a.buffs], [b.opening, b.buffs]);
                const reinforced = replay(rules, { afterChoices: [5, 3] });
                assert.equal(reinforced.opening, b.opening);
                rows.push({
                    before: inspectBoss(beforeSiege, stage, a, options),
                    after: inspectBoss(rules, stage, b, options),
                    reinforced,
                });
            }
    return rows;
}

function balance() {
    const report = { version: rules.version, seeds, strategies, modes: {}, runs: 0 };
    for (const [mode, options] of Object.entries({
        choices: { afterChoices: [5, 3] },
        delayed: { afterChoices: [0, 8] },
        opening: { openingOnly: true },
    })) {
        report.modes[mode] = compare(mode, options);
        report.runs += rules.campaign.length * seeds.length * rules.advisers.length * strategies.length * 2;
        console.error(mode, report.runs);
    }
    return report;
}

if (require.main === module)
    console.log(JSON.stringify(process.argv.includes('--boss') ? bossTraces() : balance(), null, 2));
