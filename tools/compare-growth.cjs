const assert = require('node:assert/strict');
const { rules: defaults } = require('../tests/fixtures.cjs');
const { battleRules } = require('../temp/test/Progress.js');
const { maxLevel } = require('../temp/test/Growth.js');
const { trainingCap } = require('../temp/test/Training.js');
const { play, seeds, strategies, summarize } = require('./compare-balance.cjs');

const trainedStarters = Object.fromEntries(defaults.recruitPool.map((id) => [id, trainingCap]));
const profiles = {
    base: { hall: 0, training: {} },
    fresh: { hall: 1, training: { lin: 1, lu: 2 } },
    migrated: { hall: 2, training: { lin: 3, lu: 2 } },
    hallOnly: { hall: maxLevel, training: {} },
    trainingOnly: { hall: 0, training: trainedStarters },
    max: { hall: maxLevel, training: trainedStarters },
};

// Trace actual HP changes, including splash and piercing hits on a secondary target.
function inspectBoss(c, stage, row, options) {
    let boss, hp;
    const hits = [];
    const observe = (b) => {
        b.onBoss = () => {
            boss = b.mobs.at(-1);
            hp = boss.hp;
        };
        b.onAttack = (slot, target, kind) => {
            if (!boss || hp === boss.hp) return;
            hits.push({
                second: +b.elapsed.toFixed(3),
                hero: c.heroes[kind].heroId,
                damage: hp - boss.hp,
                remaining: boss.hp,
            });
            hp = boss.hp;
        };
    };
    const adviser = c.advisers.findIndex((a) => a.id === row.adviser);
    assert.deepEqual(play(c, stage, adviser, row.strategy, row.seed, { ...options, observe }), row);
    return { row, hits };
}

function compare(batch = seeds, rules = defaults) {
    const groups = {};
    const reversals = [];
    let runs = 0;
    for (const openingOnly of [false, true]) {
        for (const [stage, id] of rules.campaign.entries()) {
            const group = (groups[(openingOnly ? 'opening/' : 'auto/') + id] = {});
            let baseline;
            for (const [name, p] of Object.entries(profiles)) {
                const c = battleRules(rules, { silver: 0, treasury: 0, ...p });
                const rows = [];
                for (const adviser of c.advisers.keys())
                    for (const strategy of strategies)
                        for (const seed of batch)
                            rows.push(play(c, stage, adviser, strategy, seed, { openingOnly }));
                baseline ??= rows;
                let gained = 0,
                    lost = 0;
                rows.forEach((r, i) => {
                    assert.equal(r.opening, baseline[i].opening);
                    if (r.result !== baseline[i].result) {
                        if (r.result === 'win') gained++;
                        else {
                            lost++;
                            reversals.push({
                                name,
                                openingOnly,
                                before: inspectBoss(rules, stage, baseline[i], { openingOnly }),
                                after: inspectBoss(c, stage, r, { openingOnly }),
                            });
                        }
                    }
                });
                group[name] = { ...summarize(rows), gained, lost };
                runs += rows.length;
            }
        }
    }
    return { version: rules.version, runs, profiles, strategies, seeds: batch, groups, reversals };
}

if (require.main === module) console.log(JSON.stringify(compare(), null, 2));
module.exports = { compare, inspectBoss };
