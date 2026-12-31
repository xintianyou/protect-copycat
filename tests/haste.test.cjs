const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, validate } = require('../temp/test/Battle.js');
const { rules, fiveBuffs, enemy } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const rain = rules.buffPool.indexOf('rain');
const step = 1 / 30;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' != ' + b);

function recruit(b, id, slot) {
    const kind = b.c.recruitPool.indexOf(id);
    assert.ok(kind >= 0);
    const reserve = b.slots.indexOf(null, b.field);
    b.rng = () => (kind + 0.5) / 5;
    assert.ok(b.recruit());
    return b.move(reserve, slot);
}

function finish(b, wave, rolls) {
    b.mode = 'fight';
    b.wave = wave - 1;
    b.plan = [];
    b.rng = () => rolls.shift();
    b.tick(step);
    assert.equal(b.mode, 'choice');
    assert.equal(rolls.length, 0);
    assert.equal(new Set(b.options).size, 3);
}

test('M4-07 / M4-08 / M4-09 / M4-18 all ordered triples at waves 2 and 4, no repeat or unoffered pick', () => {
    assert.deepEqual(rules.buffPool, ['wall', 'wealth', 'fury', 'fear', 'rain', 'rally', 'burst', 'hunt']);
    assert.deepEqual(rules.choiceAfter, [2, 4]);
    assert.ok(rules.buffs.every((v) => v.stackable === false));
    for (const previous of [null, ...rules.buffs.keys()]) {
        const n = rules.buffs.length - Number(previous !== null);
        const triples = new Set();
        const b = new Battle(rules);
        for (let i = 0; i < n; i++)
            for (let j = 0; j < n - 1; j++)
                for (let k = 0; k < n - 2; k++) {
                    b.buffs = previous === null ? [] : [previous];
                    finish(b, previous === null ? 2 : 4, [
                        (i + 0.5) / n,
                        (j + 0.5) / (n - 1),
                        (k + 0.5) / (n - 2),
                    ]);
                    triples.add(b.options.join('|'));
                    assert.ok(b.options.every((x) => rules.buffs[x] && x !== previous));
                    assert.ok(!b.choose(rules.buffs.findIndex((_, x) => !b.options.includes(x))));
                    const pick = b.options[1];
                    assert.ok(b.choose(pick));
                    assert.ok(!b.choose(pick));
                }
        assert.equal(triples.size, n * (n - 1) * (n - 2));
    }
});

test('M4-07 remaining cooldown scales once in field and reserve and survives merge, swap, pause and redeployment', () => {
    const b = new Battle(rules);
    recruit(b, 'lin', 0);
    recruit(b, 'hua', 1);
    recruit(b, 'li', 2);
    b.move(1, b.field);
    b.slots[0].cd = 0.575 + step;
    b.slots[b.field].cd = 0.46;
    b.slots[2].cd = 0.4 + step;
    finish(b, 2, [(rain + 0.5) / rules.buffs.length, 0, 0]);
    b.hide();
    assert.ok(!b.choose(rain));
    b.show();
    assert.ok(b.choose(rain));
    assert.ok(!b.choose(rain));
    near(b.slots[0].cd, 0.5);
    near(b.slots[b.field].cd, 0.4);
    near(b.slots[2].cd, 0.4);
    b.hide();
    b.tick(0.25);
    b.show();
    b.tick(0.25);
    assert.ok(b.paused);
    b.paused = false;
    b.tick(0.25);
    assert.equal(b.move(b.field, 2), 'swap');
    assert.ok(b.hasBond('lin-hua'));
    assert.equal(recruit(b, 'lin', 0), 'merge');
    assert.equal(recruit(b, 'hua', 1), 'move');
    assert.equal(b.move(1, 0), 'swap');
    assert.equal(b.slots[1].level, 2);
    near(b.slots[1].cd, 0.5);
    near(b.slots[2].cd, 0.4);
    near(b.slots[0].cd, 0);
    b.mode = 'fight';
    b.plan = [];
    b.mobs = [enemy(b.road, 0, 0, 10000)];
    const fired = [];
    b.onAttack = (slot) => fired.push(slot);
    for (let i = 1; i <= 15; i++) {
        const { x, y } = b.stand(i === 12 ? 2 : i === 15 ? 1 : 0);
        Object.assign(b.mobs[0], { x: x + 20, y });
        b.tick(step);
        if (i === 1) near(b.slots[0].cd, 0.8);
        if (i === 12) near(b.slots[2].cd, 0.8);
    }
    assert.deepEqual(fired, [0, 2, 1]);
    near(b.slots[1].cd, 1);
    near(b.slots[b.field].cd, 0.4);
});

