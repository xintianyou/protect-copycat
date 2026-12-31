const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, validate } = require('../temp/test/Battle.js');
const { battleRules } = require('../temp/test/Progress.js');
const { enemy, rules } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const rally = rules.buffPool.indexOf('rally');
const recruit = [196, 1214];
const action = [544, 1214];

function offer(b, wave = 2) {
    b.mode = 'fight';
    b.wave = wave - 1;
    b.plan = [];
    b.rng = () => (rally + 0.5) / b.c.buffs.length;
    b.tick(1 / 30);
    assert.equal(b.mode, 'choice');
}

test('M4-08 one non-stackable use follows the effect even when cards are reordered', () => {
    const c = structuredClone(rules);
    c.buffPool.reverse();
    for (const value of [0, 0.5, 2, NaN]) {
        c.buffs[rally].value = value;
        assert.throws(() => validate(c), /强化配置/);
    }
    c.buffs[rally].value = 1;
    c.buffs[rally].stackable = true;
    assert.throws(() => validate(c), /强化配置/);
    c.buffs[rally].stackable = false;
    const b = new Battle(validate(c));
    b.mode = 'choice';
    b.options = [0, 1, 2];
    assert.ok(b.choose(b.c.buffPool.indexOf('rally')));
    assert.equal(b.recruitPrice, 0);
    assert.ok(b.recruit());
    assert.equal(b.recruitPrice, c.price);
});

test('M4-08 a full reserve, hide, paused taps and invalid draws never spend a use or reroll a blocked tap', () => {
    const b = new Battle(rules);
    for (let i = 0; i < rules.reserve; i++) assert.ok(b.recruit());
    assert.equal(b.coins, 0);
    offer(b);
    assert.equal(b.options[0], rally);
    assert.ok(!b.recruit());
    b.hide();
    assert.ok(!b.choose(rally));
    b.show();
    assert.ok(b.choose(rally));
    assert.ok(!b.choose(rally));
    let draws = 0;
    b.rng = () => (++draws === 1 ? NaN : 0);
    for (let i = 0; i < 5; i++) assert.ok(!b.recruit());
    assert.equal(b.blocked, '储备已满');
    assert.equal(b.move(b.field, 0), 'move');
    assert.equal(b.blocked, '');
    b.hide();
    assert.ok(!b.recruit());
    b.show();
    assert.ok(b.paused && !b.recruit());
    assert.equal(draws, 0);
    b.paused = false;
    assert.ok(!b.recruit());
    assert.deepEqual([b.coins, b.freeRecruits, b.recruits, b.recruitPrice], [0, 0, 5, 0]);
    assert.ok(b.recruit());
    assert.equal(b.move(b.field, 1), 'move');
    assert.equal(b.blocked, '铜钱不足');
    assert.ok(!b.recruit());
    assert.deepEqual([draws, b.coins, b.freeRecruits, b.recruits, b.recruitPrice], [2, 0, 1, 6, 100]);
    offer(b, 4);
    assert.ok(!b.options.includes(rally));
    assert.ok(b.choose(b.options[0]));
    assert.equal(b.recruitPrice, 100);
});

test('M4-08 free then paid draws independently cover all 36 pairs with six heroes', () => {
    for (const outgoing of [null, ...rules.recruitPool]) {
        const c = battleRules(rules, {
            hall: 0,
            training: { 'shi-jin': 1 },
            swap: outgoing ? { incoming: 'shi-jin', outgoing } : undefined,
        });
        const pairs = new Set();
        for (let i = 0; i < 6; i++)
            for (let j = 0; j < 6; j++) {
                const b = new Battle(c);
                offer(b);
                assert.ok(b.choose(rally));
                const rolls = [i / 6, (j + 1) / 6 - 1e-9];
                b.rng = () => rolls.shift();
                assert.ok(b.recruit());
                assert.equal(b.coins, 500);
                assert.ok(b.recruit());
                assert.equal(b.coins, 400);
                const [a, d] = b.slots.slice(b.field);
                assert.deepEqual([a.kind, d.kind, a.level, d.level], [i, j, 1, 1]);
                pairs.add([c.heroes[a.kind].heroId, c.heroes[d.kind].heroId].join('|'));
                assert.equal(b.firstPair >= 0, i === j);
                assert.equal(b.move(b.field, b.field + 1), i === j ? 'merge' : 'swap');
                assert.equal(b.freeRecruits, 1);
                assert.equal(rolls.length, 0);
            }
        assert.equal(pairs.size, 36);
    }
});

