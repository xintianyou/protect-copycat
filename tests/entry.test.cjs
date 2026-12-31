const test = require('node:test');
const assert = require('node:assert/strict');
const {
    rules,
    beforeTwin,
    adviserPoint,
    levelPoint,
    targets,
    deploy,
    previewLayout,
    enemy,
} = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');

const recruit = [196, 1214],
    action = [544, 1214],
    yes = [485, 715],
    no = [235, 715];
const snapshot = (b) => structuredClone([b.coins, b.recruits, b.slots]);
test('merge accepts the visible helmet, nameplate corners and reserve edges on the first drag', () => {
    for (const [from, to, dx, dy] of [
        [15, 3, 0, -50],
        [15, 3, 38, 37],
        [3, 15, -63, 0],
        [3, 6, 0, -50],
        [15, 16, 0, 64],
    ]) {
        const { b, app, tap, touch, slot, drag, labels } = scene();
        tap(recruit);
        tap(recruit);
        if (from < b.field) drag(16, from);
        if (to < b.field) drag(from < b.field ? 15 : 16, to);
        const [x, y] = slot(to);
        const edge = [x + dx, y + dy];
        touch('down', slot(from));
        touch('move', edge);
        assert.match(labels(), /松手合成/);
        touch('up', edge);
        assert.equal(b.slots[to].level, 2);
        assert.equal(b.slots.filter(Boolean).length, 1);
        assert.equal(app.fx.filter((f) => f.kind === 'merge').length, 1);
    }
});
test('a fast drag can merge with just a start and end event', () => {
    const { b, tap, touch, slot } = scene();
    tap(recruit);
    tap(recruit);
    touch('down', slot(15));
    touch('up', slot(16));
    assert.equal(b.slots[16].level, 2);
    assert.equal(b.slots[15], null);
});
test('dragging onto a reserve hero highlights only the card for a merge', () => {
    const { app, b, slot, touch } = scene();
    b.recruit();
    b.recruit();
    const [tx, ty] = slot(b.field + 1);
    touch('down', slot(b.field));
    let highlighted = false;
    app.p.box = (x, y, w, h, fill, radius, edge) => {
        assert.ok(!(w === 7 && h === 38));
        if (x === tx && y === ty && edge === '#83ffac' && fill === '#fcda6d88') highlighted = true;
    };
    touch('move', [tx, ty]);
    assert.ok(highlighted);
});
test('aiming with the lifted portrait or fingertip reaches the same hero on every first-map post', () => {
    const { app, b, slot, touch } = scene();
    b.coins = b.field * 2 * rules.price;
    for (let i = 0; i < b.field; i++) {
        b.recruit();
        b.move(b.field, i);
        b.recruit();
        let portrait;
        const brackets = [];
        app.p.box = (x, y, w, h, fill) => {
            if (w === 7 && h === 38) brackets.push([x, y]);
        };
        app.p.art = (sprite, x, y) => {
            if (sprite === rules.heroes[0].sprite) portrait = [x, y];
        };
        touch('down', slot(b.field));
        touch('move', [360, 800]);
        const lift = 800 - portrait[1];
        assert.ok(lift > 0);
        const [x, y] = slot(i);
        touch('move', [x, y + lift]);
        assert.deepEqual(brackets, []);
        assert.notDeepEqual(portrait, [x, y]);
        assert.equal(app.at({ x, y: y + lift }), i);
        touch('up', [x, y + lift]);
        assert.equal(b.slots[i].level, 2);
    }
});
test('hero margins respect adjacent posts, disabled circles, roads and the final release point', () => {
    const cfg = structuredClone(rules);
    cfg.stages[0].slotOverrides = { 'post-3': false };
    const { b, app, tap, touch, slot, drag } = scene({}, cfg);
    for (let i = 0; i < 3; i++) tap(recruit);
    drag(b.field, 1); // post-2
    drag(b.field + 1, 2); // post-4
    const src = b.field + 2;
    const before = snapshot(b);
    for (const p of [
        { x: 620, y: 226 }, // Inside disabled post-3 and the margin of post-2.
        { x: 485, y: 135.5 }, // Road at the top of post-4's helmet.
        { x: 485, y: 260 }, // Empty terrain below post-4.
    ]) {
        const end = app.screen(p);
        assert.equal(app.at(end), -1);
        touch('down', slot(src));
        touch('move', slot(2));
        touch('up', [end.x, end.y]);
        assert.deepEqual(snapshot(b), before);
    }
    // An empty circle takes precedence over the nearby hero's nameplate.
    assert.equal(app.at(app.screen({ x: 435, y: 235 })), 3);
    const [x, y] = slot(2);
    touch('down', [x + 38, y + 37]);
    touch('move', slot(src));
    touch('up', slot(src));
    assert.equal(b.slots[src].level, 2);
});
test('finger jitter on the second tap keeps the original merge source', () => {
    const { b, tap, touch, slot, labels } = scene();
    tap(recruit);
    tap(recruit);
    tap(slot(15));
    const [x, y] = slot(16);
    touch('down', [x, y]);
    touch('move', [x + 14, y]);
    assert.match(labels(), /松手合成/);
    touch('up', [x + 14, y]);
    assert.equal(b.slots[16].level, 2);
    assert.equal(b.slots[15], null);
});
test('one finger owns the drag, release outside and touch cancellation are inert', () => {
    const { b, app, tap, touch, slot } = scene();
    tap(recruit);
    const before = snapshot(b);
    touch('down', slot(15));
    touch('move', slot(6));
    tap(recruit, 2);
    touch('cancel', slot(6), 2);
    assert.ok(app.drag);
    touch('up', [-1, 500]);
    assert.deepEqual(snapshot(b), before);
    touch('down', slot(15));
    touch('move', slot(6));
    touch('cancel', slot(6));
    touch('up', slot(6));
    assert.deepEqual(snapshot(b), before);
    assert.equal(app.selected, -1);
    touch('down', slot(15));
    tap(slot(7), 2);
    touch('move', slot(8));
    touch('up', slot(8));
    assert.deepEqual(b.slots[8], before[2][15]);
    assert.equal(b.slots[15], null);
});
test('M2-06 a deployment can span either side of the wave countdown', () => {
    for (const next of ['break', 'fight']) {
        const { b, app, tap, touch, slot, drag } = scene();
        tap(recruit);
        drag(b.field, 0);
        tap(action);
        b.plan = [];
        if (next === 'fight') {
            app.update(0.04);
            assert.equal(b.mode, 'break');
            b.countdown = 0.01;
        }
        tap(recruit);
        const unit = b.slots[b.field];
        assert.ok(unit);
        touch('down', slot(b.field));
        touch('move', slot(9));
        app.update(0.04);
        assert.equal(b.mode, next);
        touch('up', slot(9));
        assert.equal(b.slots[9], unit);
        assert.equal(b.slots[b.field], null);
    }
});
test('a choice, victory or defeat during a drag discards late releases and settles only once', () => {
    for (const mode of ['choice', 'win', 'loss']) {
        const { b, app, touch, tap, slot, events } = scene();
        tap(recruit);
        tap(recruit);
        b.move(15, 6);
        b.start();
        b.wave = mode === 'choice' ? 1 : 4;
        b.leaks = Array(b.wave + 1).fill(0);
        b.plan = [];
        if (mode === 'win') b.mobs.push(enemy(b.road, 500, 4, 0, 45));
        if (mode === 'loss') b.mobs.push(enemy(b.road, b.road.length - 0.1, 4, 3000, 45));
        let saves = 0;
        app.saveProgress = () => saves++;
        const before = snapshot(b);
        touch('down', slot(16));
        touch('move', slot(6));
        app.update(0.04);
        assert.equal(b.mode, mode);
        assert.equal(app.drag, undefined);
        touch('up', slot(6));
        touch('up', [360, 548]);
        events.hide();
        events.show();
        app.update(30);
        app.update(0.1);
        assert.deepEqual(snapshot(b), before);
        assert.equal(b.mode, mode);
        assert.equal(saves, mode === 'choice' ? 0 : 1);
        assert.equal(app.profile.cleared, Number(mode === 'win'));
        if (mode === 'choice') {
            tap([360, 548]);
            tap([360, 548]);
            assert.deepEqual(b.buffs, [0]);
            assert.equal(b.shield, rules.buffs[0].value);
        }
    }
});
test('M2-06 replaying an earlier stage keeps the highest clear and offers the next stage without a new unlock', () => {
    const { b, app, tap, drag, labels, data } = scene({ cleared: 3, guided: true });
    tap(recruit);
    drag(b.field, 0);
    tap(action);
    b.wave = b.level.waves.length - 1;
    b.leaks = b.level.waves.map(() => 0);
    b.plan = [];
    b.mobs.push(enemy(b.road, 500, 4, 0, 45));
    app.update(0.04);
    assert.equal(b.mode, 'win');
    assert.match(labels(), /再次通关/);
    assert.doesNotMatch(labels(), /解锁/);
    const saved = JSON.parse(data.get('ls.progress.5'));
    assert.equal(saved.cleared, 3);
    assert.deepEqual(saved.unlocked, rules.campaign.slice(0, 4));
    tap([360, 780]);
    assert.equal(app.page, 'levels');
    assert.equal(app.stage, 1);
});
test('dismissal is invalidated on hide, requires resume and cannot target a replacement', () => {
    const { b, app, events, tap, touch, slot, drag, labels } = scene();
    tap(recruit);
    tap(recruit);
    b.slots[16].kind = 1;
    drag(15, 6);
    tap(action);
    const request = () => {
        tap(slot(16));
        tap(action);
        assert.match(labels(), /确认遣返/);
    };
    request();
    const before = snapshot(b);
    touch('down', yes);
    events.hide();
    app.update(30);
    events.show();
    touch('up', yes);
    assert.match(labels(), /暂歇整军/);
    assert.doesNotMatch(labels(), /确认遣返/);
    assert.ok(b.paused);
    assert.deepEqual(snapshot(b), before);
    tap([360, 728]);
    assert.ok(!b.paused);
    request();
    tap(no);
    tap(no);
    assert.deepEqual(snapshot(b), before);
    request();
    const stale = app.hits.find((h) => h.x === 485).run;
    b.move(6, 16);
    stale();
    assert.deepEqual(b.slots[16], before[2][6]);
    app.render();
    request();
    tap(yes);
    tap(yes);
    stale();
    assert.equal(b.coins, before[0] + rules.refund);
    assert.equal(b.slots[16], null);
    assert.equal(b.slots.filter(Boolean).length, 1);
});
test('rapid taps, bidirectional merges, unequal levels and capped units preserve IDs and cooldowns', () => {
    const { b, tap, drag } = scene();
    b.coins = 700;
    for (let n = 0; n < 18; n++) tap(recruit);
    assert.equal(b.coins, 200);
    assert.equal(b.recruits, 5);
    assert.deepEqual(
        b.slots.filter(Boolean).map((u) => u.id),
        [1, 2, 3, 4, 5],
    );
    drag(15, 6);
    b.slots[6].cd = 0.7;
    b.slots[16].cd = 0.9;
    drag(16, 6);
    assert.deepEqual(b.slots[6], { id: 6, level: 2, kind: 0, cd: 0.9 });
    drag(6, 17);
    assert.equal(b.slots[6].id, 3);
    assert.equal(b.slots[17].id, 6);
    drag(6, 18);
    drag(18, 6);
    drag(6, 17);
    assert.deepEqual(b.slots[17], { id: 8, level: 3, kind: 0, cd: 0.9 });
    assert.equal(b.slots.filter(Boolean).length, 2);
    b.slots[17].level = b.slots[19].level = rules.cap;
    const before = snapshot(b);
    drag(17, 19);
    assert.deepEqual(snapshot(b), before);
});
test('first battle is playable without a pair, skip and start persist, cleared profiles bypass the guide', () => {
    const { b, app, tap, drag, labels, data } = scene();
    assert.match(labels(), /先召唤/);
    tap(recruit);
    assert.match(labels(), /把鲁智深拖到圆台.*先点好汉，再点圆台/);
    assert.doesNotMatch(labels(), /合成/);
    drag(15, 6);
    assert.match(labels(), /再召唤一次/);
    tap(action);
    assert.equal(b.mode, 'fight');
    assert.equal(JSON.parse(data.get('ls.progress.5')).guided, true);
    tap(recruit);
    assert.match(labels(), /合成鲁智深.*拖到一起或依次点选/);
    drag(15, 6);
    assert.doesNotMatch(labels(), /合成鲁智深.*拖到一起或依次点选/);
    app.newGame();
    app.render();
    assert.doesNotMatch(labels(), /跳过/);
    const skipped = scene();
    skipped.tap([615, 917]);
    assert.doesNotMatch(skipped.labels(), /跳过/);
    assert.equal(JSON.parse(skipped.data.get('ls.progress.5')).guided, true);
    assert.doesNotMatch(scene({ cleared: 1 }).labels(), /跳过/);
});

