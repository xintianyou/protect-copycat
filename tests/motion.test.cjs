const test = require('node:test');
const assert = require('node:assert/strict');
const { scene } = require('./scene.cjs');
const { enemy, beforeAscent, rules } = require('./fixtures.cjs');

function setup(kind = 0, profile = {}, config = beforeAscent) {
    const ctx = scene({ guided: true, ...profile }, config);
    const { b } = ctx;
    b.mode = 'fight';
    b.plan = [];
    b.slots[0] = { kind, id: ++b.serial, cd: 0, level: 1 };
    b.mobs = [0, 5].map((s) => enemy(b.road, s, 0, 1000, ++b.serial));
    return ctx;
}
test('ART-02 primary and secondary hits coincide with damage, then recover without another attack', () => {
    for (const [kind, count, swap] of [
        [0, 2],
        [1, 2],
        [2, 1],
        [3, 1],
        [4, 2],
        [5, 1, true],
    ]) {
        const { app, b } = setup(
            kind,
            swap ? { training: { 'shi-jin': 1 }, swap: { incoming: 'shi-jin', outgoing: 'lin' } } : {},
        );
        if (swap) assert.equal(b.c.heroes[kind].heroId, 'shi-jin');
        const lin = b.c.heroes[kind].heroId === 'lin';
        const poses = [],
            sparks = [];
        app.p.art = (sprite, ...args) => {
            const body = {
                'shi-jin': 'shi-body',
                'wu-song': 'wu-body',
                li: 'li-body',
                hua: 'hua-body',
                lin: 'lin-body',
                lu: 'lu-body',
            }[b.c.heroes[kind].heroId];
            if (sprite === (body ?? b.c.heroes[kind].sprite)) poses.push(args);
        };
        app.p.spark = (...args) => sparks.push(args);
        app.flow.tick(1 / 60);
        assert.ok(b.mobs.every((e) => e.hp === 1000));
        assert.equal(app.fx.length, 0);
        app.flow.tick(1 / 60);
        const hit = b.mobs.filter((e) => e.hp < 1000);
        assert.equal(hit.length, count);
        assert.deepEqual([...app.flow.impacts.keys()].sort(), hit.map((e) => e.id).sort());
        assert.equal(sparks.length, hit.length);
        assert.equal(app.fx[0].kind, 'attack');
        const [rest, contact] = poses;
        assert.ok(lin || b.c.heroes[kind].melee ? contact[0] < rest[0] : contact[0] > rest[0]);
        const hp = b.mobs.map((e) => e.hp);
        if (kind === 0) {
            for (let i = 0; i < 12; i++) app.flow.tick(1 / 30);
            assert.equal(poses.at(-1)[0], app.slot(0).x);
            assert.equal(poses.at(-1)[4], 0);
        } else {
            app.flow.tick(0.18);
            if (lin || swap || [2, 3, 4].includes(kind)) assert.equal(poses.at(-1)[0], app.slot(0).x);
            else assert.deepEqual(poses.at(-1), rest);
        }
        assert.equal(app.flow.impacts.size + app.fx.length, 0);
        assert.deepEqual(
            b.mobs.map((e) => e.hp),
            hp,
        );
    }
});
test('ART-02 burst, exit and merge freeze on hide, resume at the same pose and clear on retry', () => {
    const { app, b, events, tap } = setup();
    b.buffs = [b.c.buffPool.indexOf('burst')];
    b.mobs[0].hp = 1;
    b.slots[1] = { ...b.slots[0], id: ++b.serial };
    app.flow.moveHero(1, 0);
    assert.equal(b.kills, 1);
    assert.equal(app.flow.impacts.size, 1);
    assert.equal(app.flow.exits[0].killed, true);
    assert.equal(app.fx[0].kind, 'merge');
    const snapshot = () =>
        JSON.stringify([app.ttl, b.elapsed, app.fx, app.flow.exits, app.rewards, [...app.flow.impacts]]);
    const before = snapshot();
    events.hide();
    app.update(2);
    events.show();
    app.update(0.1);
    app.update(2);
    assert.equal(snapshot(), before);
    tap([360, 742]);
    app.update(0.5);
    assert.equal(snapshot(), before);
    app.update(0.07);
    assert.ok(app.flow.exits[0].t < 0.24);
    app.newGame();
    assert.equal(b.onHit, undefined);
    assert.equal(app.flow.impacts.size + app.fx.length + app.flow.exits.length + app.rewards.length, 0);
});
test('ART-02 leaks have a separate exit, without kill rewards or references to recycled mobs', () => {
    const { app, b } = setup();
    b.slots[0] = null;
    b.mobs = [enemy(b.road, b.road.length - 0.1)];
    app.flow.tick(1 / 30);
    assert.equal(app.flow.exits[0].killed, false);
    assert.equal(app.rewards.length, 0);
    const saved = { ...app.flow.exits[0] };
    b.spawn({ kind: 2 });
    assert.deepEqual(app.flow.exits[0], saved);
    app.flow.tick(0.25);
    assert.equal(app.flow.exits.length, 0);
});

