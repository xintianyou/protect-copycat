const { Worker, workerData, parentPort } = require('node:worker_threads');
const assert = require('node:assert/strict');
const { rules } = require('../tests/fixtures.cjs');
const { play, seeds, strategies, postOrder } = require('./compare-balance.cjs');
const { validate } = require('../temp/test/Battle.js');
const archived = require('../docs/bal/01-1/final.json');
const old = validate({
    ...rules,
    version: 67,
    bonds: rules.bonds.filter((g) => !['shi-lu', 'qin-lin'].includes(g.id)),
});
function sample(c, i, a, strategy, seed) {
    let boss = null,
        rear = 0,
        attacks = 0;
    const row = play(c, i, a, strategy, seed, {
        observe(b) {
            const order = postOrder(b.fieldMap, false);
            const back = new Set(order.slice(-Math.ceil(order.length / 3)));
            b.onAttack = (slot) => {
                attacks++;
                if (back.has(slot)) rear++;
            };
            const kill = b.onKill;
            b.onKill = (e, gold) => {
                kill(e, gold);
                if (c.enemies[e.kind].enemyId === 'boss')
                    boss = +(e.s / b.fieldMap.roads[e.route ?? 0].length).toFixed(6);
            };
        },
    });
    return { win: row.result === 'win', boss, breach: row.bossReached, rear, attacks };
}
const isolate = workerData?.isolate ?? process.argv.includes('--isolate');
function stage(i) {
    const rows = [];
    for (const pool of isolate ? [7] : [5, 7]) {
        const config = (c) => (pool === 5 ? c : { ...c, recruitPool: [...c.recruitPool, ...c.reservePool] });
        for (const a of rules.adviserPool.keys())
            for (const strategy of strategies)
                for (const seed of seeds.slice(0, 4)) {
                    if (isolate) {
                        const single = (id) =>
                            sample(
                                config({
                                    ...rules,
                                    bonds: rules.bonds.filter(
                                        (g) => g.id === id || old.bonds.some((o) => o.id === g.id),
                                    ),
                                }),
                                i,
                                a,
                                strategy,
                                seed,
                            );
                        rows.push({
                            stage: i + 1,
                            pool,
                            adviser: rules.adviserPool[a],
                            strategy,
                            seed,
                            shi: single('shi-lu'),
                            qin: single('qin-lin'),
                        });
                        continue;
                    }
                    const before = sample(config(old), i, a, strategy, seed),
                        after = sample(config(rules), i, a, strategy, seed);
                    if (pool === 5) assert.deepEqual(after, before);
                    rows.push({
                        stage: i + 1,
                        pool,
                        adviser: rules.adviserPool[a],
                        strategy,
                        seed,
                        before,
                        after,
                    });
                }
        if (!isolate)
            assert.equal(
                rows.filter((r) => r.pool === pool && r.before.win).length,
                archived[i].winsByPool[pool],
            );
    }
    return rows;
}
if (parentPort) {
    for (let i = workerData.start; i < 30; i += workerData.step) parentPort.postMessage(stage(i));
} else {
    const results = [];
    const step = 7;
    const jobs = Array.from(
        { length: step },
        (_, start) =>
            new Promise((resolve, reject) => {
                const worker = new Worker(__filename, { workerData: { start, step, isolate } });
                worker.on('message', (rows) => {
                    results[rows[0].stage - 1] = rows;
                    console.error('stage', rows[0].stage);
                });
                worker.on('error', reject);
                worker.on('exit', (code) => (code ? reject(Error(String(code))) : resolve()));
            }),
    );
    Promise.all(jobs).then(() => {
        assert.equal(results.flat().length, isolate ? 1920 : 3840);
        console.log(JSON.stringify(results.flat()));
    });
}