test('trial separates preparation, foreground and battle time, records retry once and resets', () => {
    const { app, b, tap, drag, data, events } = scene();
    app.update(0.8);
    tap(recruit);
    tap(recruit);
    drag(15, 16);
    drag(16, 6);
    app.update(0.2);
    tap(action);
    app.update(0.1);
    events.hide();
    app.update(30);
    events.show();
    app.update(30);
    app.update(0.5);
    tap([360, 728]);
    app.update(0.01);
    b.mobs = [enemy(b.road, b.road.length - 0.1, 4, 3000, 42)];
    app.update(0.04);
    const history = () => JSON.parse(data.get('ls.trials.1'));
    const [run] = history();
    assert.equal(run.result, 'loss');
    assert.equal(run.preparation, 1);
    assert.equal(run.total, 1.64);
    assert.equal(run.elapsed, 0.133);
    assert.deepEqual(run.pairAt, { action: 2, seconds: 0.8 });
    assert.deepEqual(run.mergeAt, { action: 3, seconds: 0.8 });
    assert.equal(run.adviser, '吴用');
    assert.equal(run.coins, 300);
    assert.equal(run.retryReason, null);
    tap([360, 819]);
    assert.equal(history().length, 1);
    assert.equal(history()[0].retryReason, '首领到门');
    assert.equal(app.b.mode, 'ready');
    assert.equal(app.b.recruits, 0);
    assert.equal(app.b.coins, rules.initial);
    assert.equal(app.trial.summary().pairAt, null);
    assert.equal(app.profile.cleared, 0);
});
test('full board refund allows exactly one replacement and leaves the other units unchanged', () => {
    const { b, app, tap, slot } = scene();
    b.coins = 2050;
    for (let i = 0; i < 20; i++) {
        b.recruit();
        if (i < 15) b.move(15, i);
        Object.assign(b.slots[i], { kind: i % 5, level: 1 + Math.floor(i / 5), cd: i / 20 });
    }
    app.render();
    const old = structuredClone(b.slots);
    tap(recruit);
    assert.equal(app.confirm.slot, 15);
    tap(no);
    assert.deepEqual(b.slots, old);
    tap(slot(19));
    tap(action);
    tap(yes);
    tap(recruit);
    tap(recruit);
    assert.deepEqual(b.slots.slice(0, 19), old.slice(0, 19));
    assert.deepEqual(b.slots[19], { id: 21, kind: 0, level: 1, cd: 0 });
    assert.equal(b.coins, 0);
    assert.equal(b.recruits, 21);
});