function swingSetup(speed = 1) {
    const ctx = setup(),
        { app, b } = ctx;
    b.slots[3] = b.slots[0];
    b.slots[0] = null;
    b.slots[3].cd = 0.6;
    app.flow.speed = speed;
    const parts = {},
        sounds = [];
    app.p.art = (name, ...args) => {
        if (name.startsWith('lu-')) parts[name] = args;
    };
    app.sound = (name) => {
        if (name === 'strike') sounds.push(Math.round(b.elapsed * 30));
    };
    return { ...ctx, parts, sounds, tick: () => app.flow.tick(1 / 30) };
}
test('PROD-01.2 Lu braces, lifts, strikes twice at 1–3x, freezes on pause and resets on retry', () => {
    for (const speed of [1, 2, 3]) {
        const { app, b, parts, sounds, tick } = swingSetup(speed);
        const feet = () => parts['lu-legs'].slice(0, 2);
        let origin;
        for (let frame = speed; frame <= 66; frame += speed) {
            tick();
            origin ??= feet();
            assert.deepEqual(feet(), origin);
            const count = Number(frame >= 18) + Number(frame >= 54);
            assert.deepEqual(sounds, [18, 54].slice(0, count));
            assert.deepEqual(
                b.mobs.map((e) => e.hp),
                [1000 - 48 * count, 1000 - 48 * count],
            );
            if (frame === 12 || frame === 18) {
                assert.ok(frame === 12 ? parts['lu-staff'][4] > 30 : parts['lu-staff'][4] === -94);
                assert.ok(frame === 12 ? parts['lu-body'][4] > 0 : parts['lu-body'][4] < 0);
                const frozen = JSON.stringify([parts, app.fx, b.elapsed, sounds]);
                b.paused = true;
                app.flow.tick(0.25);
                app.render();
                assert.equal(JSON.stringify([parts, app.fx, b.elapsed, sounds]), frozen);
                b.paused = false;
            }
            if (frame === 30) assert.equal(parts['lu-staff'][4], 0);
        }
        app.newGame();
        assert.equal(app.fx.length, 0);
    }
});
test('PROD-01.2 removing the target or swapping to reserve cancels preparation without damage', () => {
    for (const remove of [true, false]) {
        const { app, b, parts, sounds, tick } = swingSetup();
        for (let i = 0; i < 14; i++) tick();
        assert.ok(parts['lu-staff'][4] > 30);
        const enemies = b.mobs.slice();
        if (remove) {
            b.mobs = [];
            b.plan = [{ at: 10, kind: 0 }];
        } else {
            b.slots[b.field] = { kind: 1, level: 1, id: ++b.serial, cd: 2 };
            app.flow.moveHero(3, b.field);
            assert.equal(b.slots[b.field].kind, 0);
        }
        for (let i = 0; i < 8; i++) tick();
        if (remove) assert.equal(parts['lu-staff'][4], 0);
        assert.deepEqual(sounds, []);
        assert.ok(enemies.every((e) => e.hp === 1000));
        assert.equal(app.fx.length, 0);
    }
});

test('PROD-01.2 changing posts during lift rechecks reach, moving after impact leaves the wave in place', () => {
    const { app, b, sounds, tick, parts } = swingSetup();
    for (let i = 0; i < 14; i++) tick();
    app.flow.moveHero(3, 13);
    for (let i = 0; i < 6; i++) tick();
    assert.deepEqual(sounds, []);
    assert.equal(parts['lu-staff'][4], 0);
    app.flow.moveHero(13, 3);
    tick();
    const { x, y } = app.fx[0];
    app.flow.moveHero(3, 13);
    tick();
    assert.deepEqual([app.fx[0].x, app.fx[0].y], [x, y]);
    assert.equal(parts['lu-staff'][4], 0);
    assert.deepEqual(sounds, [21]);
    assert.deepEqual(
        b.mobs.map((e) => e.hp),
        [952, 952],
    );
});

