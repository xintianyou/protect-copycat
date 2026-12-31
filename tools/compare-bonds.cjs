const assert = require('node:assert/strict');
const { fourBuffs: rules } = require('../tests/fixtures.cjs');
const { play, seeds, strategies, summarize } = require('./compare-balance.cjs');
const { compare: maps } = require('./compare-maps.cjs');
const { inspectBoss } = require('./compare-growth.cjs');
const { playRidge } = require('./compare-ranges.cjs');

function withBonus(rules, id, bonus) {
    const c = structuredClone(rules);
    if (bonus === 0) c.bonds = c.bonds.filter((b) => b.id !== id);
    else c.bonds.find((b) => b.id === id).bonus = bonus;
    return c;
}

// Keep the original M2-05 positioning test meaningful on both the isolated wave and the full stage.
function ridge(bonus) {
    const c = withBonus(rules, 'lin-hua', bonus);
    const [, front, rear] = maps(c).runs;
    return {
        bonus,
        wave7: [front, rear].map((r) => ({
            post: r.heroes['wu-song'].slotId,
            hits: r.heroes['wu-song'].bossHits,
            remaining: r.leaks.find((e) => e.enemy === 'boss')?.hp ?? 0,
            killTime: r.bossKill?.time ?? null,
            fullStage: playRidge(c, r.heroes['wu-song'].slotId, 'west-pine').b.mode,
        })),
    };
}

// Seed 17 never draws Lu. Seed 50 fields all five, with no reinforcements.
function areaSample(bonus) {
    const c = withBonus(rules, 'li-lu', bonus);
    const stage = c.campaign.indexOf('chained-cavalry');
    const layouts = ['fill-entry', 'fill-spread'].map((strategy) => {
        const row = play(c, stage, 0, strategy, 50, { openingOnly: true });
        assert.deepEqual(new Set(row.opening.split('|')), new Set(c.recruitPool));
        const { hits } = inspectBoss(c, stage, row, { openingOnly: true });
        return {
            strategy,
            result: row.result,
            killedAt: row.bossKill,
            remaining: Math.max(0, hits.at(-1).remaining),
            areaHits: hits.filter((h) => h.hero === 'lu' || h.hero === 'li').length,
        };
    });
    return { bonus, layouts };
}

function outcomes(rows) {
    return {
        ...summarize(rows),
        bossKills: rows.filter((r) => r.bossKill != null).length,
        bossReached: rows.filter((r) => r.bossReached).length,
    };
}

function compare(batch = seeds, ranged = false) {
    const current = ranged ? withBonus(rules, 'li-lu', 0) : rules;
    const bond = current.bonds.find((b) => b.id === (ranged ? 'lin-hua' : 'li-lu'));
    const before = withBonus(current, bond.id, 0);
    const result = {
        version: rules.version,
        bond,
        ...(ranged
            ? { ridge: [0, 0.02, 0.03, 0.04, 0.05, 0.1].map(ridge) }
            : { cavalry: { seed: 50, adviser: 'wu-yong', samples: [0, 0.03, 0.05, 0.1].map(areaSample) } }),
        seeds: batch,
        strategies,
        runs: 0,
        losses: [],
        stages: {},
    };
    for (const [stage, id] of rules.campaign.entries()) {
        const group = (result.stages[id] = {});
        for (const mode of ['opening', 'choices']) {
            const options = mode === 'opening' ? { openingOnly: true } : { afterChoices: [5, 3] };
            const off = [],
                on = [],
                changed = [];
            for (const adviser of rules.advisers.keys())
                for (const strategy of strategies)
                    for (const seed of batch) {
                        const a = play(before, stage, adviser, strategy, seed, options);
                        const b = play(current, stage, adviser, strategy, seed, options);
                        assert.equal(a.opening, b.opening);
                        if (
                            mode === 'opening' &&
                            !bond.members.every((id) => a.opening.split('|').includes(id))
                        )
                            assert.deepEqual(a, b);
                        if (a.result === 'win' && b.result === 'loss') {
                            const alternate = strategy.endsWith('entry')
                                ? strategy.replace('entry', 'spread')
                                : strategy.replace('spread', 'entry');
                            result.losses.push({
                                before: inspectBoss(before, stage, a, options),
                                after: inspectBoss(current, stage, b, options),
                                mode,
                                alternate: play(current, stage, adviser, alternate, seed, options),
                            });
                        }
                        off.push(a);
                        on.push(b);
                        if (a.result !== b.result)
                            changed.push({
                                seed,
                                strategy,
                                adviser: a.adviser,
                                result: b.result,
                                opening: a.opening,
                                buffs: [a.buffs, b.buffs],
                                leaks: [a.leaks, b.leaks],
                                kills: [a.kills, b.kills],
                            });
                    }
            const gained = changed.filter((r) => r.result === 'win').length;
            group[mode] = {
                off: outcomes(off),
                on: outcomes(on),
                gained,
                lost: changed.length - gained,
                changed,
            };
            result.runs += off.length + on.length;
        }
    }
    return result;
}
// A matched full-roster reversal from the opening-only batch.
function bossTrace() {
    const stage = rules.campaign.indexOf('chained-cavalry');
    const options = { openingOnly: true };
    return [0, 0.03, rules.bonds.find((b) => b.id === 'li-lu').bonus].map((bonus) => {
        const c = withBonus(rules, 'li-lu', bonus);
        const row = play(c, stage, c.adviserPool.indexOf('wu-yong'), 'fill-entry', 2288740310, options);
        return { bonus, ...inspectBoss(c, stage, row, options) };
    });
}

if (require.main === module) {
    const report = process.argv.includes('--boss')
        ? bossTrace()
        : compare(seeds, process.argv.includes('--ranged'));
    console.log(JSON.stringify(report, null, 2));
}
module.exports = { compare };