test('trial history is bounded and storage errors do not touch the progress or backup', () => {
    const { app, data, tap, events } = scene();
    tap([615, 917]);
    const original = new Map(data);
    data.set('ls.trials.1', 'broken');
    tap([643, 37]);
    tap([360, 865]);
    assert.equal(JSON.parse(data.get('ls.trials.1'))[0].result, 'abandon');
    const rows = Array.from({ length: 10 }, (_, seed) => ({ seed }));
    data.set('ls.trials.1', JSON.stringify(rows));
    app.newGame();
    app.render();
    events.hide();
    events.show();
    tap([643, 37]);
    tap([360, 865]);
    assert.deepEqual(JSON.parse(data.get('ls.trials.1')).slice(0, 9), rows.slice(1));
    assert.doesNotThrow(() =>
        app.trial.write({
            getItem() {
                throw Error('offline');
            },
        }),
    );
    assert.doesNotThrow(() =>
        app.trial.write({
            getItem: () => null,
            setItem() {
                throw Error('full');
            },
        }),
    );
    for (const [key, value] of original) assert.equal(data.get(key), value);
});

test('M0 home sound toggle persists across launch and scene disposal removes listeners', () => {
    const { app, events, tap, data, labels, b } = scene({ cleared: 1 });
    app.home();
    app.render();
    tap([155, 74]);
    assert.doesNotMatch(labels(), /声音/);
    assert.equal(app.p.soundIcon, false);
    const { read } = require('../temp/test/Progress.js');
    const profile = read({ getItem: (k) => data.get(k) }, rules.campaign);
    assert.equal(profile.sound, false);
    assert.equal(profile.cleared, 1);
    const reopened = scene(profile);
    reopened.app.home();
    reopened.app.render();
    assert.equal(reopened.app.p.soundIcon, false);
    app.onDestroy();
    assert.deepEqual(events, {});
    assert.equal(b.onAttack, undefined);
    assert.equal(b.onLeak, undefined);
});