test('PROD-02.2 weapon trails follow the attacking hero and expire on recovery', () => {
    for (const kind of [1, 2, 3, 4]) {
        const { app, b } = setup(kind);
        const trails = [];
        app.p.weaponTrail = (from, to, id, t) => trails.push([id, t]);
        app.flow.tick(1 / 30);
        assert.deepEqual(trails, [[b.c.heroes[kind].heroId, 0]]);
        app.flow.tick(0.08);
        assert.ok(trails[1][1] > 0 && trails[1][1] < 1);
        app.flow.tick(0.1);
        assert.equal(trails.length, 2);
    }
});

test('PROD-02.2 boss warns on final approach, gate marker freezes and resets independently of arrows', () => {
    const { app, b, labels } = setup();
    b.mobs = [enemy(b.road, b.road.length - 205, 4, 10000, ++b.serial)];
    app.render();
    assert.doesNotMatch(labels(), /首领逼近/);
    b.mobs[0].s = b.road.length - 180;
    b.mobs.push(enemy(b.road, b.road.length - 0.1, 0, 10000, ++b.serial));
    app.flow.tick(1 / 30);
    assert.match(labels(), /首领逼近.*漏怪！/);
    b.paused = true;
    app.flow.tick(1);
    assert.equal(app.flow.leakTime, 0.72);
    b.paused = false;
    for (let i = 0; i < 23; i++) app.flow.tick(1 / 30);
    assert.doesNotMatch(labels(), /漏怪！/);
    b.onArrow(b.mobs[0], 5);
    assert.equal(app.flow.leakTime, 0);
    b.onLeak(b.mobs[0]);
    app.flow.clearBattleEffects();
    assert.equal(app.flow.leakTime, 0);
});

test('PROD-03.1 Lin spear points along the full piercing strip at contact at 1–3x', () => {
    for (const speed of [1, 2, 3]) {
        const { app, b } = setup(1);
        app.flow.speed = speed;
        b.slots[0].cd = 0.6;
        let spear, trail, restingWidth;
        app.p.art = (name, ...args) => {
            if (name === 'lin-pike') {
                restingWidth ??= args[2];
                spear = args;
            }
        };
        app.p.weaponTrail = (from, to, id) => {
            if (id === 'lin') trail = [to.x - from.x, to.y - from.y];
        };
        for (let frame = 0; frame < 18 / speed; frame++) {
            assert.equal(trail, undefined);
            app.flow.tick(1 / 30);
        }
        assert.ok(b.mobs.every((e) => e.hp === 934));
        assert.ok(Math.abs(spear[2] / restingWidth - 1.42) < 1e-5);
        const length = Math.hypot(...trail);
        assert.ok(Math.abs(length - 360 * app.mapScale) < 1e-5);
        const angle = (spear[4] * Math.PI) / 180,
            side = spear[5] ? -1 : 1;
        assert.ok(Math.abs(side * Math.cos(angle) - trail[0] / length) < 1e-5);
        assert.ok(Math.abs(-side * Math.sin(angle) - trail[1] / length) < 1e-5);
    }
});

test('PROD-03.1 Wu crosses two blades but deals one hit at 1–3x', () => {
    for (const speed of [1, 2, 3]) {
        const { app, b } = setup(2);
        app.flow.speed = speed;
        b.slots[3] = b.slots[0];
        b.slots[0] = null;
        b.slots[3].cd = 0.6;
        const blades = [];
        app.p.art = (name, ...v) => {
            if (name === 'wu-blade') blades.push(v);
        };
        const tick = () => {
            blades.length = 0;
            app.flow.tick(1 / 30);
            assert.equal(blades.length, 2);
            return blades.map((v) => v.slice());
        };
        assert.equal(b.range(3, 2).reach, 157);
        for (let frame = 1; frame < 18 / speed; frame++) {
            tick();
            assert.ok(b.mobs.every((e) => e.hp === 1000));
        }
        const first = tick(),
            hit = app.fx.find((f) => f.kind === 'attack');
        assert.deepEqual(
            b.mobs.map((e) => e.hp).sort((a, b) => a - b),
            [902, 1000],
        );
        const targetLeft = hit.x < b.stand(3).x;
        assert.ok(first.every((v) => v[5] === targetLeft));
        const hp = b.mobs.map((e) => e.hp);
        b.paused = true;
        const left = hit.t;
        app.flow.tick(0.5);
        assert.equal(hit.t, left);
        b.paused = false;
        tick();
        const second = tick();
        assert.notEqual(first[1][4], second[1][4]);
        for (let i = 0; i < 4; i++) tick();
        assert.deepEqual(
            b.mobs.map((e) => e.hp),
            hp,
        );
        assert.equal(app.fx.length, 0);
    }
});

