const test = require('node:test');
const assert = require('node:assert/strict');
const levels = require('../assets/resources/levels.json');
const { importConfig } = require('../server/dist/config');
const { createApp } = require('../server/dist/main');

test('CFG-01 current and historical HTTP reads preserve all 30 stages and catalog fields', async (t) => {
    const app = await createApp(
        {
            async end() {},
            async query() {
                return [[{ version: 69 }]];
            },
            async execute() {
                return [[]];
            },
        },
        {},
    );
    t.after(() => app.close());
    await app.listen(0, '127.0.0.1');
    const url = (await app.getUrl()) + '/v1/config/';
    for (const path of ['current?schema=1', '69']) {
        const res = await fetch(url + path);
        assert.equal(res.status, 200);
        const data = await res.json();
        assert.equal(data.rules.stages.length, 30);
        assert.deepEqual(data, { schema: 1, version: 69, rules: levels });
    }
    for (const [path, status] of [
        ['current?schema=2', 409],
        ['69?schema=0', 409],
        ['68', 404],
        ['69x', 400],
        ['069', 400],
    ])
        assert.equal((await fetch(url + path)).status, status);
});

test('CFG-01 invalid imports fail before becoming readable', () => {
    for (const mutate of [
        (r) => (r.version = 70),
        (r) => (r.gate = '1000'),
        (r) => (r.heroes[0].interval = 0),
        (r) => (r.enemies[0].hp = Infinity),
        (r) => (r.stages[29].waves[0][0] = -1),
        (r) => (r.stages[10].mapId = '../missing'),
        (r) => (r.stages[0].firstRewards[0].amount = 0),
        (r) => (r.bonds[0].members[0] = 'missing'),
        (r) => (r.challenge.end = r.challenge.start),
        (r) => (r.quests[0].silver = 1.5),
        (r) => r.reserve++,
        (r) => delete r.trainingCosts,
        (r) => (r.unknown = true),
    ]) {
        const copy = structuredClone(levels);
        mutate(copy);
        assert.throws(() => importConfig(copy, 69), undefined, String(mutate));
    }
});

test('CFG-03 server accepts extra waves and sparse tuning, rejects unknown targets', () => {
    const copy = structuredClone(levels);
    copy.version = 70;
    copy.tuning = { 'chapter3.normal.hp': 0.9, 'tiger-defense.boss.hp': 0.85 };
    copy.stages[0].waves.unshift(copy.stages[0].waves[0]);
    assert.deepEqual(JSON.parse(importConfig(copy, 70)).rules, copy);
    copy.tuning['global.unknown.damage'] = 2;
    assert.throws(() => importConfig(copy, 70), /tuning/);
});

test('ECO-01 version 69 totals and versioned economy across client and server', () => {
    const seed = require('../server/src/config-69.json');
    const sum = (values) => values.reduce((a, b) => a + b, 0);
    const c = JSON.parse(importConfig(seed, 69)).rules;
    assert.equal(sum(c.stages.map((s) => s.firstRewards[0].amount)), 12750);
    assert.equal(
        c.heroes.length * sum(c.trainingCosts) +
            sum(c.shockMastery.costs) +
            sum(Object.values(c.village).flatMap((v) => v.costs)),
        11250,
    );
    const draft = structuredClone(c);
    draft.version = 70;
    draft.tuning = { 'endless.milestoneSilver': 7, 'endless.bossSilver': 11 };
    for (const r of [draft.stages[0].firstRewards, draft.stages[0].repeatRewards]) r[0].amount++;
    draft.quests[0].silver++;
    draft.challenge.silver++;
    draft.trainingCosts[0]++;
    draft.shockMastery.costs[0]++;
    draft.village.hall.costs[0]++;
    const published = JSON.parse(importConfig(draft, 70)).rules;
    assert.deepEqual(published, draft);
    const { endlessGain } = require('../server/compiled-rules/Growth');
    const { nextMilestone, settleBattle, endlessReceipt } = require('../temp/test/Progress');
    const { Battle } = require('../temp/test/Battle');
    const { rules } = require('./fixtures.cjs');
    assert.equal(endlessGain(5, 15, c.tuning), 15);
    assert.equal(endlessGain(5, 15, published.tuning), 25);
    assert.deepEqual(nextMilestone(5, published.tuning), { wave: 10, amount: 18 });
    const b = new Battle({ ...published, maps: rules.maps }, 0, 0, Math.random, true);
    Object.assign(b, { mode: 'loss', wave: 15 });
    settleBattle({ silver: 0, endlessBest: 5 }, b);
    assert.equal(endlessReceipt(b).amount, 25);
    for (const key of Object.keys(draft.tuning))
        for (const n of [0, 1.5, 1000000])
            assert.throws(() => importConfig({ ...draft, tuning: { [key]: n } }, 70), /tuning/);
});
