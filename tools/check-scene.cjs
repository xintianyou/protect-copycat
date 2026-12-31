const assert = require('node:assert/strict');
const { scene } = require('../tests/scene.cjs');
const { rules } = require('../tests/fixtures.cjs');
const { read } = require('../temp/test/Progress.js');
const { postOrder } = require('./compare-balance.cjs');

// Keep Trial diagnostics off the JSON stream.
console.info = console.error;

// Replay through Entry, including hit testing, frame updates, choices and settlement.
function replay(stage, seed) {
    const { app, tap, drag, data } = scene({ guided: true, cleared: stage });
    app.saveProgress();
    app.profile = read({ getItem: (k) => data.get(k) }, rules.campaign, rules, rules.quests);
    app.endless = stage === rules.campaign.length;
    app.stage = app.endless ? 0 : stage;
    app.adviser = stage % rules.advisers.length;
    app.newGame(seed);
    app.render();
    const b = app.b;
    const order = postOrder(b.fieldMap, true);
    function reinforce() {
        while (b.active && !b.blocked) {
            const dest =
                order.find((i) => !b.slots[i]) ??
                order.find((i) => order.some((j) => b.result(j, i) === 'merge'));
            if (dest == null) break;
            if (b.slots[dest]) {
                const from = order.find((j) => b.result(j, dest) === 'merge');
                drag(from, dest);
                assert.equal(b.slots[from], null);
                if (!b.active) break;
            }
            tap([196, 1214]);
            assert.ok(b.slots[b.field]);
            drag(
                b.field,
                order.find((i) => !b.slots[i]),
            );
            assert.equal(b.slots[b.field], null);
        }
    }
    reinforce();
    tap([544, 1214]);
    tap([544, 1214]);
    assert.ok(b.paused);
    app.update(1);
    assert.equal(b.elapsed, 0);
    tap([360, 742]);
    assert.ok(!b.paused);
    for (let frame = 0; !b.over; frame++) {
        assert.ok(frame < 72000);
        app.update(0.1);
        if (b.mode === 'choice') tap([360, 548]);
        reinforce();
    }
    const saved = read({ getItem: (k) => data.get(k) }, rules.campaign, rules, rules.quests);
    assert.deepEqual(saved, app.profile);
    const { mode, kills, gate, shield, recruits, highest, earned, coins, buffs, leaks } = b;
    const row = {
        stage: b.level.levelId,
        seed,
        mode,
        seconds: +b.elapsed.toFixed(3),
        kills,
        gate,
        shield,
        recruits,
        highest,
        earned,
        coins,
        buffs,
        leaks,
        cleared: saved.cleared,
        silver: saved.silver,
    };
    if (mode === 'loss') {
        tap([360, 819]);
        assert.notEqual(app.b, b);
        assert.equal(app.b.mode, 'ready');
        assert.ok(app.b.slots.every((u) => !u));
    }
    app.onDestroy();
    return row;
}
const rows = [...rules.campaign, 'endless'].flatMap((_, i) =>
    [17, 2654435778].map((seed) => replay(i, seed)),
);
console.log(JSON.stringify(rows, null, 2));