function cadence(id, boost, bond = false, adviser = 0) {
    const b = new Battle(rules, 0, adviser);
    const place = (hero, slot, cd) =>
        (b.slots[slot] = {
            id: slot + 1,
            kind: rules.heroes.findIndex((h) => h.heroId === hero),
            cd,
            level: 1,
        });
    place(id, 0, 0);
    if (bond) place(id === 'lin' ? 'hua' : 'lin', 1, 100);
    if (boost) {
        finish(b, 2, [(rain + 0.5) / rules.buffs.length, 0, 0]);
        assert.ok(b.choose(rain));
    }
    b.plan = [];
    b.mode = 'fight';
    const { x, y } = b.stand(0);
    const targets = [0, 1, 0].map((kind, i) => enemy(b.road, 500 - i * 50, kind, 10000, i + 1));
    b.mobs = targets;
    const times = [];
    b.onAttack = (_, target) => {
        assert.equal(target, targets[0]);
        times.push(Math.round(b.elapsed * 30));
    };
    // Pin the three targets in place before each step to keep continuous contact.
    for (let i = 0; i < 150 && times.length < 4; i++) {
        targets.forEach((t, j) => Object.assign(t, { x: x + 70 + j * 40, y: y + (j === 2 ? 35 : 0) }));
        b.tick(step);
    }
    assert.equal(times.length, 4);
    return {
        steps: times.slice(1).map((v, i) => v - times[i]),
        damage: targets.map((t) => (10000 - t.hp) / 4),
    };
}

test('M4-07 measured 30 Hz attack cadence and HP deltas, armor, strip edge and independent Lin-Hua damage', () => {
    for (const [id, normal, fast, solo, pair] of [
        ['lin', 35, 30, [66, 57, 0], [67, 58, 0]],
        ['hua', 28, 24, [37, 0, 0], [38, 0, 0]],
    ])
        for (const boost of [false, true])
            for (const bond of [false, true]) {
                assert.deepEqual(cadence(id, boost, bond), {
                    steps: Array(3).fill(boost ? fast : normal),
                    damage: bond ? pair : solo,
                });
            }
    for (const [id, steps] of [
        ['lu', 36],
        ['wu-song', 41],
        ['li', 17],
        ['shi-jin', 12],
    ]) {
        const base = cadence(id, false);
        assert.deepEqual(base.steps, Array(3).fill(steps));
        assert.deepEqual(cadence(id, true), base);
    }
});

test('M4-07 scene hide/show, double tap, old save and boss defeat retry clear the effect', () => {
    const old = require('../docs/v13/m4-06/legacy.json').progress;
    const { app, b, tap, events, labels, data } = scene(structuredClone(old));
    recruit(b, 'lin', 0);
    tap([544, 1214]);
    b.wave = 1;
    b.leaks = [0, 0];
    b.plan = [];
    b.rng = () => (rain + 0.5) / b.c.buffs.length;
    app.update(0.05);
    assert.equal(b.mode, 'choice');
    const offers = [...b.options];
    events.hide();
    app.update(12);
    events.show();
    app.update(12);
    assert.deepEqual(b.options, offers);
    assert.match(labels(), /枪林如雨 全体远程好汉攻速 \+15%/);
    tap([360, 548]);
    tap([360, 548]);
    assert.deepEqual(b.buffs, [rain]);
    b.mode = 'fight';
    b.plan = [];
    b.mobs = [enemy(b.road, b.road.length - 0.1, 4, 9999)];
    app.update(0.05);
    app.update(0.05);
    assert.equal(b.mode, 'loss');
    tap([360, 819]);
    assert.deepEqual(app.profile, { ...old, unlocked: rules.campaign.slice(0, 7) });
    assert.deepEqual(JSON.parse(data.get('ls.trials.1'))[0].buffIds, ['rain']);
    assert.deepEqual(app.b.buffs, []);
    recruit(app.b, 'lin', 0);
    assert.ok(app.b.start());
    app.b.plan = [];
    const { x, y } = app.b.stand(0);
    app.b.mobs = [{ ...enemy(app.b.road, 0), x: x + 20, y }];
    app.b.tick(step);
    near(app.b.slots[0].cd, 1.15);
});

