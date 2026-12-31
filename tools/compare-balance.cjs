const assert = require('node:assert/strict');
const { Battle, randomStream } = require('../temp/test/Battle.js');
const { rules } = require('../tests/fixtures.cjs');

// Consecutive small seeds give almost identical first draws with the game's LCG.
const seeds = Array.from({ length: 100 }, (_, i) => (17 + Math.imul(i, 0x9e3779b1)) >>> 0);
const strategies = ['fill-entry', 'fill-spread', 'merge-entry', 'merge-spread'];

function postOrder({ roads, slots }, spread) {
    // Project each enabled post onto the closest segment of the actual path.
    const positions = slots.map(({ x, y }) => {
        let nearest = Infinity,
            s = 0;
        for (const road of roads)
            for (let i = 1; i < road.points.length; i++) {
                const a = road.points[i - 1],
                    b = road.points[i];
                const dx = b.x - a.x,
                    dy = b.y - a.y;
                const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
                const distance = (x - a.x - dx * t) ** 2 + (y - a.y - dy * t) ** 2;
                if (distance < nearest) {
                    nearest = distance;
                    s = a.s + t * (b.s - a.s);
                }
            }
        return s;
    });
    const open = positions.map((_, i) => i).sort((a, b) => positions[a] - positions[b]);
    if (!spread) return open;
    const order = [open.shift()];
    const gap = (i) => Math.min(...order.map((j) => Math.abs(positions[i] - positions[j])));
    while (open.length) {
        open.sort((a, b) => gap(b) - gap(a));
        order.push(open.shift());
    }
    return order;
}

function deploy(b, order, eager, limit) {
    const available = [...order, ...Array.from({ length: b.c.reserve }, (_, i) => b.field + i)];
    // Keep the earlier post. A full field can still consolidate pairs to make space.
    while (b.active) {
        const empty = order.find((i) => !b.slots[i]);
        const reserve = available.find((i) => i >= b.field && b.slots[i]);
        if (!eager && reserve == null) break;
        if (eager || empty == null) {
            const dst = available.find(
                (i) => b.slots[i]?.level < limit && available.some((j) => b.result(j, i) === 'merge'),
            );
            if (dst != null) {
                const src = available.find((j) => b.result(j, dst) === 'merge');
                assert.equal(b.move(src, dst), 'merge');
                continue;
            }
        }
        if (empty == null || reserve == null) break;
        assert.equal(b.move(reserve, empty), 'move');
    }
}

function play(
    c,
    stage,
    adviser,
    strategy,
    seed,
    {
        endless = false,
        forced = null,
        openingOnly = false,
        afterChoices,
        limit = c.cap,
        observe,
        onChoice,
        afterStep,
    } = {},
) {
    assert.ok(strategies.includes(strategy));
    const rng = randomStream(seed);
    let drawing = false;
    const b = new Battle(
        c,
        stage,
        adviser,
        () => {
            const roll = rng();
            return drawing && forced != null ? (forced + 0.5) / c.recruitPool.length : roll;
        },
        endless,
    );
    const order = postOrder(b.fieldMap, strategy.endsWith('spread'));
    const opening = [];
    const first = {};
    const waves = [];
    const seconds = () => +b.elapsed.toFixed(3);
    let bossKill = null;
    b.onKill = (mob) => {
        if (c.enemies[mob.kind].ability === 'breakGate') bossKill = seconds();
    };
    function reinforce(count = Infinity) {
        const target = b.recruits + count;
        while (b.active && !b.blocked && b.recruits < target) {
            const slot = b.slots.indexOf(null, b.field);
            drawing = true;
            assert.ok(b.recruit());
            drawing = false;
            if (b.mode === 'ready') opening.push(c.heroes[b.slots[slot].kind].heroId);
            deploy(b, order, strategy.startsWith('merge'), limit);
            first[b.highest] ??= seconds();
        }
    }
    reinforce();
    observe?.(b);
    assert.ok(b.start());
    while (!b.over) {
        assert.ok(
            b.elapsed < (endless ? 7200 : Math.max(1200, b.level.waves.length * 75)),
            'battle timed out',
        );
        const wave = b.wave;
        b.tick(1 / 30);
        if (b.mode === 'choice') {
            const index = b.buffs.length;
            onChoice?.(b);
            assert.ok(b.choose(b.options[0]));
            if (afterChoices) reinforce(afterChoices[index] ?? 0);
        }
        if (!b.over) afterStep?.(b);
        if (!openingOnly && !afterChoices && b.active && !b.blocked) reinforce();
        // A combat merge during reinforcement may also have cleared the wave.
        if (wave !== b.wave || b.over) waves.push(seconds());
    }
    assert.equal(c.initial + b.earned - (b.recruits - b.freeRecruits) * c.price, b.coins);
    return {
        version: c.version,
        stage: b.level.levelId,
        adviser: c.advisers[adviser].id,
        strategy,
        seed,
        pool: forced == null ? 'mixed' : c.heroes[forced].heroId,
        opening: opening.join('|'),
        result: b.mode,
        seconds: seconds(),
        bossKill,
        waveEnds: waves.join('|'),
        buffs: b.buffs.join('|'),
        kills: b.kills,
        leaks: b.leaks.reduce((a, x) => a + x, 0),
        waveLeaks: b.leaks.join('|'),
        bossReached: b.bossReached,
        gate: b.gate,
        earned: b.earned,
        recruits: b.recruits,
        freeRecruits: b.freeRecruits,
        coins: b.coins,
        highest: b.highest,
        merge: b.firstMerge < 0 ? null : +b.firstMerge.toFixed(3),
        third: first[3] ?? null,
        fourth: first[4] ?? null,
        fifth: first[5] ?? null,
    };
}

