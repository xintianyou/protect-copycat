const test = require('node:test');
const assert = require('node:assert/strict');
const { randomStream } = require('../temp/test/Battle.js');
const { read } = require('../temp/test/Progress.js');
const { rules, targets } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const { summarize } = require('../tools/measure-guide.cjs');

const recruit = [196, 1214],
    start = [544, 1214],
    skip = [615, 917];
function reopen({ data }) {
    const profile = read({ getItem: (key) => data.get(key) }, rules.campaign);
    assert.deepEqual(profile, JSON.parse(data.get('ls.progress.5.backup')));
    return scene(profile);
}

test('UX-01 the first visible hint names a live pair and does not count as a merge', () => {
    const game = scene();
    const { app, b, tap, drag, touch, slot, labels } = game;
    b.rng = randomStream(1);
    tap(recruit);
    drag(b.field, 3);
    assert.match(labels(), /试着凑一对/);
    assert.equal(app.trial.summary().mergeHintAt, null);
    app.update(0.75);
    tap(recruit);
    assert.match(labels(), /合成林冲.*拖到一起或依次点选/);
    const first = app.trial.summary();
    assert.equal(first.guideRun, 'first');
    assert.deepEqual(first.mergeHintAt, { action: 3, seconds: 0.75 });
    assert.deepEqual(first.pairAt, first.mergeHintAt);
    assert.equal(first.mergeAt, null);
    touch('down', slot(b.field));
    touch('move', slot(3));
    touch('cancel', slot(3));
    app.update(1);
    app.render();
    assert.equal(app.trial.summary().mergeAt, null);
    assert.equal(app.profile.mergeGuide, 'shown');
    tap(slot(b.field));
    tap(slot(3));
    const end = app.trial.summary();
    assert.equal(b.slots[3].level, 2);
    assert.deepEqual(end.mergeHintAt, first.mergeHintAt);
    assert.deepEqual(end.mergeAt, { action: 4, seconds: 1.75 });
    assert.equal(app.profile.mergeGuide, 'merged');
    const next = reopen(game);
    next.tap(recruit);
    next.tap(recruit);
    assert.equal(next.app.trial.summary().guideRun, null);
    assert.equal(next.app.trial.summary().mergeHintAt, null);
    assert.doesNotMatch(next.labels(), /跳过|拖到一起/);
});

test('UX-01 five distinct heroes may start normally, then earn a sixth recruit in combat', () => {
    const { app, b, tap, drag, labels } = scene();
    b.rng = randomStream(4);
    const order = targets(b.fieldMap);
    for (let i = 0; i < 5; i++) {
        tap(recruit);
        drag(b.field, order[i]);
    }
    assert.deepEqual(
        order.slice(0, 5).map((i) => b.slots[i].kind),
        [1, 3, 2, 4, 0],
    );
    assert.equal(b.coins, 0);
    assert.match(labels(), /杀敌赚铜钱/);
    tap(start);
    assert.equal(app.profile.guided, true);
    assert.equal(app.profile.mergeGuide, 'pending');
    for (let i = 0; i < 150 && b.blocked; i++) app.update(0.2);
    assert.equal(b.wave, 0);
    assert.equal(app.trial.summary().pairAt, null);
    assert.equal(app.trial.summary().mergeHintAt, null);
    assert.match(labels(), /铜钱够了/);
    tap(recruit);
    assert.match(labels(), /合成花荣/);
    assert.equal(app.trial.summary().mergeHintAt.action, 11);
    drag(b.field, order[1]);
    assert.equal(app.trial.summary().mergeAt.action, 12);
    assert.equal(app.profile.mergeGuide, 'merged');
});

test('UX-01 pending and shown saves resume only the merge hint when two heroes match', () => {
    for (const seen of [false, true]) {
        const game = scene();
        game.tap(recruit);
        game.drag(game.b.field, 3);
        if (seen) game.tap(recruit);
        game.tap(start);
        assert.equal(game.app.profile.mergeGuide, seen ? 'shown' : 'pending');
        const next = reopen(game);
        assert.equal(next.app.trial.guideRun, 'retry');
        assert.doesNotMatch(next.labels(), /先召唤|跳过/);
        next.tap(recruit);
        assert.equal(next.app.trial.summary().mergeHintAt, null);
        next.tap(recruit);
        assert.match(next.labels(), /合成鲁智深/);
        assert.equal(next.app.trial.summary().mergeAt, null);
        next.tap(skip);
        assert.equal(next.app.trial.summary().guideSkipAt.action, 2);
        assert.equal(next.app.profile.mergeGuide, 'skipped');
        assert.equal(reopen(next).app.trial.guideRun, null);
    }
});

test('UX-01 skipping before recruitment keeps manual merges and old guided profiles intact', () => {
    const game = scene();
    const { tap, drag, b, app } = game;
    tap(skip);
    tap(recruit);
    tap(recruit);
    drag(b.field, b.field + 1);
    const row = app.trial.summary();
    assert.equal(row.guideSkipAt.action, 0);
    assert.equal(row.mergeHintAt, null);
    assert.equal(row.mergeAt.action, 3);
    assert.equal(reopen(game).app.profile.mergeGuide, 'skipped');
    for (const profile of [{ guided: true }, { cleared: 1, mergeGuide: 'pending' }]) {
        const old = scene(profile);
        old.tap(recruit);
        old.tap(recruit);
        assert.equal(old.app.trial.summary().mergeHintAt, null);
        assert.doesNotMatch(old.labels(), /跳过|拖到一起/);
    }
});