test('M4-08 unspent rally survives the second choice and dismissal, without granting gold on pick', () => {
    const b = new Battle(rules);
    assert.ok(b.recruit());
    offer(b);
    assert.ok(b.choose(rally));
    offer(b, 4);
    assert.ok(!b.options.includes(rally));
    assert.ok(b.choose(b.options[0]));
    assert.equal(b.coins, 400);
    assert.ok(b.dismiss(b.field));
    assert.equal(b.coins, 450);
    b.tick(0.25);
    b.mode = 'fight';
    assert.ok(b.recruit());
    assert.equal(b.coins, 450);
    assert.ok(b.dismiss(b.field));
    assert.ok(b.recruit());
    assert.deepEqual([b.coins, b.earned, b.recruits, b.freeRecruits], [400, 0, 3, 1]);
});

for (const use of [false, true])
    test('M4-08 old save, double tap, dismissal and defeat retry, free recruit used = ' + use, () => {
        const original = require('../docs/v13/m4-06/legacy.json').progress;
        const { b, app, tap, drag, events, slot, labels, data } = scene(structuredClone(original));
        tap(recruit);
        drag(b.field, 0);
        tap(action);
        b.wave = 1;
        b.leaks = [0, 0];
        b.plan = [];
        b.rng = () => (rally + 0.5) / b.c.buffs.length;
        app.update(0.05);
        assert.match(labels(), /英雄集结 下一次召唤免费/);
        tap([360, 548]);
        tap([360, 548]);
        assert.deepEqual(b.buffs, [rally]);
        assert.match(labels(), /免费召唤/);
        if (use) {
            const stale = app.hits.find((h) => h.x === 196).run;
            tap(recruit);
            stale();
            assert.deepEqual([b.coins, b.recruits, b.freeRecruits], [400, 2, 1]);
            assert.match(labels(), /召唤  ·  100 铜钱/);
            tap(recruit);
            assert.deepEqual([b.coins, b.recruits, b.freeRecruits], [300, 3, 1]);
            tap(slot(b.field));
            tap(action);
            events.hide();
            events.show();
            tap([485, 715]);
            assert.equal(b.coins, 300);
            tap([360, 742]);
            tap(slot(b.field));
            tap(action);
            tap([485, 715]);
            tap([485, 715]);
            assert.deepEqual([b.coins, b.recruitPrice], [350, 100]);
        }
        b.mode = 'fight';
        b.plan = [];
        b.mobs = [enemy(b.road, b.road.length - 0.1, 4, 9999)];
        app.update(0.05);
        app.update(0.05);
        assert.equal(b.mode, 'loss');
        tap([360, 819]);
        assert.deepEqual(app.profile, { ...original, unlocked: rules.campaign.slice(0, 7) });
        const [run] = JSON.parse(data.get('ls.trials.1'));
        assert.deepEqual(run.buffIds, ['rally']);
        assert.deepEqual([run.freeRecruits, run.recruits, run.coins], use ? [1, 3, 350] : [0, 1, 400]);
        assert.deepEqual(
            [app.b.buffs, app.b.coins, app.b.recruitPrice, app.b.freeRecruits],
            [[], 500, 100, 0],
        );
        tap(recruit);
        assert.equal(app.b.coins, 400);
    });

test('M4-08 a free recruit counts once toward muster even when dismissed, with no persistent credit', () => {
    const { initialProgress, settleBattle, questGains } = require('../temp/test/Progress.js');
    const p = initialProgress(rules.campaign);
    const b = new Battle(rules);
    offer(b);
    assert.ok(b.choose(rally));
    assert.ok(b.recruit());
    assert.ok(b.dismiss(b.field));
    b.mode = 'loss';
    settleBattle(p, b);
    settleBattle(p, b);
    assert.equal(questGains(b).muster, 1);
    assert.equal(p.quests.muster.progress, 1);
    assert.equal(new Battle(battleRules(rules, p)).recruitPrice, rules.price);
});

test('M4-08 matched fourth-stage boss reaches the gate with 13 recruits but falls to a 14th on the same spend', () => {
    const { compare, recover } = require('../tools/compare-rally.cjs');
    const report = compare([3816266529]);
    const trace = report.traces['choices/five/lost'];
    assert.equal(trace.before.row.bossKill, 296);
    assert.equal(trace.after.hits.at(-1).remaining, 452);
    const { before, after } = recover(report)[0];
    assert.equal(before.stage, 'chained-cavalry');
    assert.deepEqual([before.recruits, after.recruits, after.freeRecruits, after.bossKill], [13, 14, 1, 286]);
});