test('M2-01 drag from five independent reserves on 15 → 13 → 15 posts without changing the template', () => {
    const { validate, randomStream } = require('../temp/test/Battle.js');
    const cfg = structuredClone(rules);
    cfg.stages[2].mapId = cfg.stages[0].mapId;
    cfg.stages[2].slotOverrides = { 'post-1': false, 'post-3': false };
    const templates = structuredClone(cfg.maps);
    const { app, tap, drag, slot, touch } = scene({ cleared: 3 }, validate(cfg));
    for (const [stage, count] of [
        [0, 15],
        [2, 13],
        [0, 15],
    ]) {
        app.stage = stage;
        app.newGame();
        app.render();
        const b = app.b;
        b.rng = randomStream(17);
        const order = targets(b.fieldMap);
        const layout = previewLayout(cfg, b.level.levelId);
        assert.equal(b.field, count);
        assert.equal(b.slots.length, count + 5);
        assert.ok(b.slots.every((u) => !u));
        assert.deepEqual(new Set(order), new Set(b.fieldMap.slots.keys()));
        tap(recruit);
        assert.equal(b.slots.findIndex(Boolean), count);
        if (count === 13) {
            for (const id of ['post-1', 'post-3']) {
                assert.ok(!layout.ids.includes(id));
                assert.throws(() => layout.post(id), /unavailable slotId/);
                const { x, y } = app.screen(layout.map.slots.find((p) => p.slotId === id));
                touch('down', slot(b.field));
                touch('move', [x, y]);
                touch('up', [x, y]);
                assert.equal(b.slots[b.field].id, 1);
                assert.equal(app.at({ x, y }), -1);
            }
        }
        for (let i = 1; i < 5; i++) tap(recruit);
        assert.deepEqual(
            b.slots.slice(b.field).map((u) => u.id),
            [1, 2, 3, 4, 5],
        );
        for (let i = 0; i < 5; i++) {
            assert.ok(deploy(b, order, b.field + i, drag));
            assert.equal(b.slots[order[i]].id, i + 1);
        }
        assert.ok(b.slots.slice(b.field).every((u) => !u));
        assert.equal(b.stand(order[0]).slotId, 'post-4');
        assert.deepEqual(cfg.maps, templates);
    }
});