test('PROD-03.1 Wu includes 157 and excludes 158 on either side', () => {
    const { b } = setup(2);
    const origin = b.stand(0);
    b.mobs.length = 1;
    const target = b.mobs[0];
    target.y = origin.y;
    for (const side of [-1, 1]) {
        target.x = origin.x + side * 157;
        assert.equal(b.range(0, 2).target, target);
        target.x += side;
        assert.ok(!b.range(0, 2).target);
    }
});

test('PROD-03.1 Li hits both sides through 183, excludes 184 and caps the sweep at eight', () => {
    const { b } = setup(4);
    const origin = b.stand(0);
    const strike = (offsets) => {
        b.mobs = offsets.map((dx) => ({
            ...enemy(b.road, 0, 0, 1000, ++b.serial),
            x: origin.x + dx,
            y: origin.y,
        }));
        b.attack(0, b.slots[0], 0);
        return b.mobs.map((e) => e.hp);
    };
    assert.deepEqual(strike([-184, -183, -30, 30, 183, 184]), [1000, 975, 975, 975, 975, 1000]);
    assert.deepEqual(strike([-50, -40, -30, -20, -10, 10, 20, 30, 40, 50]), [
        1000,
        ...Array(8).fill(975),
        1000,
    ]);
});
test('PROD-03.1 Li turns between two axes around a fixed post and only damages once at 1–3x', () => {
    for (const speed of [1, 2, 3]) {
        const { app, b } = setup(4);
        app.flow.speed = speed;
        b.slots[3] = b.slots[0];
        b.slots[0] = null;
        b.slots[3].cd = 0.6;
        let poses = [],
            trail;
        app.p.art = (name, ...v) => {
            if (name.startsWith('li-')) poses.push([name, ...v]);
        };
        app.p.weaponTrail = (from, to, id, t) => {
            trail = { from, to, id, t };
        };
        function tick() {
            poses = [];
            trail = undefined;
            app.flow.tick(1 / 30);
            assert.equal(poses.filter(([n]) => n === 'li-axe').length, 2);
            return poses;
        }
        for (let i = 1; i < 18 / speed; i++) {
            tick();
            assert.ok(!trail);
            assert.ok(b.mobs.every((e) => e.hp === 1000));
        }
        const contact = tick();
        assert.equal(trail.id, 'li');
        assert.equal(trail.t, 0);
        assert.deepEqual(trail.from, app.slot(3));
        assert.ok(
            Math.abs(Math.hypot(trail.to.x - trail.from.x, trail.to.y - trail.from.y) - 183 * app.mapScale) <
                1e-5,
        );
        assert.deepEqual(
            b.mobs.map((e) => e.hp),
            [975, 975],
        );
        b.paused = true;
        const left = app.fx[0].t;
        app.flow.tick(0.3);
        assert.equal(app.fx[0].t, left);
        b.paused = false;
        // At 3× the sixth display frame already includes the next 0.55 s attack.
        const turn = Array.from({ length: speed === 3 ? 5 : 6 }, tick);
        assert.ok(turn.some((parts) => parts.some(([n]) => n === 'li-back')));
        assert.ok(!trail);
        for (const parts of turn) assert.deepEqual(parts[0], contact[0]);
        assert.deepEqual(
            b.mobs.map((e) => e.hp),
            [975, 975],
        );
        if (speed === 3) {
            tick();
            assert.equal(trail.t, 0);
            assert.deepEqual(
                b.mobs.map((e) => e.hp),
                [950, 950],
            );
        }
    }
});

function makePaint() {
    const ts = require('typescript');
    const source = require('node:fs').readFileSync('assets/scripts/Paint.ts', 'utf8');
    const compiled = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const renderer = {};
    class Color {
        static fromHEX(_, hex) {
            return hex;
        }
    }
    new Function('exports', 'require', compiled)(renderer, () => ({
        Color,
        Graphics: { LineCap: {}, LineJoin: {} },
    }));
    return Object.create(renderer.Paint.prototype);
}

