const fs = require('node:fs');

// Count each recorded first run once. A retry, legacy row or interrupted session
// cannot supply a missing first-run outcome.
function summarize(rows) {
    const first = rows.filter((r) => r?.guideRun === 'first' && r.stage === 1);
    const count = (key) => first.filter((r) => r[key] != null).length;
    const merged = count('mergeAt');
    return {
        firstRuns: first.length,
        paired: count('pairAt'),
        hinted: count('mergeHintAt'),
        skipped: count('guideSkipAt'),
        merged,
        firstMergeRate: first.length ? merged / first.length : null,
    };
}

function simulate() {
    const assert = require('node:assert/strict');
    const { scene } = require('../tests/scene.cjs');
    const { rules, targets } = require('../tests/fixtures.cjs');
    const n = rules.recruitPool.length;
    const draws = Math.floor(rules.initial / rules.price);
    assert.ok(n === 5 && draws === 5 && rules.heroes.every((h) => h.weight === 1));
    // Enumerate the equally likely openings, keeping the real recruit, input,
    // guide and Trial handlers. The scripted player follows the first hint.
    const ready = [],
        after = [];
    function play(code) {
        const { app, b, tap, drag } = scene();
        const order = targets(b.fieldMap);
        let digits = code;
        b.rng = () => {
            const roll = ((digits % n) + 0.5) / n;
            digits = Math.floor(digits / n);
            return roll;
        };
        const recruit = (i) => {
            tap([196, 1214]);
            assert.equal(b.recruits, i + 1);
            const match = order.find((j) => b.result(b.field, j) === 'merge');
            if (app.trial.summary().mergeHintAt) {
                assert.notEqual(match, undefined);
                drag(b.field, match);
            } else drag(b.field, order[i]);
        };
        for (let i = 0; i < draws && b.firstMerge < 0; i++) recruit(i);
        const opening = app.trial.summary();
        if (!opening.pairAt) {
            tap([544, 1214]);
            for (let t = 0; t < 150 && b.blocked; t++) app.update(0.2);
            recruit(draws);
            after.push(app.trial.summary());
        }
        return opening;
    }
    const openings = n ** draws;
    for (let code = 0; code < openings; code++) {
        const opening = play(code);
        ready.push(opening);
        // The first pass already tried hero zero on draw six.
        if (!opening.pairAt) for (let hero = 1; hero < n; hero++) play(code + hero * openings);
    }
    return {
        version: rules.version,
        policy: 'follow-first-hint',
        opening: summarize(ready),
        sixthAfterNoPair: summarize(after),
    };
}
if (require.main === module) {
    const files = process.argv.slice(2);
    const report = files.length
        ? summarize(files.flatMap((file) => JSON.parse(fs.readFileSync(file, 'utf8'))))
        : simulate();
    console.log(JSON.stringify(report, null, 2));
}
module.exports = { summarize };