for (const [stage, disabled] of [
    [2, ['post-4', 'post-13']],
    [3, ['east-ledge']],
    [4, ['post-5', 'post-7', 'post-14']],
    [5, ['upper-cliff']],
])
    test('M2-04 / M4 disabled circles reject taps and drags on ' + rules.campaign[stage], () => {
        const { app, tap, slot, touch, drag } = scene(
            { cleared: stage },
            stage >= 2 && stage <= 4 ? beforeTwin : rules,
        );
        app.stage = stage;
        app.newGame(17);
        app.render();
        const b = app.b;
        tap(recruit);
        tap(recruit);
        drag(b.field, 0);
        b.slots[0].cd = 0.8;
        const before = snapshot(b);
        for (const id of disabled) {
            const p = b.fieldMap.map.slots.find((s) => s.slotId === id);
            const { x, y } = app.screen(p);
            assert.equal(app.at({ x, y }), -1);
            for (const src of [0, b.field + 1]) {
                tap(slot(src));
                tap([x, y]);
                assert.equal(app.selected, -1);
                assert.deepEqual(snapshot(b), before);
                touch('down', slot(src));
                touch('move', [x, y]);
                touch('up', [x, y]);
                assert.deepEqual(snapshot(b), before);
            }
        }
    });

test('M2 menu, three consecutive victories, manor replay and five first-stage restarts', () => {
    const { app, tap, drag, labels, data } = scene({ sound: false });
    const { randomStream } = require('../temp/test/Battle.js');
    const { read } = require('../temp/test/Progress.js');
    const stored = () => read({ getItem: (k) => data.get(k) }, rules.campaign);
    app.home();
    app.render();
    tap([496, 1155]);
    for (const h of rules.heroes) assert.ok(labels().includes(h.description));
    tap([360, 1102]);
    tap([360, 1082]);
    tap(levelPoint(2));
    assert.equal(app.stage, 0);
    tap(adviserPoint(1));
    for (let stage = 0; stage < 3; stage++) {
        assert.equal(app.page, 'levels');
        assert.equal(app.stage, stage);
        if (stage === 1) {
            tap(levelPoint(2));
            assert.equal(app.stage, 1, 'sharing the first map must not unlock the manor');
        }
        tap([360, 970]);
        const run = app.b;
        assert.equal(run.field, [15, 13, 13][stage]);
        assert.equal(run.slots.length, run.field + 5);
        assert.equal(run.adviser, 1);
        run.rng = randomStream(17);
        app.trial.seed = 17;
        const order = targets(run.fieldMap);
        for (let frame = 0; frame < 2000 && !run.over; frame++) {
            if (run.mode === 'choice') tap([360, 548]);
            while (!run.blocked) {
                const count = run.recruits;
                const reserve = run.slots.indexOf(null, run.field);
                tap(recruit);
                assert.equal(run.recruits, count + 1);
                if (!deploy(run, order, reserve, drag)) break;
                assert.equal(run.slots[reserve], null);
            }
            if (run.mode === 'ready') tap(action);
            app.update(0.2);
        }
        console.log('M2 scene', stage + 1, run.mode, run.elapsed.toFixed(2), run.kills, stored().unlocked);
        assert.equal(run.mode, 'win');
        assert.equal(stored().cleared, stage + 1);
        assert.equal(stored().sound, false);
        assert.deepEqual(stored().unlocked, rules.campaign.slice(0, stage + 2));
        const history = JSON.parse(data.get('ls.trials.1'));
        assert.equal(history.length, stage + 1);
        assert.equal(history[stage].levelId, rules.campaign[stage]);
        assert.equal(history[stage].mapId, rules.stages[stage].mapId);
        assert.equal(history[stage].leaks.length, run.level.waves.length);
        if (stage < 2) tap([360, 780]);
        else assert.match(labels(), /解锁「大破连环马」 下一关/);
    }
    const manor = app.b;
    assert.ok(manor.hasBond('lu-wu') && manor.slots.some((u) => u?.cd > 0));
    assert.equal(manor.wave, 9);
    assert.equal(manor.kills, 160);
    tap([360, 887]);
    const replay = app.b;
    assert.notEqual(replay, manor);
    assert.equal(replay.level.levelId, 'zhu-manor');
    assert.deepEqual(replay.fieldMap.slots, manor.fieldMap.slots);
    assert.equal(replay.slots.length, 18);
    assert.ok(replay.slots.every((u) => !u));
    assert.equal(replay.hasBond('lu-wu'), false);
    assert.deepEqual(replay.buffs, []);
    assert.deepEqual(
        [replay.wave, replay.cursor, replay.time, replay.elapsed, replay.mobs.length],
        [0, 0, 0, 0, 0],
    );
    assert.equal(app.selected, -1);
    assert.equal(app.fx.length + app.rewards.length, 0);
    assert.equal(replay.range(0, 1).target, undefined);
    assert.equal(JSON.parse(data.get('ls.trials.1'))[2].retryReason, '通关重玩');
    replay.rng = () => 0.45;
    tap(recruit);
    assert.equal(replay.slots[replay.field].cd, 0);
    drag(replay.field, replay.field - 1);
    tap(action);
    app.update(1 / 30);
    assert.equal(replay.mobs.length, 1);
    assert.equal(replay.mobs[0].s, rules.enemies[0].speed / 30);
    const spawn = replay.road.sample(replay.mobs[0].s);
    assert.deepEqual([replay.mobs[0].x, replay.mobs[0].y], [spawn.x, spawn.y]);
    tap([643, 37]);
    tap([360, 865]);
    tap([360, 1082]);
    tap(levelPoint(0));
    tap([360, 970]);
    assert.equal(app.b.level.levelId, 'liangshan');
    assert.equal(app.b.field, 15);
    for (const i of [3, 12]) assert.equal(app.at(app.screen(app.b.stand(i))), i);
    for (let i = 0; i < 5; i++) {
        const before = app.b;
        before.rng = () => 0.45;
        tap(recruit);
        drag(before.field, 0);
        tap(action);
        for (let frame = 0; frame < 1500 && !before.over; frame++) {
            if (before.mode === 'choice') tap([360, 548]);
            app.update(0.25);
        }
        assert.equal(before.mode, 'loss');
        tap([360, 819]);
        assert.notEqual(before, app.b);
        for (const k of ['onAttack', 'onKill', 'onLeak', 'onBoss']) assert.equal(before[k], undefined);
        assert.equal(app.b.mode, 'ready');
        assert.equal(app.b.coins, 500);
        assert.equal(app.b.elapsed, 0);
        assert.equal(app.b.buffs.length, 0);
        assert.equal(app.fx.length + app.rewards.length, 0);
        assert.equal(stored().cleared, 3);
    }
});

