const test = require('node:test');
const assert = require('node:assert/strict');
const { loadImage, createCanvas } = require('@napi-rs/canvas');
const { Road } = require('../temp/test/BattleMap.js');
const { scene } = require('./scene.cjs');
const map = require('../assets/resources/maps/s-pass.json');

test('PROD-01.3 textured track follows all three straights and four curved sections', async () => {
    const { width, height } = map.size;
    const image = await loadImage('assets/battlefields/' + map.backgroundRef + '.jpg');
    assert.deepEqual([image.width, image.height], [1008, 992]);
    const ctx = createCanvas(width, height).getContext('2d');
    ctx.drawImage(image, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const road = new Road(map.path.nodes);
    const old = require('../docs/prod/01-3/original.json');
    const original = new Road(old.path.nodes);
    assert.ok(Math.abs(road.length - original.length) < 1e-6);
    for (const { x, y, s } of road.points) {
        const p = original.sample(original.length - s);
        assert.ok(Math.hypot(p.x - x, p.y - y) < 1e-6);
    }
    assert.deepEqual(
        map.slots.map(({ zone, ...post }) => post),
        old.slots.map(({ zone, ...post }) => post),
    );
    // Compare warm lane pixels on three tracks with the cooler hillside outside both shoulders.
    for (let i = 1; i < map.path.nodes.length; i++) {
        const [a, z] = map.path.nodes
            .slice(i - 1, i + 1)
            .map((n) => road.points.find((p) => p.x === n.x && p.y === n.y).s);
        for (const offset of [-67, -18, 0, 18, 67]) {
            let warm = 0;
            for (let j = 0; j < 40; j++) {
                const s = a + ((j + 0.5) * (z - a)) / 40,
                    p = road.sample(s),
                    q = road.sample(s + 0.1);
                const angle = Math.atan2(q.y - p.y, q.x - p.x);
                const x = Math.round(p.x - Math.sin(angle) * offset),
                    y = Math.round(p.y + Math.cos(angle) * offset);
                const k = (y * width + x) * 4;
                if (pixels[k] > pixels[k + 1] + 9 && pixels[k] > 135) warm++;
            }
            assert.ok(Math.abs(offset) < 56 ? warm >= 32 : warm <= 12, JSON.stringify({ i, offset, warm }));
        }
    }
});
test('PROD-01.3 every terrace matches the hit radius and Lu preview, leaves freeze on pause', () => {
    const { app, b, slot, touch } = scene({ guided: true });
    const terraces = [],
        leaves = [];
    let preview;
    app.p.art = (name, ...args) => {
        if (name === map.artRefs.slot) terraces.push(args);
        if (name === 'pass-leaf') leaves.push(args);
    };
    app.p.ring = (x, y, r, color) => {
        if (color === '#edffed') preview = [x, y, r];
    };
    app.render();
    assert.equal(terraces.length, 0); // The plate already contains all fifteen foundations.
    const centers = [
        [609, 392],
        [582, 493],
        [511, 546],
        [425, 497],
        [341, 540],
        [261, 497],
        [183, 546],
        [617, 598],
        [50, 706],
        [116, 810],
        [193, 760],
        [290, 803],
        [390, 760],
        [482, 789],
        [60, 908],
    ];
    assert.equal(centers.length, b.field);
    assert.equal(leaves.length, 7);
    const first = leaves.splice(0);
    b.recruit();
    touch('down', slot(b.field));
    for (let i = 0; i < b.field; i++) {
        const [x, y] = slot(i),
            s = b.stand(i),
            [cx, cy] = centers[i];
        assert.ok(
            Math.hypot((s.x * 661) / map.size.width + 4 - cx, (s.y * 650) / map.size.height + 331 - cy) < 6,
        );
        assert.ok(Math.abs((s.radius * 661) / map.size.width - 38) < 4);
        assert.ok(b.road.clearance(s) >= s.radius + map.path.width / 2);
        preview = undefined;
        touch('move', slot(i));
        assert.deepEqual(preview, [x, y, b.c.heroes[0].reach * app.mapScale]);
    }
    touch('up', slot(14));
    b.start();
    leaves.length = 0;
    app.flow.tick(0.2);
    const moving = leaves.splice(0);
    assert.notDeepEqual(moving, first);
    b.paused = true;
    app.flow.tick(0.2);
    app.render();
    assert.deepEqual(leaves, moving);
});

test('PROD-01.5 crowded bars retain damage and boss cues without reordering enemies', () => {
    const { app, b } = scene({ guided: true });
    b.start();
    for (const kind of [0, 0, 0]) b.spawn({ kind });
    const [front, hurt, isolated] = b.mobs;
    for (const [e, s] of [
        [front, 160],
        [hurt, 155],
        [isolated, 280],
    ]) {
        e.s = s;
        b.road.sample(s, e);
    }
    hurt.hp = hurt.max / 2;
    const widths = [];
    app.p.box = (_x, _y, w, h, color) => {
        if (h === 7 && color === '#f25330') widths.push(w);
    };
    app.render();
    assert.equal(widths.length, 2);
    assert.equal(Math.min(...widths) * 2, Math.max(...widths));
    assert.deepEqual(b.mobs, [front, hurt, isolated]);
    b.spawn({ kind: 4 });
    const boss = b.mobs.at(-1);
    boss.x = hurt.x;
    boss.y = hurt.y + (b.c.enemies[4].size - b.c.enemies[0].size) / 2;
    widths.length = 0;
    app.render();
    assert.equal(widths.length, 2);
    assert.ok(widths.includes(b.c.enemies[4].size * app.mapScale * 0.85 - 4));
});

test('PROD-03.3 turn markers match both upward tangents and clear when combat starts', () => {
    const { app, b } = scene({ guided: true });
    const markers = [];
    app.p.art = (id, x, y, w, h, angle) => {
        if (id === 'pass-turn') markers.push({ x, y, angle });
    };
    app.render();
    const points = b.road.points.filter((p) => (p.x === 92 && p.y === 226) || (p.x === 668 && p.y === 518));
    assert.equal(points.length, 2);
    assert.deepEqual(
        markers,
        points.map((p) => ({ ...app.screen(p), angle: 180 })),
    );
    for (const { s } of points) assert.ok(b.road.sample(s + 1).y < b.road.sample(s - 1).y);
    b.recruit();
    b.move(b.field, 0);
    markers.length = 0;
    b.start();
    app.render();
    assert.equal(markers.length, 0);
});

test('PROD-01 首关和无尽从左下入口攻向右上寨门', () => {
    const { app, tap } = scene({ guided: true, cleared: 6 });
    for (const endless of [false, true]) {
        if (endless) {
            app.home();
            app.render();
            tap([609, 913]);
            app.render();
            tap([360, 970]);
        }
        app.render();
        const b = app.b;
        assert.equal(b.endless, endless);
        for (const label of ['山脚入口', '山腰', '山顶寨门']) assert.ok(!app.p.labels.includes(label));
        const points = b.road.points;
        assert.deepEqual(
            [points[0], points.at(-1)].map(({ x, y }) => [x, y]),
            [
                [196, 664],
                [564, 80],
            ],
        );
    }
});
