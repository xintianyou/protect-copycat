const { rules } = require('../tests/fixtures.cjs');
const { play, seeds, strategies } = require('./compare-balance.cjs');
const round = (x) => +x.toFixed(4);
function run(c, stage, adviser, strategy, seed) {
    const phases = Array.from({ length: 3 }, () => ({
        kills: 0,
        distance: 0,
        half: 0,
        leaks: 0,
        recruits: 0,
    }));
    let battle,
        boss = null;
    const phase = (w) => phases[Math.floor((3 * w) / battle.level.waves.length)];
    const row = play(c, stage, adviser, strategy, seed, {
        observe(b) {
            battle = b;
            phase(0).recruits = b.recruits;
            const recruit = b.recruit.bind(b);
            b.recruit = () => {
                const ok = recruit();
                if (ok) phase(b.wave).recruits++;
                return ok;
            };
            const kill = b.onKill;
            b.onKill = (e, gold) => {
                kill(e, gold);
                const d = e.s / b.fieldMap.roads[e.route ?? 0].length;
                if (e.kind === 4) {
                    boss = round(d);
                    return;
                }
                const p = phase(b.wave);
                p.kills++;
                p.distance += d;
                if (d >= 0.5) p.half++;
            };
        },
    });
    battle.leaks.forEach((n, i) => (phase(i).leaks += n));
    for (const p of phases) p.distance = round(p.distance);
    const { result, seconds, highest, coins, bossReached } = row;
    return {
        stage: stage + 1,
        adviser: row.adviser,
        strategy,
        seed,
        pool: c.recruitPool.length,
        result,
        seconds,
        highest,
        coins,
        boss,
        bossReached,
        lastPhase: phases.indexOf(phase(battle.wave)),
        phases,
    };
}
function summarize(rows) {
    const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
    const avg = (f) => round(sum(f) / rows.length);
    const bosses = sum((r) => +(r.boss != null));
    return {
        n: rows.length,
        wins: sum((r) => +(r.result === 'win')),
        seconds: avg((r) => r.seconds),
        highest: avg((r) => r.highest),
        coins: avg((r) => r.coins),
        boss: bosses ? round(sum((r) => r.boss ?? 0) / bosses) : null,
        bossLeaks: sum((r) => +r.bossReached),
        phases: [0, 1, 2].map((i) => {
            const total = (k) => sum((r) => r.phases[i][k]);
            const kills = total('kills');
            return {
                reached: sum((r) => +(r.lastPhase >= i)),
                survived: sum((r) => +(r.lastPhase > i || r.result === 'win')),
                kills,
                distance: kills ? round(total('distance') / kills) : null,
                half: kills ? round(total('half') / kills) : null,
                leaks: total('leaks'),
                recruits: total('recruits'),
            };
        }),
    };
}
function compare(mode, quick) {
    if (!['baseline', 'growth', 'final', 'coins', 'rush'].includes(mode))
        throw Error('Unknown comparison: ' + mode);
    const c = structuredClone(rules);
    if (mode === 'coins') for (const e of c.enemies) if (!['elite', 'boss'].includes(e.enemyId)) e.reward--;

    for (const s of c.stages) {
        if (mode === 'baseline') delete s.hpGrowth;
        if (mode === 'baseline' || mode === 'growth') delete s.bossScale;
        // Concentrate cavalry and armor every fifth wave, preserving stage totals and wave sizes.
        if (mode === 'rush')
            for (let w = 4; w < s.waves.length; w += 5) {
                const previous = s.waves[w - 1],
                    assault = s.waves[w];
                for (const kind of [2, 1]) {
                    const count = Math.min(3, previous[kind], assault[0]);
                    previous[kind] -= count;
                    previous[0] += count;
                    assault[0] -= count;
                    assault[kind] += count;
                }
            }
    }
    const all = { ...c, recruitPool: [...c.recruitPool, ...c.reservePool] };
    return c.campaign.map((id, i) => {
        const rows = [];
        for (const pool of [c, all])
            for (const a of c.adviserPool.keys())
                for (const strategy of strategies)
                    for (const seed of seeds.slice(0, quick ? 1 : 4))
                        rows.push(run(pool, i, a, strategy, seed));
        const winsBy = (key) =>
            Object.fromEntries(
                [...new Set(rows.map((r) => r[key]))].map((k) => [
                    k,
                    rows.filter((r) => r[key] === k && r.result === 'win').length,
                ]),
            );
        return {
            id,
            ...summarize(rows),
            winsByAdviser: winsBy('adviser'),
            winsByPool: winsBy('pool'),
            winsByStrategy: winsBy('strategy'),
        };
    });
}
if (require.main === module)
    console.log(
        JSON.stringify(
            compare(
                process.argv.slice(2).find((x) => x !== '--quick') ?? 'final',
                process.argv.includes('--quick'),
            ),
            null,
            2,
        ),
    );
module.exports = { run, summarize };
