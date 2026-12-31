const test = require('node:test');
const assert = require('node:assert/strict');
const { rules: current, enemy } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const { read, save, complete, initialProgress } = require('../temp/test/Progress.js');
const rules = { ...current, campaign: current.campaign.slice(0, 6), stages: current.stages.slice(0, 6) };
const stages = [...current.stages];
while (stages.length < 13)
    stages.push({
        ...stages.at(-1),
        name: '样章' + (stages.length + 1),
        requires: stages.at(-1).levelId,
        levelId: 'sample-' + (stages.length + 1),
    });
const campaign = stages.map((s) => s.levelId);
const config = { ...rules, stages, campaign };
test('PROD-04.1 six-stage save, backup recovery, downgrade replay and restore', () => {
    const data = new Map();
    const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
    const p = initialProgress(rules.campaign);
    rules.campaign.forEach((_, i) => complete(p, rules.campaign, i));
    p.silver = 123;
    assert.ok(save(store, p, rules));
    const key = 'ls.progress.5';
    data.set(key, '{');
    const q = read(store, campaign, config);
    assert.deepEqual(q.unlocked, campaign.slice(0, 7));
    assert.equal(q.silver, 123);
    assert.equal(complete(q, campaign, 7), false);
    for (let i = 6; i < 12; i++) complete(q, campaign, i);
    assert.ok(save(store, q, config));
    const old = JSON.parse(data.get(key));
    assert.deepEqual(old.unlocked, rules.campaign);
    assert.equal(old.cleared, 6);
    const replay = read(store, rules.campaign, rules);
    replay.silver += 5;
    complete(replay, rules.campaign, 0);
    assert.ok(save(store, replay, rules));
    data.set(key + '.chapters', 'bad');
    data.set(key, 'bad');
    const restored = read(store, campaign, config);
    assert.equal(restored.silver, 128);
    assert.equal(restored.cleared, 12);
    assert.deepEqual(restored.unlocked, campaign.slice(0, 13));
    assert.equal(read(store, [...rules.campaign, 'different']).cleared, 6);
});
test('PROD-04.1 sixth win opens seventh, replay and locked chapter navigation', () => {
    const { app, tap, labels, drag } = scene({ cleared: 5, guided: true }, config);
    app.stage = 5;
    app.newGame();
    app.render();
    const b = app.b;
    tap([196, 1214]);
    drag(b.field, 0);
    tap([544, 1214]);
    b.wave = b.level.waves.length - 1;
    b.leaks = b.level.waves.map(() => 0);
    b.plan = [];
    b.mobs.push(enemy(b.road, 500, 4, 0, 45));
    app.update(0.04);
    assert.equal(b.mode, 'win');
    tap([360, 780]);
    app.render();
    assert.equal(app.stage, 6);
    assert.match(labels(), /第7关.*第8关 · 未解锁.*首胜/);
    tap([494, 318]);
    assert.equal(app.stage, 6);
    tap([548, 157]);
    app.render();
    assert.match(labels(), /通关第12关后开启本章/);
    tap([360, 970]);
    app.render();
    tap([172, 157]);
    app.render();
    tap([226, 318]);
    app.render();
    assert.match(labels(), /重玩获胜/);
    tap([360, 970]);
    assert.equal(app.b.stage, 0);
});

const { rewardFor } = require('../temp/test/Growth.js');
const legacyIds =
    'liangshan birthday-gifts zhu-manor chained-cavalry heroes-assembly tong-guan lake-crossing watermill reed-defense bridge-defense cove-defense sluice-defense'.split(
        ' ',
    );
for (const size of [6, 12])
    for (const damaged of [false, true]) {
        test(`PROD-04.3 ${size} -> 30 -> ${size} -> 30, damaged primary: ${damaged}`, () => {
            const ids = legacyIds.slice(0, size);
            assert.deepEqual(current.campaign.slice(0, size), ids);
            assert.deepEqual(
                current.stages.slice(0, size).map((s) => s.levelId),
                ids,
            );
            const old = { ...current, campaign: ids, stages: current.stages.slice(0, size) };
            const data = new Map();
            const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
            const key = 'ls.progress.5';
            const p = initialProgress(ids);
            ids.forEach((_, i) => complete(p, ids, i));
            p.silver = 123;
            assert.ok(save(store, p, old));
            if (size === 6) assert.equal(data.has(key + '.chapters'), false);
            const check = (c, n, balance) => {
                const q = read(store, c.campaign, c);
                assert.equal(q.cleared, n);
                assert.deepEqual(q.unlocked, c.campaign.slice(0, n + 1));
                assert.equal(q.silver, balance);
                for (let i = 0; i < q.unlocked.length; i++) assert.equal(rewardFor(c, q, i).first, i === n);
                return q;
            };
            const q = check(current, size, 123);
            let balance = 123;
            for (let i = size; i < 30; i++) {
                const reward = rewardFor(current, q, i);
                assert.ok(reward.first);
                q.silver += reward.amount;
                balance += current.stages[i].firstRewards[0].amount;
                complete(q, current.campaign, i);
            }
            assert.ok(save(store, q, current));
            if (damaged) data.set(key + '.chapters', '{');
            const replay = check(old, size, balance);
            replay.silver += rewardFor(old, replay, size - 1).amount;
            complete(replay, ids, size - 1);
            assert.ok(save(store, replay, old));
            check(current, 30, balance + old.stages[size - 1].repeatRewards[0].amount);
        });
    }