test('M1 taps and drags reject disabled posts, road and empty terrain without moving units or resetting cooldown', () => {
    const cfg = structuredClone(rules);
    cfg.stages[0].slotOverrides = { 'post-1': false };
    const { b, app, tap, touch, slot, drag } = scene({}, cfg);
    tap(recruit);
    tap(recruit);
    assert.equal(b.field, 14);
    b.slots[14].cd = 0.8;
    const original = snapshot(b);
    for (const p of [cfg.maps[0].slots[0], b.road.sample(250), b.road.sample(525), { x: 15, y: 15 }]) {
        const { x, y } = app.screen(p);
        assert.equal(app.at({ x, y }), -1);
        tap(slot(14));
        tap([x, y]);
        assert.deepEqual(snapshot(b), original);
        touch('down', slot(14));
        touch('move', [x, y]);
        touch('up', [x, y]);
        assert.deepEqual(snapshot(b), original);
    }
    tap(slot(14));
    tap(slot(0));
    assert.equal(b.slots[0].cd, 0.8);
    b.slots[15].kind = 1;
    drag(15, 0);
    assert.equal(b.slots[0].kind, 1);
    assert.equal(b.slots[15].cd, 0.8);
    tap(slot(15));
    tap(slot(0));
    assert.equal(b.slots[0].cd, 0.8);
    b.slots[15].kind = 0;
    tap(slot(15));
    tap(slot(0));
    assert.equal(b.slots[0].level, 2);
    assert.equal(b.slots[0].cd, 0.8);
});
for (const stage of rules.stages.keys())
    test('Resize, drag and range checks on five screen layouts: ' + rules.stages[stage].levelId, () => {
        const viewport = { width: 720, height: 1280 },
            insets = { top: 0, bottom: 0 };
        const { app, events } = scene({}, rules, viewport, insets);
        app.stage = stage;
        app.newGame();
        const b = app.b;
        const { size, path } = b.fieldMap.map;
        const radius = path.width / 2;
        const kind = rules.heroes.findIndex((h) => h.heroId === (stage === 0 ? 'lin' : 'hua'));
        b.recruit();
        b.slots[b.field].kind = kind;
        for (const [width, height, top, bottom] of [
            [720, 1280, 0, 0],
            [320, 640, 0, 0],
            [390, 930, 0, 0],
            [375, 667, 0, 0],
            [402, 874, 96, 38],
        ]) {
            Object.assign(viewport, { width, height });
            Object.assign(insets, { top, bottom });
            app.resize();
            const scale = Math.min(width / 720, (height - top - bottom) / 1280);
            const k = scale * Math.min(720 / size.width, 704 / size.height);
            const ux = (x) => width / 2 + (x - 360) * scale;
            const uy = (y) => (height - top + bottom) / 2 + (640 - y) * scale;
            const send = (type, x, y) => events[type]({ getID: () => 1, getUILocation: () => ({ x, y }) });
            for (let i = 0; i < b.field; i++) {
                const p = b.stand(i);
                const x = width / 2 + (p.x - size.width / 2) * k,
                    y = uy(536) - (p.y - size.height / 2) * k;
                const ring = [];
                app.p.ring = (...args) => ring.push(args);
                send('down', ux(92), uy(app.slot(app.b.field).y));
                send('move', x, y);
                const deck = ring.find(
                    ([cx, cy, , , fill]) =>
                        fill === '#fcda6d88' && Math.abs(ux(cx) - x) < 1e-6 && Math.abs(uy(cy) - y) < 1e-6,
                );
                assert.ok(deck);
                assert.equal(
                    deck[5],
                    deck[2] *
                        (['bamboo', 'cliff', 'cable', 'eagle', 'slit', 'red', 'pass'].includes(
                            b.fieldMap.map.backgroundRef,
                        )
                            ? 0.68
                            : 0.82),
                );
                assert.ok(
                    ring.some(
                        ([cx, cy, r, , , ry = r]) =>
                            ry === r &&
                            Math.abs(ux(cx) - x) < 1e-6 &&
                            Math.abs(uy(cy) - y) < 1e-6 &&
                            Math.abs(r * scale - rules.heroes[kind].reach * k) < 1e-6,
                    ),
                );
                send('up', x, y);
                assert.equal(b.slots[i].kind, kind);
                send('down', x, y);
                send('up', x, y);
                assert.equal(app.selected, i);
                send('down', ux(92), uy(app.slot(app.b.field).y));
                send('up', ux(92), uy(app.slot(app.b.field).y));
                assert.equal(b.slots[b.field].kind, kind);
            }
            for (const pt of b.road.points) {
                const screen = app.screen(pt);
                assert.ok(ux(screen.x) >= radius * k && ux(screen.x) <= width - radius * k);
                assert.ok(uy(screen.y) >= bottom + radius * k && uy(screen.y) <= height - top - radius * k);
                assert.equal(app.at(screen), -1);
            }
        }
    });