test('PROD-04.4 双入口箭头相向进场，汇合后沿共用路段只画一排', () => {
    const { app } = scene({ guided: true, cleared: 12 });
    app.stage = 11;
    app.newGame(1);
    const { roads, map } = app.b.fieldMap;
    const paint = makePaint();
    const arrows = [];
    paint.shape = (x, y, key, draw) =>
        draw({
            moveTo(x, y) {
                arrows.push([[x, y]]);
            },
            lineTo(x, y) {
                arrows.at(-1).push([x, y]);
            },
            stroke() {},
        });
    paint.road(map.mapId, roads, 0, 0, 1);
    const centers = [];
    for (const [[ax, ay], [tx, ty], [bx, by]] of arrows) {
        const x = (ax + bx + 2 * tx) / 4;
        const y = -(ay + by + 2 * ty) / 4;
        assert.ok(roads.some((road) => road.clearance({ x, y }) < 0.01));
        assert.ok(centers.every((p) => Math.hypot(x - p.x, y - p.y) > 60));
        centers.push({ x, y, dx: tx - x, dy: -ty - y });
    }
    assert.ok(centers.some((p) => p.y < 110 && p.x < 300 && p.dx > 0));
    assert.ok(centers.some((p) => p.y < 110 && p.x > 460 && p.dx < 0));
    assert.ok(centers.some((p) => p.y > 400 && p.y < 550 && p.x < 400 && p.dy > 0));
    assert.ok(centers.some((p) => p.x > 600 && p.dy < 0));
});

test('PROD-03.1 Li draws only one short axe trail per frame, including the handoff', () => {
    const paint = makePaint();
    const colors = new Set();
    for (let i = 0; i < 30; i++) {
        const angles = [];
        paint.shape = (x, y, key, draw) => {
            const point = (a, b) => angles.push(Math.atan2(b + y, a + x));
            draw({
                moveTo: point,
                lineTo: point,
                close() {},
                fill() {
                    colors.add(this.fillColor);
                },
            });
        };
        paint.weaponTrail({ x: 0, y: 0 }, { x: 183, y: 0 }, 'li', i / 30);
        assert.ok(angles.length > 0);
        assert.ok(Math.max(...angles) - Math.min(...angles) < Math.PI / 2);
    }
    assert.equal(colors.size, 3);
});

test('PROD-03.1 Hua nocks, releases and lands on the gate-priority enemy once at 1–3x', () => {
    for (const speed of [1, 2, 3]) {
        const { app, b } = setup(3);
        app.flow.speed = speed;
        b.slots[5] = b.slots[0];
        b.slots[0] = null;
        b.slots[5].cd = 0.6;
        let arrow, hand;
        app.p.art = (name, ...args) => {
            if (name === 'hua-arrow') arrow = args;
            if (name === 'hua-hand') hand = args;
        };
        const poses = [];
        for (let frame = 1; frame <= 18 / speed; frame++) {
            arrow = undefined;
            app.flow.tick(1 / 30);
            if (arrow) poses.push({ arrow, hand });
            if (frame < 18 / speed) assert.ok(b.mobs.every((e) => e.hp === 1000));
            if (frame === 15 / speed) {
                b.paused = true;
                const cd = b.slots[5].cd;
                app.flow.tick(0.5);
                assert.equal(b.slots[5].cd, cd);
                b.paused = false;
            }
        }
        assert.ok(poses.length >= 3);
        assert.ok(poses[0].hand[0] > poses.at(-2).hand[0]);
        assert.ok(poses.at(-2).arrow[0] > poses[0].arrow[0]);
        assert.deepEqual(
            b.mobs.map((e) => e.hp),
            [1000, 963],
        );
        const hit = app.screen(app.fx.find((f) => f.kind === 'attack'));
        const [x, y, w, , degrees, flip] = arrow;
        const angle = (-degrees * Math.PI) / 180,
            tip = ((w * 62) / 216) * (flip ? -1 : 1);
        assert.ok(Math.hypot(x + tip * Math.cos(angle) - hit.x, y + tip * Math.sin(angle) - hit.y) < 1e-5);
        for (let i = 0; i < 6; i++) app.flow.tick(1 / 30);
        assert.deepEqual(
            b.mobs.map((e) => e.hp),
            [1000, 963],
        );
    }
});
test('PROD-03.1 Hua range boundary and cancellation before impact', () => {
    const { app, b } = setup(3),
        o = b.stand(0);
    const e = b.mobs[0];
    b.mobs = [e];
    e.y = o.y;
    for (const side of [-1, 1]) {
        e.x = o.x + 380 * side;
        assert.equal(b.range(0, 3).target, e);
        e.x += side;
        assert.ok(!b.range(0, 3).target);
    }
    b.road.sample(0, e);
    b.slots[0].cd = 0.1;
    let arrows = 0;
    app.p.art = (name) => {
        if (name === 'hua-arrow') arrows++;
    };
    app.flow.tick(1 / 30);
    assert.equal(arrows, 1);
    e.hp = 0;
    app.flow.tick(1 / 30);
    app.flow.tick(1 / 30);
    assert.equal(arrows, 1);
    assert.equal(app.fx.length, 0);
});

