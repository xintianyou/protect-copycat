const test = require('node:test');
const assert = require('node:assert/strict');
const { rules, fourBuffs, campaignPlan } = require('./fixtures.cjs');
const { Battle } = require('../temp/test/Battle.js');
const { scene } = require('./scene.cjs');
const { read, settleBattle, victoryReceipt } = require('../temp/test/Progress.js');

test('M4-03 / MAP-01 sixth stage closes the upper cliff and alternates armor and cavalry', () => {
    const b = new Battle(rules, 5);
    assert.equal(rules.campaign[5], 'tong-guan');
    assert.equal(b.level.requires, 'heroes-assembly');
    assert.equal(b.level.mapId, 'juma-pass');
    assert.equal(b.field, 12);
    assert.deepEqual(
        b.fieldMap.slots,
        b.fieldMap.map.slots.filter((p) => p.slotId !== 'upper-cliff'),
    );
    assert.deepEqual(campaignPlan(5).opening, [
        'entry-watch',
        'entry-watch',
        'lower-elbow',
        'high-bank',
        'upper-elbow',
    ]);
    assert.deepEqual(
        b.level.waves.reduce(
            (sum, wave) => sum.map((n, i) => n + (wave[i] ?? 0)),
            rules.enemies.map(() => 0),
        ),
        [77, 106, 107, 26, 1, 6, 7, 6],
    );
    for (const [i, wave] of b.level.waves.entries()) {
        if (i >= 4) assert.ok(i % 2 ? wave[1] > wave[2] : wave[2] > wave[1]);
    }
});

test('M4-03 four clears cannot skip the assembly or settle the sixth stage', () => {
    const old = require('../docs/v13/m4-01/fresh.json').progress;
    const p = read({ getItem: () => JSON.stringify(old) }, rules.campaign, rules, rules.quests);
    const b = new Battle(rules, 5);
    b.mode = 'win';
    settleBattle(p, b);
    assert.equal(victoryReceipt(b), undefined);
    assert.deepEqual(p, { ...old, unlocked: rules.campaign.slice(0, 5) });
});

test('M4-03 actual sixth-stage defeat, retry and exit keep the five-clear save and pay nothing', () => {
    const old = structuredClone(require('../docs/v13/m4-02/fresh.json').progress);
    const { app, tap, drag, data } = scene(old);
    app.stage = 5;
    app.newGame(1);
    app.render();
    const before = structuredClone(app.profile);
    const start = () => {
        tap([196, 1214]);
        drag(app.b.field, 0);
        tap([544, 1214]);
        assert.equal(app.b.mode, 'fight');
    };
    start();
    for (let i = 0; i < 2400 && !app.b.over; i++) {
        if (app.b.mode === 'choice') tap([360, 548]);
        app.update(0.2);
    }
    assert.equal(app.b.mode, 'loss');
    assert.deepEqual(app.profile, before);
    tap([360, 819]);
    const b = app.b;
    assert.equal(b.level.levelId, 'tong-guan');
    assert.equal(b.fieldMap.map.mapId, 'juma-pass');
    assert.deepEqual(
        [b.mode, b.elapsed, b.buffs, b.hasBond('lu-wu'), b.gate, b.coins],
        ['ready', 0, [], false, 1050, 500],
    );
    assert.ok(b.slots.every((u) => !u));
    start();
    app.update(0.2);
    tap([643, 37]);
    tap([360, 865]);
    assert.equal(app.page, 'home');
    assert.deepEqual(app.profile, before);
    const trials = JSON.parse(data.get('ls.trials.1'));
    assert.deepEqual(
        trials.map((t) => [t.levelId, t.result, t.reward]),
        [
            ['tong-guan', 'loss', null],
            ['tong-guan', 'abandon', null],
        ],
    );
    assert.equal(trials[0].retryReason, '寨门耐久耗尽');
});

test('M4-03 changing post order reverses both sixth-stage boss losses on a fixed reinforcement budget', () => {
    const { play } = require('../tools/compare-balance.cjs');
    for (const [seed, failed, recovered] of [
        [1161830768, 'fill-entry', 'fill-spread'],
        [3154718011, 'fill-spread', 'fill-entry'],
    ]) {
        const run = (strategy) => play(fourBuffs, 5, 0, strategy, seed, { afterChoices: [5, 3] });
        const loss = run(failed);
        const win = run(recovered);
        assert.equal(loss.opening, win.opening);
        assert.equal(loss.buffs, win.buffs);
        assert.deepEqual([loss.recruits, win.recruits], [13, 13]);
        assert.deepEqual([loss.result, loss.kills, loss.leaks, loss.bossReached], ['loss', 335, 1, true]);
        assert.deepEqual([win.result, win.kills, win.leaks, win.bossReached], ['win', 336, 0, false]);
    }
});