test('M1 spear preview tracks the threat, vanishes without a target and resets on retry', () => {
    const { app, b, tap, slot } = scene();
    tap(recruit);
    b.slots[15].kind = 1;
    b.move(15, 3);
    tap(slot(3));
    const strips = [];
    app.p.strip = (...args) => strips.push(args);
    app.render();
    assert.equal(strips.length, 0);
    b.mobs = [enemy(b.road, b.road.length - 175), enemy(b.road, b.road.length - 1, 0, 500, 2)];
    app.render();
    assert.ok(strips[0][1].x > 0);
    b.mobs[1].hp = 0;
    app.render();
    assert.ok(strips[1][1].x < 0);
    b.mobs = [];
    app.render();
    assert.equal(strips.length, 2);
    app.newGame();
    assert.ok(app.b.slots.every((u) => !u));
    assert.equal(app.b.mobs.length, 0);
    assert.equal(app.selected, -1);
    assert.equal(app.b.range(3, 1).target, undefined);
});

function fullTrial() {
    const ui = scene({ guided: true, cleared: 6 });
    const { app, tap } = ui;
    app.home();
    app.render();
    tap([609, 913]);
    app.render();
    tap([360, 900]);
    const b = app.b;
    assert.ok(b.endless);
    b.mode = 'fight';
    b.wave = 50;
    b.coins = 28966;
    // Lu, Lin, Wu, Hua, Li. Match the player's field and reserve levels.
    const units = [
        '05',
        '15',
        '25',
        '35',
        '45',
        '24',
        '34',
        '44',
        '04',
        '03',
        '32',
        '13',
        '43',
        '12',
        '02',
        '01',
        '22',
        '11',
        '21',
        '41',
    ];
    assert.equal(units.length, b.slots.length);
    units.forEach(
        ([kind, level], i) => (b.slots[i] = { id: 100 + i, kind: Number(kind), level: Number(level), cd: 0 }),
    );
    app.render();
    return { ...ui, b };
}

test('FIX-01 wave 51 full board offers confirmed dismissal and restores recruitment and merging', () => {
    const { b, tap, labels, drag } = fullTrial();
    const before = snapshot(b);
    assert.match(labels(), /无可合成组合.*储备已满 · 遣返/);
    tap(recruit);
    assert.match(labels(), /确认遣返鲁智深（1级）/);
    tap(no);
    assert.deepEqual(snapshot(b), before);
    tap(recruit);
    tap(yes);
    assert.equal(b.coins, 29016);
    assert.equal(b.slots[b.field], null);
    assert.deepEqual(b.slots.slice(0, b.field), before[2].slice(0, b.field));
    b.rng = () => 0.45;
    tap(recruit);
    assert.equal(b.coins, 28916);
    assert.doesNotMatch(labels(), /储备已满 · 遣返/);
    drag(15, 18);
    drag(18, 16);
    assert.equal(b.slots[16].level, 3);
    assert.equal(b.blocked, '');
});

test('FIX-01 shortcut skips higher levels, keeps free recruit, and yields to explicit selection', () => {
    const { b, app, tap, labels, slot } = fullTrial();
    [b.slots[15], b.slots[16]] = [b.slots[16], b.slots[15]];
    b.buffs.push(b.c.buffPool.indexOf('rally'));
    app.render();
    assert.match(labels(), /免费机会保留/);
    tap(recruit);
    assert.equal(app.confirm.slot, 16);
    tap(no);
    tap(slot(17));
    tap(action);
    assert.equal(app.confirm.slot, 17);
    tap(yes);
    assert.match(labels(), /免费召唤/);
    tap(recruit);
    assert.equal(b.coins, 29016);
    assert.equal(b.freeRecruits, 1);
    b.slots[0] = null;
    app.render();
    assert.doesNotMatch(labels(), /储备已满 · 遣返/);
});

