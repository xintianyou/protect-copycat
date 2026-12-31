const test = require('node:test');
const assert = require('node:assert/strict');
const { scene } = require('./scene.cjs');

test('PROD-01.4 command edges, move out and back, second finger and cancellation', () => {
    const { app, b, touch, tap } = scene({ guided: true });
    const down = () => app.touch.pressed(196, 1214);
    tap([32, 1214]);
    tap([360, 1214]);
    tap([196, 1165]);
    tap([196, 1263]);
    assert.equal(b.recruits, 0);
    touch('down', [32.5, 1166]);
    assert.ok(down());
    touch('move', [360, 1214]);
    assert.ok(!down());
    touch('move', [359.5, 1262]);
    assert.ok(down());
    touch('up', [196, 1214], 2);
    assert.ok(down());
    touch('cancel', [196, 1214]);
    assert.ok(!down());
    touch('up', [196, 1214]);
    assert.equal(b.recruits, 0);
    tap([359.5, 1262]);
    assert.equal(b.recruits, 1);
    for (const [x, y] of [
        [514, 32],
        [643, 32],
        [544, 1214],
    ]) {
        touch('down', [x, y]);
        touch('move', [380, 860]);
        touch('up', [380, 860]);
        assert.equal(app.flow.speed, 1);
        assert.equal(b.paused, false);
        assert.equal(b.mode, 'ready');
    }
});
test('PROD-01.4 disabled start, missing coins and full reserve retain all units and currency', () => {
    const { app, b, tap, labels } = scene({ guided: true });
    const art = [];
    app.p.art = (...args) => art.push(args);
    app.render();
    assert.ok(art.some(([name, x]) => name === 'hud-off' && x === 544));
    assert.equal(art.filter(([name]) => name === 'hud-slot').length, 5);
    assert.equal(art.filter(([name]) => name === 'hud-coin').length, 1);
    tap([544, 1214]);
    assert.equal(b.mode, 'ready');
    assert.match(labels(), /先将好汉/);
    b.coins = 37;
    app.render();
    tap([196, 1214]);
    assert.match(labels(), /还差 63 铜钱/);
    assert.equal(b.coins, 37);
    assert.equal(b.recruits, 0);
    b.coins = 600;
    app.render();
    for (let i = 0; i < 6; i++) tap([196, 1214]);
    assert.equal(b.coins, 100);
    assert.equal(b.recruits, 5);
    assert.match(labels(), /储备已满/);
});
test('PROD-01.4 cancel drag preserves selected reserve and does not place or dismiss it', () => {
    const { app, b, tap, touch, slot } = scene({ guided: true });
    tap([196, 1214]);
    tap(slot(b.field));
    const original = structuredClone(b.slots);
    touch('down', slot(b.field));
    touch('move', slot(13));
    touch('cancel', slot(13));
    touch('up', slot(13));
    assert.deepEqual(b.slots, original);
    assert.equal(app.selected, -1);
    assert.equal(app.drag, undefined);
    assert.equal(app.confirm, undefined);
});

test('PROD-02.3 all three cards cancel outside their row and select exactly once on release', () => {
    for (const index of [0, 1, 2]) {
        const { app, b, touch, tap } = scene({ guided: true });
        b.wave = 1;
        b.mode = 'choice';
        const options = [0, 6, 4];
        b.options = [...options];
        app.render();
        assert.equal(app.hits.length, 3);
        const y = 548 + 173 * index;
        touch('down', [360, y]);
        assert.ok(app.touch.pressed(360, y));
        touch('move', [360, y + 80]);
        assert.ok(!app.touch.pressed(360, y));
        touch('up', [360, y + 80]);
        tap([196, 1214]);
        assert.deepEqual(b.options, options);
        assert.equal(b.recruits, 0);
        assert.deepEqual(b.buffs, []);
        tap([360, y]);
        touch('up', [360, y]);
        assert.deepEqual(b.buffs, [options[index]]);
        assert.equal(b.mode, 'break');
    }
});

test('PROD-02.3 pause and dismissal intercept taps and cancel without removing a reserve', () => {
    const { app, b, tap, touch, slot, labels } = scene({ guided: true });
    tap([196, 1214]);
    tap(slot(b.field));
    tap([544, 1214]);
    assert.match(labels(), /遣返好汉/);
    const unit = b.slots[b.field];
    tap([196, 1214]);
    touch('down', [485, 715]);
    touch('cancel', [485, 715]);
    touch('up', [485, 715]);
    assert.ok(app.confirm);
    tap([235, 715]);
    assert.equal(app.confirm, undefined);
    tap([643, 32]);
    assert.ok(b.paused);
    tap([196, 1214]);
    touch('down', [360, 865]);
    touch('up', [360, 742]);
    assert.ok(b.paused);
    tap([360, 742]);
    assert.ok(!b.paused);
    assert.equal(b.slots[b.field], unit);
    assert.equal(b.recruits, 1);
});
