const assert = require('node:assert/strict');
const { rules } = require('../tests/fixtures.cjs');
const { battleRules, initialProgress } = require('../temp/test/Progress.js');
const { play, seeds, strategies } = require('./compare-balance.cjs');
const batch = seeds.slice(0, 32);
const profile = { ...initialProgress(rules.campaign), training: { lu: 3 } };
const report = {
    version: rules.version,
    training: profile.training,
    adviser: rules.adviserPool[0],
    strategies,
    seeds: batch,
    runs: 0,
    groups: {},
};
for (const openingOnly of [false, true])
    for (const [stage, id] of [...rules.campaign, 'endless'].entries()) {
        const endless = id === 'endless';
        if (endless && openingOnly) continue;
        const group = (report.groups[(openingOnly ? 'opening/' : 'auto/') + id] = []);
        let base;
        for (const shockLevel of [0, 1, 2]) {
            const c = battleRules(rules, { ...profile, shockLevel });
            const rows = [];
            for (const strategy of strategies)
                for (const seed of batch) {
                    let battle,
                        hits = 0;
                    const row = play(c, endless ? 0 : stage, 0, strategy, seed, {
                        endless,
                        openingOnly,
                        observe: (b) => {
                            battle = b;
                            const targeting = b.targeting;
                            const resolve = targeting.resolveHits.bind(targeting);
                            targeting.resolveHits = (origin, h, ...args) => {
                                const list = resolve(origin, h, ...args);
                                if (h.heroId === 'lu') hits += list.length;
                                return list;
                            };
                        },
                    });
                    rows.push({ ...row, hits, held: battle.wave });
                }
            base ??= rows;
            const mean = (k) => rows.reduce((n, r) => n + r[k], 0) / rows.length;
            const metric = (r) => (endless ? r.held : Number(r.result === 'win'));
            const changes = [];
            rows.forEach((r, i) => {
                assert.equal(r.opening, base[i].opening);
                if (metric(r) !== metric(base[i]))
                    changes.push({
                        seed: r.seed,
                        strategy: r.strategy,
                        before: metric(base[i]),
                        after: metric(r),
                    });
            });
            group.push({
                shockLevel,
                n: rows.length,
                meanShockHits: mean('hits'),
                ...(endless
                    ? { meanHeld: mean('held') }
                    : { wins: rows.filter(metric).length, meanLeaks: mean('leaks') }),
                better: changes.filter((x) => x.after > x.before).length,
                worse: changes.filter((x) => x.after < x.before).length,
                changes,
            });
            report.runs += rows.length;
        }
    }
console.log(JSON.stringify(report, null, 2));