test('FIX-02 speed cycles in battle, survives pause and resets on a new run', () => {
    const { app, b, tap, drag, labels } = scene({ guided: true });
    const speed = [514, 32];
    assert.match(labels(), /1倍速/);
    tap(speed);
    assert.match(labels(), /2倍速/);
    tap(recruit);
    drag(15, 0);
    tap(action);
    const advance = (multiplier) => {
        const before = b.elapsed;
        for (let i = 0; i < 5; i++) app.update(0.2);
        assert.ok(Math.abs(b.elapsed - before - multiplier) < 1e-6);
    };
    advance(2);
    tap(speed);
    assert.match(labels(), /3倍速/);
    tap([643, 32]);
    advance(0);
    tap([360, 742]);
    app.update(1);
    advance(3);
    tap(speed);
    advance(1);
    tap(speed);
    app.newGame();
    assert.equal(app.flow.speed, 1);
});

test('FIX-02 12 seconds at 1x and four seconds at 3x give identical combat states', () => {
    const play = (speed) => {
        const { app, b, tap, drag } = scene({ guided: true });
        tap(recruit);
        drag(15, 0);
        tap(action);
        for (let i = 1; i < speed; i++) tap([514, 32]);
        for (let i = 0; i < 360 / speed; i++) app.update(1 / 30);
        assert.ok(b.cursor >= 3);
        return [b.elapsed, b.cursor, b.kills, b.coins, b.slots, b.mobs];
    };
    assert.deepEqual(play(3), play(1));
});

test('FIX-03 wave 58 matching recruit merges in place and existing pairs pass level five', () => {
    const { app, b, tap, slot, drag, labels } = fullTrial();
    b.wave = 57;
    b.coins = 37810;
    [
        '45',
        '15',
        '25',
        '05',
        '15',
        '35',
        '45',
        '05',
        '03',
        '35',
        '25',
        '14',
        '34',
        '24',
        '13',
        '42',
        null,
        '23',
        '32',
        '12',
    ].forEach((v, i) => {
        b.slots[i] = v && { id: 100 + i, kind: Number(v[0]), level: Number(v[1]), cd: 0.4 };
    });
    app.render();
    tap(slot(19));
    assert.match(labels(), /召唤2级林冲，原地合成至3级.*召唤合成 · 400 铜钱/);
    tap(recruit);
    assert.equal(b.coins, 37410);
    assert.equal(b.slots[16], null);
    assert.equal(b.slots[19].level, 3);
    drag(19, 14);
    drag(14, 11);
    drag(11, 1);
    assert.equal(b.slots[1].level, 6);
    tap(slot(4));
    tap(recruit);
    assert.equal(b.coins, 34210);
    assert.equal(b.slots[4].cd, 0.4);
    drag(4, 1);
    assert.equal(b.highest, 7);
    assert.equal(b.recruits, 2);
});

test('FIX-03 full board checks wave, identity, activity and price, preserving free draws', () => {
    const { app, b, tap, slot, labels } = fullTrial();
    b.buffs.push(b.c.buffPool.indexOf('rally'));
    const id = b.slots[0].id;
    b.wave = 9;
    assert.equal(b.reinforce(0, id), false);
    b.wave = 10;
    b.coins = 3199;
    const before = snapshot(b);
    app.render();
    tap(slot(0));
    assert.match(labels(), /铜钱不足.*召唤合成 · 3200 铜钱/);
    tap(recruit);
    assert.deepEqual(snapshot(b), before);
    b.coins++;
    b.paused = true;
    assert.equal(b.reinforce(0, id), false);
    b.paused = false;
    assert.equal(b.reinforce(0, id + 1), false);
    app.render();
    tap(recruit);
    assert.equal(b.slots[0].level, 6);
    assert.equal(b.coins, 0);
    assert.equal(b.slots.filter(Boolean).length, 20);
    assert.equal(b.recruitPrice, 0);
    assert.equal(b.freeRecruits, 0);
    assert.equal(b.recruits, 1);
    const story = scene({ guided: true }).b;
    story.wave = 57;
    story.coins = 10000;
    story.slots[0] = story.slots[1] = { kind: 0, level: 5, id: 1, cd: 0 };
    assert.equal(story.reinforce(0, 1), false);
    assert.equal(story.result(0, 1), 'cancel');
});

test('FIX-04 full endless board pauses once and teaches both upgrade locations', () => {
    for (const index of [0, 15]) {
        const { app, b, labels, tap, slot } = fullTrial();
        b.wave = 9;
        app.update(0.05);
        assert.equal(b.paused, false);
        b.wave = 10;
        const unit = b.slots[19];
        b.slots[19] = { ...b.slots[0], id: unit.id };
        app.update(0.05);
        assert.equal(b.paused, false);
        b.slots[19] = unit;
        const before = b.elapsed;
        const cash = b.coins;
        app.update(0.05);
        assert.match(labels(), /满员也能升级.*战场或储备栏.*召唤合成.*更费铜钱/);
        tap(recruit);
        app.update(0.2);
        assert.equal(b.elapsed, before);
        assert.equal(b.coins, cash);
        tap([360, 788]);
        app.update(0.05);
        assert.ok(b.elapsed > before);
        const level = b.slots[index].level;
        tap(slot(index));
        tap(recruit);
        assert.equal(b.slots[index].level, level + 1);
        assert.equal(b.coins, cash - 100 * 2 ** level);
    }
});