test('PROD-03.1 Hua keeps a nocked arrow short of a close target on either side', () => {
    const { app, b } = setup(3);
    const origin = b.stand(0),
        e = b.mobs[0];
    b.mobs = [e];
    b.slots[0].cd = 0.18;
    let arrow;
    app.p.art = (name, ...args) => {
        if (name === 'hua-arrow') arrow = args;
    };
    for (const side of [-1, 1]) {
        e.x = origin.x + 35 * side;
        e.y = origin.y;
        app.render();
        const [x, y, w, , degrees, flip] = arrow;
        const radians = (-degrees * Math.PI) / 180,
            tip = ((w * 62) / 216) * (flip ? -1 : 1);
        assert.equal(flip, side < 0);
        assert.ok(side * (app.screen(e).x - x - tip * Math.cos(radians)) > 0);
    }
});

function shiSetup() {
    return setup(5, { training: { 'shi-jin': 3 }, swap: { incoming: 'shi-jin', outgoing: 'lin' } });
}
test('PROD-03.1 Shi staff cap follows each single hit every 0.4 s and returns between hits at 1–3x', () => {
    for (const speed of [1, 2, 3]) {
        const { app, b } = shiSetup();
        b.slots[3] = b.slots[0];
        b.slots[0] = null;
        b.slots[3].cd = 0.6;
        app.flow.speed = speed;
        let staff,
            grips = 0;
        app.p.art = (name, ...args) => {
            if (name === 'shi-staff') staff = args;
            if (name === 'shi-fist') grips++;
        };
        let total = 2000;
        const frames = [];
        for (let i = speed; i <= 54; i += speed) {
            grips = 0;
            staff = undefined;
            app.flow.tick(1 / 30);
            assert.ok(staff);
            assert.equal(grips, 2);
            const hp = b.mobs.reduce((sum, e) => sum + e.hp, 0);
            if (hp !== total) {
                frames.push(i);
                assert.equal(total - hp, 38);
                total = hp;
                const hits = app.fx.filter((f) => f.kind === 'attack');
                assert.equal(hits.length, 1);
                const point = app.screen(hits[0]);
                const [x, y, w, , degrees, flip] = staff,
                    angle = (-degrees * Math.PI) / 180,
                    length = (w / 2.16) * (flip ? -1 : 1);
                assert.ok(
                    Math.hypot(
                        x + length * Math.cos(angle) - point.x,
                        y + length * Math.sin(angle) - point.y,
                    ) < 1e-5,
                );
                if (i === 18) {
                    b.paused = true;
                    const left = hits[0].t;
                    app.flow.tick(0.5);
                    assert.equal(hits[0].t, left);
                    b.paused = false;
                }
            }
            if (i > 18 && (i - 18) % 12 === 12 - speed) assert.equal(app.fx.length, 0);
        }
        assert.deepEqual(frames, [18, 30, 42, 54]);
    }
});
test('PROD-03.1 Shi selects only the nearest enemy through 180 on either side', () => {
    const { b } = shiSetup(),
        origin = b.stand(0);
    for (const side of [-1, 1]) {
        const [a, z] = b.mobs;
        a.y = z.y = origin.y;
        a.x = origin.x + 180 * side;
        z.x = origin.x - 181 * side;
        assert.equal(b.range(0, b.slots[0].kind).target, a);
        a.x += side;
        assert.ok(!b.range(0, b.slots[0].kind).target);
        a.x = origin.x + 100 * side;
        z.x = origin.x - side * 120;
        a.hp = z.hp = 1000;
        b.attack(0, b.slots[0], 0);
        assert.deepEqual([a.hp, z.hp], [962, 1000]);
    }
});

