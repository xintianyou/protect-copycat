const assert = require('node:assert/strict');
const { sevenBuffs: rules, sixBuffs } = require('../tests/fixtures.cjs');
const { compareBuff } = require('./compare-buffs.cjs');
const { play, seeds, postOrder } = require('./compare-balance.cjs');

const compare = (batch) => compareBuff('burst', { six: sixBuffs }, rules, batch);
const burst = rules.buffPool.indexOf('burst');
const placebo = structuredClone(rules);
placebo.buffs[burst].value = 0;

// Keep all five starters deployed. After both draws, combine the same pair
// during the break or as the boss enters the destination circle.
function timed(c, stage, adviser, strategy, seed, wait) {
    const burst = c.buffPool.indexOf('burst');
    const { radius, value } = c.buffs[burst];
    let pair, event;
    const offers = [];
    const onChoice = (b) => offers.push(b.options.map((i) => b.c.buffPool[i]));
    function afterStep(b) {
        if (event || b.buffs.length !== 2 || !b.buffs.includes(burst)) return;
        if (!pair) {
            const order = postOrder(b.fieldMap, strategy.endsWith('spread')).slice(0, 5);
            const dest = order.find(
                (i) => b.fieldMap.distances[i] <= radius && order.some((j) => b.result(j, i) === 'merge'),
            );
            if (dest == null) {
                event = { noPair: true };
                return;
            }
            pair = [order.find((j) => b.result(j, dest) === 'merge'), dest];
        }
        if (wait && b.wave !== b.level.waves.length - 1) return;
        const center = b.stand(pair[1]);
        const boss = b.mobs.find((e) => e.kind === 4);
        if (wait && (!boss || Math.hypot(boss.x - center.x, boss.y - center.y) > radius)) return;
        const before = boss?.hp;
        assert.equal(b.move(...pair), 'merge');
        event = {
            slot: center.slotId,
            second: +b.elapsed.toFixed(3),
            hp: before,
            remaining: boss?.hp,
            bursts: b.bursts,
            hits: b.burstHits,
            kills: b.burstKills,
        };
        assert.equal(b.bursts, Number(wait && value > 0));
        if (wait && value > 0) assert.ok(before > boss.hp);
    }
    const row = play(c, stage, adviser, strategy, seed, { openingOnly: true, onChoice, afterStep });
    return { offers, event, row };
}

function timing(batch = seeds) {
    const stages = {},
        examples = {};
    let runs = 0;
    for (const [stage, id] of rules.campaign.entries()) {
        const results = () => ({ wins: 0, bossReached: 0, bossKills: 0 });
        const group = (stages[id] = {
            picked: 0,
            paired: 0,
            intercepts: 0,
            hits: 0,
            kills: 0,
            bossLastHits: 0,
            early: results(),
            off: results(),
            live: results(),
            gained: 0,
            lost: 0,
        });
        for (const strategy of ['fill-entry', 'fill-spread'])
            for (const adviser of rules.advisers.keys())
                for (const seed of batch) {
                    const run = (c, wait) => {
                        runs++;
                        return timed(c, stage, adviser, strategy, seed, wait);
                    };
                    const early = run(rules, false);
                    if (!early.event) continue;
                    group.picked++;
                    if (early.event.noPair) continue;
                    group.paired++;
                    const off = run(placebo, true),
                        live = run(rules, true);
                    for (const [name, { row, offers }] of Object.entries({ early, off, live })) {
                        assert.deepEqual(offers, early.offers);
                        assert.equal(row.opening, early.row.opening);
                        group[name].wins += Number(row.result === 'win');
                        group[name].bossReached += Number(row.bossReached);
                        group[name].bossKills += Number(row.bossKill != null);
                    }
                    if (!live.event) {
                        assert.deepEqual(live, off);
                        continue;
                    }
                    const e = live.event;
                    assert.equal(e.slot, early.event.slot);
                    for (const key of ['slot', 'second', 'hp']) assert.equal(e[key], off.event[key]);
                    group.intercepts++;
                    group.hits += e.hits;
                    group.kills += e.kills;
                    group.bossLastHits += Number(e.remaining <= 0);
                    const sample = { early, off, live };
                    if (e.remaining <= 0) examples.lastHit ??= sample;
                    if (live.row.result !== off.row.result) {
                        const key = live.row.result === 'win' ? 'gained' : 'lost';
                        group[key]++;
                        examples[key] ??= sample;
                    }
                }
    }
    return { version: rules.version, runs, stages, examples };
}
if (require.main === module)
    console.log(JSON.stringify(process.argv.includes('--timing') ? timing() : compare(), null, 2));
module.exports = { compare, timing, timed };
