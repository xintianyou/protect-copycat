const rows = require('../docs/bond/01-4/pairs.json');
const { stages } = require('../assets/resources/levels.json');
function summarize(pairs) {
    function stats(key) {
        const a = pairs.map((p) => p[key]),
            k = a.filter((x) => x.boss !== null);
        const total = (field) => a.reduce((s, r) => s + r[field], 0);
        return {
            wins: total('win'),
            bossKills: k.length,
            bossPosition: k.length ? total('boss') / k.length : null,
            breaches: total('breach'),
            rearRuns: a.filter((x) => x.rear > 0).length,
            rearShots: total('rear'),
            attacks: total('attacks'),
            rearShare: total('rear') / total('attacks'),
        };
    }
    const both = pairs.filter((p) => p.before.boss !== null && p.after.boss !== null);
    return {
        n: pairs.length,
        before: stats('before'),
        after: stats('after'),
        gained: pairs.filter((p) => !p.before.win && p.after.win).length,
        lost: pairs.filter((p) => p.before.win && !p.after.win).length,
        commonKills: both.length,
        pairedPositionChange: both.length
            ? both.reduce((s, p) => s + p.after.boss - p.before.boss, 0) / both.length
            : null,
    };
}
const result = [5, 7].map((pool) => {
    const a = rows.filter((r) => r.pool === pool);
    return {
        pool,
        ...summarize(a),
        levels: stages.map((s, i) => ({
            stage: i + 1,
            name: s.name,
            ...summarize(a.filter((r) => r.stage === i + 1)),
        })),
    };
});
console.log(JSON.stringify(result, null, 2));