function qinSetup() {
    return setup(5, { training: { 'qin-ming': 3 }, swap: { incoming: 'qin-ming', outgoing: 'lin' } });
}
test('PROD-03.1 Qin hits the nearest enemy through 175 on both sides and excludes 176', () => {
    const { b } = qinSetup(),
        origin = b.stand(0);
    for (const side of [-1, 1]) {
        const [a, z] = b.mobs;
        a.y = z.y = origin.y;
        a.x = origin.x + 175 * side;
        z.x = origin.x - 176 * side;
        assert.equal(b.range(0, b.slots[0].kind).target, a);
        a.x += side;
        assert.ok(!b.range(0, b.slots[0].kind).target);
        a.x = origin.x + 100 * side;
        z.x = origin.x - side * 120;
        a.hp = z.hp = 1000;
        b.attack(0, b.slots[0], 0);
        assert.deepEqual([a.hp, z.hp], [832, 1000]);
    }
});
test('PROD-03.1 Qin lifts, lands, throws debris and recovers without extra hits at 1–3x', () => {
    for (const speed of [1, 2, 3]) {
        const { app, b } = qinSetup();
        app.flow.speed = speed;
        b.slots[3] = b.slots[0];
        b.slots[0] = null;
        b.slots[3].cd = 0.6;
        let head,
            rocks = [],
            raised = false;
        app.p.art = (name, ...v) => {
            if (name === 'qin-mace') head = v;
            if (name === 'qin-rock') rocks.push(v);
        };
        const tick = () => {
            head = undefined;
            rocks = [];
            app.flow.tick(1 / 30);
            assert.ok(head);
        };
        for (let i = speed; i < 18; i += speed) {
            tick();
            if (head[1] < app.slot(3).y - 45) raised = true;
            assert.equal(rocks.length, 0);
            assert.ok(b.mobs.every((e) => e.hp === 1000));
        }
        assert.ok(raised);
        tick();
        const hit = app.fx.find((f) => f.kind === 'attack'),
            point = app.screen(hit);
        assert.ok(Math.hypot(head[0] - point.x, head[1] - point.y) < 1e-5);
        assert.equal(rocks.length, 6);
        const hp = b.mobs.map((e) => e.hp);
        assert.deepEqual(
            [...hp].sort((a, b) => a - b),
            [832, 1000],
        );
        const left = hit.t;
        b.paused = true;
        app.flow.tick(0.5);
        assert.equal(hit.t, left);
        b.paused = false;
        tick();
        assert.ok(rocks.some(([x, y]) => x < point.x - 12 && y < point.y));
        assert.ok(rocks.some(([x]) => x > point.x + 12));
        for (let i = 0; i < 11; i++) tick();
        assert.equal(rocks.length, 0);
        assert.equal(app.fx.length, 0);
        assert.deepEqual(
            b.mobs.map((e) => e.hp),
            hp,
        );
    }
});

test('PROD-03.2 infantry depth sorting preserves targeting order and hits interrupt gate thrust', () => {
    const { app, b } = setup(0, {}, rules);
    const near = enemy(b.road, b.road.length - 1, 0, 100, 101);
    const far = enemy(b.road, 0, 0, 100, 102);
    b.mobs = [near, far];
    const spears = [];
    app.p.art = (name, x, y, w, h, angle) => {
        if (name === 'foot-spear') spears.push({ y, angle });
    };
    app.render();
    assert.equal(spears.length, 2);
    assert.ok(spears[0].y < spears[1].y);
    assert.ok(spears[0].angle > 60);
    assert.deepEqual(
        b.mobs.map((e) => e.id),
        [101, 102],
    );
    b.onHit(near);
    app.render();
    assert.ok(spears.at(-2).angle < 0);
    assert.equal(near.hp, 100);
});

test('PROD-03.2 armored shield interrupts the hammer swing without extra gate damage', () => {
    const { app, b } = setup(0, {}, rules);
    const guard = enemy(b.road, b.road.length - 0.5, 1, 300, 101);
    b.mobs = [guard, b.mobs[0]];
    const gate = b.gate;
    const hammer = [],
        shield = [];
    app.p.art = (name, x, y, w, h, angle) => {
        if (name === 'armor-hammer') hammer.push(angle);
        if (name === 'armor-shield') shield.push(y);
    };
    app.render();
    assert.ok(hammer[0] > 50);
    b.onHit(guard);
    app.render();
    assert.ok(hammer[1] < 0 && shield[1] < shield[0]);
    assert.equal(b.gate, gate);
    app.flow.tick(1 / 30);
    assert.equal(b.gate, gate - 150);
    assert.equal(app.flow.impacts.has(101), false);
    assert.ok(hammer.at(-1) > 50);
    for (let i = 0; i < 9; i++) app.flow.tick(1 / 30);
    assert.equal(b.gate, gate - 150);
    assert.equal(app.flow.exits.length, 0);
});