test('M4-07 ranged speed follows effect and configured value even if pool order changes', () => {
    const c = structuredClone(rules);
    c.buffPool.unshift(...c.buffPool.splice(rain, 1));
    const buff = c.buffs.find((v) => v.id === 'rain');
    for (const value of [-1, 0, NaN, Infinity]) {
        buff.value = value;
        assert.throws(() => validate(c), /强化配置/);
    }
    buff.value = 0.25;
    const b = new Battle(validate(c));
    recruit(b, 'lin', 0);
    b.slots[0].cd = 1 + step;
    finish(b, 4, [0, 0, 0]);
    assert.ok(b.choose(0));
    near(b.slots[0].cd, 0.8);
});

test('M4-07 isolates haste on wave four and recovers the changed sixth-stage interception by spreading out', () => {
    const { compare } = require('../tools/compare-haste.cjs');
    const { play } = require('../tools/compare-balance.cjs');
    const seed = 3816266529;
    const result = compare([seed]);
    const gain = result.traces['choices/placebo/gained'];
    assert.equal(gain.after.row.stage, 'chained-cavalry');
    assert.deepEqual(gain.before.offers, gain.after.offers);
    assert.deepEqual([gain.before.hits.at(-1).remaining, gain.after.row.bossKill], [452, 296]);
    const loss = result.traces['choices/four/lost'];
    assert.equal(loss.after.row.stage, 'tong-guan');
    assert.deepEqual([loss.before.offers[1][0], loss.after.offers[1][0]], ['fear', 'rain']);
    assert.equal(loss.after.hits.at(-1).remaining, 315);
    const spread = play(fiveBuffs, 5, 0, 'fill-spread', seed, { afterChoices: [5, 3] });
    assert.equal(spread.opening, loss.after.row.opening);
    assert.equal(spread.buffs, loss.after.row.buffs);
    assert.deepEqual([spread.recruits, spread.kills, spread.leaks, spread.bossKill], [13, 336, 0, 394.333]);
});

const song = rules.adviserPool.indexOf('song-jiang');

test('M4-11 all six heroes attack faster with Song, same damage, Rain adds only to ranged speed', () => {
    for (const [id, steps, stacked] of [
        ['lu', 33, 33],
        ['lin', 32, 28],
        ['wu-song', 37, 37],
        ['hua', 26, 23],
        ['li', 15, 15],
        ['shi-jin', 11, 11],
    ]) {
        const bond = id === 'lin' || id === 'hua';
        const normal = cadence(id, false, bond);
        for (const rain of [false, true]) {
            const result = cadence(id, rain, bond, song);
            assert.deepEqual(result.damage, normal.damage);
            assert.deepEqual(result.steps, Array(3).fill(rain ? stacked : steps));
            assert.ok(result.steps[0] < normal.steps[0]);
        }
    }
});

test('M4-11 Rain rescales partial Song cooldowns once, including reserve, then affects later recruits and merges', () => {
    const b = new Battle(rules, 0, song);
    recruit(b, 'lin', 0);
    recruit(b, 'hua', 1);
    recruit(b, 'li', 2);
    b.move(1, b.field);
    b.slots[0].cd = 1.15 / 1.1 / 2 + step;
    b.slots[b.field].cd = 0.92 / 1.1 / 4;
    b.slots[2].cd = 0.25 + step;
    finish(b, 2, [(rain + 0.5) / rules.buffs.length, 0, 0]);
    assert.ok(b.choose(rain));
    assert.ok(!b.choose(rain));
    near(b.slots[0].cd, 0.46);
    near(b.slots[b.field].cd, 0.184);
    near(b.slots[2].cd, 0.25);
    b.hide();
    b.tick(0.2);
    b.show();
    b.paused = false;
    assert.equal(recruit(b, 'lin', 0), 'merge');
    assert.equal(recruit(b, 'hua', 1), 'move');
    assert.equal(b.move(0, 1), 'swap');
    near(b.slots[1].cd, 0.46);
    assert.equal(b.slots[1].level, 2);
    b.mode = 'fight';
    b.plan = [];
    const e = enemy(b.road, 0, 0, 10000);
    b.mobs = [e];
    const hits = [];
    b.onAttack = (slot) => hits.push([slot, Math.round(b.elapsed * 30)]);
    for (let i = 1; i <= 14; i++) {
        const { x, y } = b.stand(i === 8 ? 2 : i === 14 ? 1 : 0);
        Object.assign(e, { x: x + 20, y });
        b.tick(step);
        if (i === 1) near(b.slots[0].cd, 0.736);
        if (i === 8) near(b.slots[2].cd, 0.5);
    }
    assert.deepEqual(
        hits.map(([slot]) => slot),
        [0, 2, 1],
    );
    assert.equal(hits[2][1] - hits[0][1], 13);
    near(b.slots[1].cd, 0.92);
    near(b.slots[b.field].cd, 0.184);
});