function simulate(batch = seeds, choicesOnly = false) {
    const rows = [];
    function run(trial, c, options = {}, sample = batch, stages = c.stages.keys(), plans = strategies) {
        for (const stage of stages)
            for (const adviser of c.advisers.keys())
                for (const strategy of plans)
                    for (const seed of sample)
                        rows.push({ trial, ...play(c, stage, adviser, strategy, seed, options) });
    }
    if (choicesOnly) {
        // Same budget and timing as the M4 campaign touch run, across all four strategies.
        run('choices-5-3', rules, { afterChoices: [5, 3] }, batch, [3, 4, 5]);
        return rows;
    }
    run('base', rules);
    for (const factor of [2, 3]) {
        const c = structuredClone(rules);
        for (const level of c.stages) level.hp *= factor;
        run('hp' + factor, c);
    }
    run('opening', rules, { openingOnly: true });
    run(
        'stop3',
        rules,
        { limit: 3 },
        batch,
        [0],
        strategies.filter((s) => s.startsWith('merge')),
    );
    assert.ok(rules.heroes.every((h) => h.weight === 1));
    for (const forced of rules.recruitPool.keys()) run('single', rules, { forced }, [batch[0]]);
    return rows;
}

function summarize(rows) {
    const count = (fn) => rows.filter(fn).length;
    const mean = (key) => +(rows.reduce((n, r) => n + r[key], 0) / rows.length).toFixed(2);
    const times = rows.map((r) => r.seconds);
    return {
        n: rows.length,
        wins: count((r) => r.result === 'win'),
        cleanWins: count((r) => r.result === 'win' && !r.leaks),
        leaks: mean('leaks'),
        gate: mean('gate'),
        earned: mean('earned'),
        recruits: mean('recruits'),
        coins: mean('coins'),
        merged: count((r) => r.merge != null),
        third: count((r) => r.third != null),
        fourth: count((r) => r.fourth != null),
        fifth: count((r) => r.fifth != null),
        min: Math.min(...times),
        seconds: mean('seconds'),
        max: Math.max(...times),
        ...(rows.every((r) => r.stage === rules.stages[0].levelId)
            ? { inTarget: count((r) => r.seconds >= 180 && r.seconds <= 300) }
            : {}),
    };
}

function report(rows) {
    const groups = Object.groupBy(rows, (r) =>
        r.trial === 'single' ? 'single/' + r.pool : [r.trial, r.stage, r.adviser, r.strategy].join('/'),
    );
    return {
        version: rules.version,
        runs: rows.length,
        groups: Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, summarize(g)])),
    };
}

if (require.main === module) {
    const rows = simulate(seeds, process.argv.includes('--choices'));
    if (process.argv.includes('--csv')) {
        const keys = Object.keys(rows[0]);
        console.log(keys.join(','));
        for (const row of rows) console.log(keys.map((k) => row[k]).join(','));
    } else console.log(JSON.stringify(report(rows), null, 2));
}
module.exports = { deploy, postOrder, play, simulate, summarize, strategies, seeds };