test('UX-01 countdown keeps the forecast and does not log a hint hidden behind it', () => {
    const { b, app, tap, drag, labels } = scene();
    tap(recruit);
    drag(b.field, 0);
    tap(start);
    b.plan = [];
    app.update(0.04);
    tap(recruit);
    const row = app.trial.summary();
    assert.ok(row.pairAt);
    assert.equal(row.mergeHintAt, null);
    assert.match(labels(), /秒后进攻/);
    for (let i = 0; i < 20; i++) app.update(0.2);
    assert.match(labels(), /合成鲁智深/);
    assert.ok(app.trial.summary().mergeHintAt.seconds > row.pairAt.seconds);
    tap([643, 37]);
    assert.doesNotMatch(labels(), /跳过/);
    tap([360, 728]);
    assert.match(labels(), /跳过/);
});

test('UX-01 merge rate counts skipped first runs and excludes retries and unmarked history', () => {
    const first = { guideRun: 'first', stage: 1 };
    const at = { action: 3, seconds: 0 };
    const rows = [
        { ...first, pairAt: at, mergeHintAt: at },
        { ...first, guideSkipAt: at, pairAt: at, mergeAt: at },
        first,
        { ...first, guideRun: 'retry', mergeAt: at },
        { stage: 1, mergeAt: at },
    ];
    assert.deepEqual(summarize(rows), {
        firstRuns: 3,
        paired: 2,
        hinted: 1,
        skipped: 1,
        merged: 1,
        firstMergeRate: 1 / 3,
    });
    assert.equal(summarize([]).firstMergeRate, null);
});

test('PROD-02.4 invalid drops leave both heroes intact and the merge preview follows the destination', () => {
    const { app, b, tap, touch, slot, drag, labels } = scene();
    b.rng = randomStream(1);
    tap(recruit);
    drag(b.field, 3);
    tap(recruit);
    const before = structuredClone(b.slots);
    const painted = [];
    app.p.art = (name, x, y, w, h) => painted.push([name, x, y, w, h]);
    touch('down', slot(3));
    touch('move', slot(b.field));
    assert.match(labels(), /合成后留在储备栏，无法攻击/);
    assert.equal(painted.filter(([name, , , w, h]) => name === 'unit1' && w === 90 && h === 80).length, 0);
    touch('move', [360, 160]);
    assert.match(labels(), /松手取消/);
    touch('up', [360, 160]);
    assert.deepEqual(b.slots, before);
    assert.equal(app.trial.summary().mergeAt, null);
    touch('down', slot(b.field));
    touch('move', slot(3));
    assert.match(labels(), /松手合成.*林冲升至 2 级，留在圆台/);
    touch('up', slot(3));
    assert.equal(b.slots[3].level, 2);
    assert.equal(b.slots[b.field], null);
    assert.equal(app.trial.summary().mergeAt.action, 4);
});

test('PROD-02.4 spotlight advances on real actions, without forcing the suggested post or a matching draw', () => {
    const { app, b, tap, slot, labels } = scene();
    b.rng = randomStream(4);
    assert.match(labels(), /先召唤/);
    app.update(0.2);
    assert.ok(app.flow.guideTime > 0);
    assert.equal(b.elapsed, 0);
    tap(recruit);
    assert.match(labels(), /把林冲拖到圆台.*先点好汉，再点圆台/);
    tap(slot(b.field));
    assert.match(labels(), /点这个圆台，或把好汉拖过来/);
    tap(slot(6));
    assert.equal(b.slots[6].kind, 1);
    assert.match(labels(), /再召唤一次/);
    tap(recruit);
    assert.match(labels(), /把花荣拖到圆台/);
    tap(slot(b.field));
    tap(slot(3));
    assert.match(labels(), /点「迎敌」/);
    assert.doesNotMatch(labels(), /试着凑一对/);
    tap(start);
    assert.equal(b.mode, 'fight');
    assert.doesNotMatch(labels(), /跳过/);
});
test('PROD-02.4 voluntary replay on a cleared profile keeps the save, slots and guide metrics intact', () => {
    const { app, b, tap, drag, labels } = scene({ cleared: 1, guided: true, mergeGuide: 'skipped' });
    const saved = structuredClone(app.profile);
    tap(recruit);
    drag(b.field, 3);
    tap(recruit);
    const roster = structuredClone(b.slots);
    tap([643, 32]);
    assert.match(labels(), /重看引导/);
    tap([360, 947]);
    assert.match(labels(), /合成鲁智深/);
    assert.equal(b.paused, false);
    tap(skip);
    assert.doesNotMatch(labels(), /跳过/);
    assert.deepEqual(b.slots, roster);
    assert.deepEqual(app.profile, saved);
    const summary = app.trial.summary();
    assert.equal(summary.guideRun, null);
    assert.equal(summary.guideSkipAt, null);
    assert.equal(summary.mergeHintAt, null);
    tap([643, 32]);
    tap([360, 947]);
    tap(start);
    assert.equal(app.flow.replayGuide, false);
    tap([643, 32]);
    assert.doesNotMatch(labels(), /重看引导/);
});