test('PROD-03.2 cavalry turns once on the east bend and preserves facing through a pooled exit', () => {
    const { app, b } = setup(0, {}, rules);
    const rider = enemy(b.road, 480, 2, 120, 101);
    b.mobs = [rider, b.mobs[0]];
    const facing = [];
    app.p.art = (name, x, y, w, h, angle, mirror) => {
        if (name === 'horse-mount') facing.push(mirror);
    };
    for (let s = 480; s <= 680; s += 4) {
        rider.s = s;
        b.road.sample(s, rider);
        app.render();
    }
    assert.equal(facing.length, 51);
    assert.equal(facing[0], true);
    assert.equal(facing.at(-1), false);
    assert.equal(facing.slice(1).filter((v, i) => v !== facing[i]).length, 1);
    b.onKill(rider, 25);
    b.mobs.shift();
    rider.s = 0;
    app.render();
    assert.equal(facing.at(-1), false);
});

test('PROD-03.2 elite crosses blades on hit, yields to boss warnings and keeps target order', () => {
    const { app, b } = setup(0, {}, rules);
    const guard = enemy(b.road, 560, 3, 650, 101);
    const foot = enemy(b.road, 560, 0, 100, 102);
    const twin = enemy(b.road, 561, 3, 650, 103);
    foot.y = guard.y + 32;
    b.mobs = [guard, foot, twin];
    const bars = [];
    app.p.box = (x, y, w, h) => {
        if (h === 11) bars.push(w);
    };
    const art = [],
        labels = [];
    app.p.art = (name, x, y, w, h, angle) => art.push({ name, angle });
    app.p.text = (name) => labels.push(name);
    app.render();
    assert.equal(labels.filter((n) => n === '精英').length, 1);
    assert.ok(!bars.includes(b.c.enemies[0].size * app.mapScale * 0.85));
    assert.ok(art.findIndex((a) => a.name === 'foot-body') < art.findIndex((a) => a.name === 'elite-body'));
    const firstBlade = () => art.find((a) => a.name === 'elite-blade').angle;
    assert.ok(firstBlade() > 0);
    art.length = 0;
    b.onHit(guard);
    app.render();
    assert.ok(firstBlade() < 0);
    assert.deepEqual(
        b.mobs.map((e) => e.id),
        [101, 102, 103],
    );
    const boss = enemy(b.road, 560, 4, 3000, 104);
    boss.y = guard.y + (b.c.enemies[4].size - b.c.enemies[3].size) / 2;
    b.mobs.push(boss);
    labels.length = 0;
    app.render();
    assert.ok(labels.includes('首领'));
    assert.ok(!labels.includes('精英'));
});

test('PROD-03.2 boss swings over the escort and only a surviving boss breaks a shielded gate', () => {
    for (const killed of [false, true]) {
        const { app, b } = setup(0, {}, rules);
        const boss = enemy(b.road, b.road.length - 0.1, 4, 3000, 101);
        b.mobs = [boss, enemy(b.road, b.road.length - 17, 1, 500, 102)];
        b.shield = 2000;
        const gate = b.gate;
        const art = [];
        app.p.art = (name, x, y, w, h, angle) => art.push({ name, angle });
        app.render();
        assert.ok(
            art.findIndex((a) => a.name === 'armor-body') < art.findIndex((a) => a.name === 'chief-body'),
        );
        const angle = art.find((a) => a.name === 'chief-axe').angle;
        assert.ok(angle < -90);
        b.onHit(boss);
        art.length = 0;
        app.render();
        assert.ok(art.find((a) => a.name === 'chief-axe').angle > angle);
        if (killed) boss.hp = 0;
        app.flow.tick(1 / 30);
        assert.equal(b.bossReached, !killed);
        assert.equal(b.gate, killed ? gate : 0);
        assert.equal(b.mode, killed ? 'fight' : 'loss');
        assert.equal(app.flow.exits[0].killed, killed);
    }
});
