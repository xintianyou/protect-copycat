const test = require('node:test');
const assert = require('node:assert/strict');
const { rules, beforeChapter, reinforceCampaign, campaignPlan, levelPoint } = require('./fixtures.cjs');
const { Battle, validate, randomStream } = require('../temp/test/Battle.js');
const { scene } = require('./scene.cjs');

test('MAP-06 the exclusive map must match the stage and chapter', () => {
    for (const change of [
        (map) => (map.exclusiveStageId = 'heroes-assembly'),
        (map) => (map.exclusiveStageId = null),
        (map) => (map.chapterId = 5),
    ]) {
        const config = structuredClone(rules);
        change(config.maps.find((map) => map.mapId === 'juma-pass'));
        assert.throws(() => validate(config), /tong-guan.*juma-pass.*exclusiveStageId/);
    }
    assert.deepEqual(
        rules.stages.slice(0, 5).map(({ hpGrowth, bossScale, ...stage }) => stage),
        beforeChapter.stages.slice(0, 5),
    );
});

for (const [stage, expectedNodes, door] of [
    [29, 'south approach corner join gate'.split(' '), [432, 185]],
    [28, 'entry split southWest lowerBend south southEast lowerExit join gate'.split(' '), [781, 423]],
    [27, 'entry flags north ridge east bend slope foot south fence turn gate'.split(' '), [664, 615]],
    [25, 'entry turn split south west watch north flags bend join gate'.split(' '), [701, 149]],
    [24, 'entry camp north bend turn center west foot south yard east wall gate'.split(' '), [761, 175]],
    [
        23,
        'eastEntry camp cliff bend waist slope foot south valley approach join stairs gate'.split(' '),
        [576, 554],
    ],
    [
        22,
        'entry west foot bridge cross bend drop valley south turn east north crest return inner loop yard gate'.split(
            ' ',
        ),
        [624, 375],
    ],
    [21, 'entry split join stairs east descent south return gate'.split(' '), [128, 727]],
    [
        20,
        'entry north west bend foot rise crest descent east curve south return steps gate'.split(' '),
        [389, 591],
    ],
    [19, 'eastEntry camp bridge landing turn beam join stairs gate'.split(' '), [384, 362]],
    [18, 'entry camp foot stairs landing lower planks east upper span wall gate'.split(' '), [101, 187]],
    [17, 'entry flags foot split west north bridge merge bank turn gate'.split(' '), [681, 125]],
    [
        16,
        'entry foot west rock ledge turn cliff slope north ridge east fence hook stockade gate'.split(' '),
        [542, 332],
    ],
    [15, 'southEntry slope south rock join west bend gate'.split(' '), [96, 167]],
    [
        14,
        'entry flags west rock bank south bend foot bridge falls rise crest east pine loop valley turn door gate'.split(
            ' ',
        ),
        [684, 458],
    ],
    [
        12,
        'entry flags lower east bend pine middle slope west rise upper crest grove turn gate'.split(' '),
        [681, 155],
    ],
    [
        10,
        'entry flags north bend east willow bank south west tower reeds inlet isle door gate'.split(' '),
        [379, 335],
    ],
    [5, ['entry', 'upper', 'descent', 'foot', 'lower', 'gate'], [630, 618]],
    [
        7,
        ['entry', 'west', 'flags', 'pine', 'falls', 'bridge', 'reeds', 'south', 'bank', 'turn', 'gate'],
        [674, 254],
    ],
    [
        8,
        'entry flags north east willow south bank west tower bridge fork inlet pool door gate'.split(' '),
        [565, 352],
    ],
])
    test(
        (stage === 5 ? 'MAP-06' : (stage >= 10 ? 'PROD-04.4 ' : 'PROD-04.2 ') + rules.campaign[stage]) +
            ' final boss follows every bend and ends the battle once at the gate',
        () => {
            const b = new Battle(rules, stage);
            const bossKind = rules.enemies.findIndex((e) => e.enemyId === b.level.bossId);
            while (b.wave < b.level.waves.length - 1) b.nextWave();
            b.mode = 'fight';
            b.plan = b.plan.filter((spawn) => spawn.kind === bossKind);
            assert.equal(b.plan.length, 1);
            b.plan[0].at = 0;
            b.shield = 500;
            const visited = [];
            let spawns = 0;
            const gate = [];
            const path = b.fieldMap.map.path;
            const route = b.plan[0].route;
            const nodes = path.nodes.slice();
            if (route && path.branch) {
                const from = nodes.findIndex((n) => n.nodeId === path.branch.fromNodeId);
                const to = nodes.findIndex((n) => n.nodeId === path.branch.toNodeId);
                nodes.splice(from + 1, to - from - 1, ...path.branch.via);
            } else if (route) nodes.splice(0, nodes.length, ...path.additionalRoutes[route - 1].nodes);
            b.onBoss = () => spawns++;
            b.onLeak = (e) => gate.push([e.kind, e.x, e.y]);
            let previous = 0;
            for (let frame = 0; frame < 3000 && !b.over; frame++) {
                b.tick(1 / 30);
                const e = b.mobs[0];
                if (!e) continue;
                assert.ok(e.s > previous);
                previous = e.s;
                const node = nodes[visited.length];
                if (node && Math.hypot(node.x - e.x, node.y - e.y) < 4) visited.push(node.nodeId);
            }
            b.tick(1 / 30);
            assert.deepEqual(visited, expectedNodes);
            assert.deepEqual(gate, [[bossKind, ...door]]);
            assert.deepEqual(
                [spawns, b.mode, b.gate, b.bossReached, b.kills, b.leaks.at(-1)],
                [1, 'loss', 0, true, 0, 1],
            );
        },
    );

test('MAP-06 fifth-stage victory unlocks the new map and retries keep the selected map', () => {
    const { app, tap, drag, data } = scene({ cleared: 4, silver: 700 });
    app.home();
    app.render();
    tap([360, 1082]);
    tap(levelPoint(4));
    tap(levelPoint(5));
    assert.equal(app.stage, 4);
    const play = (stage) => {
        const plan = campaignPlan(stage);
        const b = app.b;
        b.rng = randomStream(1);
        app.trial.seed = 1;
        const deploy = (ids) => {
            for (const id of ids) {
                tap([196, 1214]);
                drag(b.field, plan.ids.indexOf(id));
            }
        };
        deploy(plan.opening);
        tap([544, 1214]);
        for (let i = 0; i < 3500 && !b.over; i++) {
            if (b.mode === 'choice') {
                tap([360, 548]);
                deploy(plan.reinforcements[b.buffs.length - 1]);
            }
            reinforceCampaign(b, () => tap([196, 1214]), drag);
            app.update(0.2);
        }
        assert.equal(b.mode, 'win');
        return b;
    };
    tap([360, 970]);
    const fifth = play(4);
    tap([360, 887]);
    assert.notEqual(app.b, fifth);
    assert.equal(app.b.level.mapId, 'twin-pass');
    assert.ok(app.b.slots.every((u) => !u));
    play(4);
    tap([360, 780]);
    assert.equal(app.page, 'levels');
    assert.equal(app.stage, 5);
    tap(levelPoint(5));
    tap([360, 970]);
    assert.equal(app.b.level.mapId, 'juma-pass');
    const beforeWin = app.profile.silver;
    const sixth = play(5);
    assert.equal(app.profile.silver - beforeWin, 350);
    assert.deepEqual([sixth.kills, sixth.bossReached, app.profile.cleared], [336, false, 6]);
    tap([360, 887]);
    assert.notEqual(app.b, sixth);
    assert.deepEqual([app.b.level.mapId, app.b.wave, app.b.cursor, app.b.kills], ['juma-pass', 0, 0, 0]);
    assert.ok(app.b.slots.every((u) => !u));
    const trials = JSON.parse(data.get('ls.trials.1'));
    assert.deepEqual(
        trials.map((t) => [t.mapId, t.result, t.reward.first]),
        [
            ['twin-pass', 'win', true],
            ['twin-pass', 'win', false],
            ['juma-pass', 'win', true],
        ],
    );
});

test('PROD-03.3 Juma approach follows the painted road and all 12 posts accept drops', async () => {
    const { app, drag } = scene({ guided: true, cleared: 5 });
    app.stage = 5;
    app.newGame(1);
    const b = app.b;
    b.recruit();
    assert.equal(b.field, 12);
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
    assert.equal(b.fieldMap.map.backgroundRef, 'barricade');
});

test('PROD-04.2 both islands accept drops and the road follows the bridge', async () => {
    const { app, drag } = scene({ guided: true, cleared: 6 });
    app.stage = 6;
    app.newGame(1);
    const b = app.b;
    assert.equal(b.field, 10);
    // The road must turn north into the doorway, not through the west wall.
    const end = b.road.sample(b.road.length);
    const approach = b.road.sample(b.road.length - 10);
    assert.deepEqual(end, { x: 621, y: 616 });
    assert.ok(Math.abs(approach.x - end.x) < 2 && approach.y > end.y + 9);
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.2 mill posts cover the bridge and both banks, accept drops and match the plate', async () => {
    const { app, drag } = scene({ guided: true, cleared: 7 });
    app.stage = 7;
    app.newGame(1);
    const b = app.b;
    const { effectiveReach } = require('../temp/test/Targeting.js');
    const shortest = Math.min(...rules.heroes.map(effectiveReach));
    assert.equal(b.level.levelId, 'watermill');
    assert.equal(b.field, 10);
    assert.ok(b.fieldMap.distances.every((d) => d < shortest));
    const posts = b.fieldMap.slots;
    for (const x of [226, 510])
        assert.ok(posts.some((p) => p.x === x && Math.hypot(p.x - 365, p.y - 388) < shortest));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.2 mixed mill threats keep gate damage and timing on one HUD line', () => {
    const b = new Battle(rules, 7);
    for (let i = 0; i < b.level.waves.length; i++) {
        b.wave = i;
        const { hudWarning, warning, boss } = b.forecast;
        assert.ok(hudWarning.length <= 32);
        if (i === 2) {
            assert.match(hudWarning, /攻城兵.*400.*弓箭手.*1\.5秒.*150/);
            assert.match(warning, /攻城兵每人对寨门造成 400 点伤害/);
        }
        if (i === 17) {
            assert.ok(boss);
            assert.match(warning, /首领抵达寨门直接失败/);
            assert.match(hudWarning, /快刀兵.*×2.*135.*攻城兵.*400/);
        }
    }
});

test('PROD-04.2 reeds align all twelve drops, cover both loops and approach the gate from below', async () => {
    const { app, drag } = scene({ guided: true, cleared: 8 });
    app.stage = 8;
    app.newGame(1);
    const b = app.b;
    assert.equal(b.field, 12);
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(b.fieldMap.distances.every((d) => d < shortest));
    assert.deepEqual(b.road.sample(b.road.length - 10), { x: 565, y: 362 });
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});
test('PROD-04.2 reeds speed is stage-specific and requires a positive multiplier', () => {
    for (const stage of [7, 8]) {
        const b = new Battle(rules, stage);
        b.plan = [{ at: 0, kind: 0 }];
        b.mode = 'fight';
        b.tick(1 / 30);
        assert.ok(Math.abs(b.mobs[0].s * 30 - rules.enemies[0].speed * (stage === 8 ? 1.35 : 1)) < 1e-6);
    }
    const c = structuredClone(rules);
    c.stages[8].marchSpeed = 0;
    assert.throws(() => validate(c), /marchSpeed/);
});

test('PROD-04.2 双桥锁江 · 十二台可拖放，两路通过各自桥心后共用北门', async () => {
    const { app, drag } = scene({ guided: true, cleared: 9 });
    app.stage = 9;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(roads.length, 2);
    assert.equal(b.field, 12);
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(distances.every((d) => d < shortest));
    for (const [i, road] of roads.entries()) {
        assert.deepEqual(road.sample(0), { x: 380, y: 688 });
        for (const y of [355, 405, 458]) assert.equal(road.clearance({ x: i ? 676 : 84, y }), 0);
        assert.deepEqual(road.sample(road.length - 10), { x: 380, y: 115 });
        assert.deepEqual(road.sample(road.length), { x: 380, y: 105 });
    }
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.2 双桥锁江 · 同一好汉在十二个格位的立绘与名牌尺寸一致', () => {
    const { app, drag } = scene({ guided: true, cleared: 9 });
    app.stage = 9;
    app.newGame(1);
    const b = app.b;
    b.recruit();
    const hero = rules.heroes[b.slots[b.field].kind];
    const width = 78 * app.mapScale;
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        const { x, y } = app.slot(i);
        const calls = {};
        app.p.art = (key, cx, cy, w, h) => {
            if (key === hero.sprite && cx === x) calls.sprite = [w, h];
        };
        app.p.text = (text, cx, cy, size) => {
            if (text === hero.name + ' 1' && cx === x) calls.label = [cy - y, size];
        };
        app.render();
        const spriteWidth = width * 1.15;
        assert.deepEqual(calls.sprite, [spriteWidth, (spriteWidth * 8) / 9]);
        assert.ok(Math.abs(calls.label[0] - width * 0.34) < 1e-6);
        assert.equal(calls.label[1], (width / 2) * 0.43);
        drag(i, b.field);
    }
});

test('PROD-04.4 芦花汊 · 十台可拖放，沿外岸绕回中央寨门', async () => {
    const { app, drag } = scene({ guided: true, cleared: 10 });
    app.stage = 10;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(roads.length, 1);
    assert.equal(b.field, 10);
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(distances.every((d) => d < shortest));
    assert.deepEqual(b.road.sample(0), { x: 80, y: 122 });
    assert.deepEqual(b.road.sample(b.road.length - 10), { x: 379, y: 345 });
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 蛟龙闸 · 九台可拖放，两路汇合过桥入东门', async () => {
    const { app, drag } = scene({ guided: true, cleared: 11 });
    app.stage = 11;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(roads.length, 2);
    assert.equal(b.field, 9);
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(distances.every((d) => d < shortest));
    assert.deepEqual(
        roads.map((r) => r.sample(0)),
        [
            { x: 61, y: 97 },
            { x: 699, y: 97 },
        ],
    );
    for (const r of roads) assert.deepEqual(r.sample(r.length - 10), { x: 669, y: 333 });
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    drag(b.field, 7);
    assert.ok(b.start());
    b.tick(1 / 30);
    assert.deepEqual(
        b.mobs.map((m) => m.route),
        [0, 1],
    );
    for (let d = 0; d <= 600; d += 10) {
        const [left, right] = roads.map((r) => r.sample(r.length - d));
        assert.ok(Math.hypot(left.x - right.x, left.y - right.y) < 0.01);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 青竹径 · 十台可拖放，内弯覆盖两段坡道，末段转向东北寨门', async () => {
    const { app, drag } = scene({ guided: true, cleared: 12 });
    app.stage = 12;
    app.newGame(1);
    const b = app.b;
    const { roads, slots, distances } = b.fieldMap;
    assert.equal(roads.length, 1);
    assert.equal(b.field, 10);
    assert.deepEqual(b.road.sample(0), { x: 98, y: 673 });
    const approach = b.road.sample(b.road.length - 10);
    assert.ok(approach.x > 676 && approach.x < 681 && approach.y > 164);
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(distances.every((d) => d < shortest));
    const { coverage } = require('../tools/compare-maps.cjs');
    for (const i of [2, 4, 8]) assert.equal(coverage(b.road, slots[i], shortest).length, 2);
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 混合来敌的长预警在倒计时和交战中分两行显示', () => {
    const { app } = scene({ guided: true, cleared: 12 });
    for (const stage of [10, 11, 12]) {
        app.stage = stage;
        app.newGame(1);
        const b = app.b;
        const lines = new Map();
        app.p.text = (text, x, y) => {
            if (x === 360 && (y === 905 || y === 935)) lines.set(y, text);
        };
        for (const mode of ['break', 'fight']) {
            b.mode = mode;
            for (let i = 0; i < b.level.waves.length; i++) {
                b.wave = i;
                const { hudWarning, archer, blade } = b.forecast;
                if (!archer || !blade) continue;
                lines.clear();
                app.render();
                assert.equal(lines.size, 2);
                const first = lines.get(905);
                assert.equal(first.includes('秒后进攻'), mode === 'break');
                assert.equal(first.replace(/^.*秒后进攻  ·  /, '') + ' · ' + lines.get(935), hudWarning);
                for (const line of lines.values()) assert.ok(line.length <= 32, line);
            }
        }
    }
});

test('PROD-04.4 前十关保留底图箭头，后续关卡在布阵和交战时只叠加路线箭头', () => {
    const { app } = scene({ guided: true, cleared: 12 });
    for (let stage = 0; stage < app.c.campaign.length; stage++) {
        app.stage = stage;
        app.newGame(1);
        const { map, roads } = app.b.fieldMap;
        for (const mode of ['ready', 'fight']) {
            app.b.mode = mode;
            const calls = [];
            app.p.road = (...args) => calls.push(args);
            app.p.art = (id) => assert.notEqual(id, map.artRefs.slot);
            app.render();
            assert.deepEqual(
                calls,
                stage < 10 ? [] : [[map.mapId, roads, app.mapOffset.x, app.mapOffset.y, app.mapScale]],
                map.name + mode,
            );
        }
    }
});

test('PROD-04.4 古槐坪 · 十一台拖放，西侧短路与东环共用出入口', async () => {
    const { app, drag } = scene({ guided: true, cleared: 13 });
    app.stage = 13;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(roads.length, 2);
    assert.equal(b.field, 11);
    const [west, east] = roads;
    assert.ok(east.length > west.length * 2);
    assert.deepEqual(west.sample(100), east.sample(100));
    for (const axis of ['x', 'y'])
        assert.ok(Math.abs(west.sample(west.length - 50)[axis] - east.sample(east.length - 50)[axis]) < 1e-6);
    assert.ok(west.sample(350).x < 200 && east.sample(750).x > 620);
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(distances.every((d) => d < shortest));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});
test('PROD-04.4 猿啼涧 · 十一台可拖放，五台交叉覆盖两段纵道', async () => {
    const { app, drag } = scene({ guided: true, cleared: 14 });
    app.stage = 14;
    app.newGame(1);
    const b = app.b;
    const { roads, slots, distances } = b.fieldMap;
    assert.equal(roads.length, 1);
    assert.equal(b.field, 11);
    assert.deepEqual(b.road.sample(0), { x: 58, y: 105 });
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(distances.every((d) => d < shortest));
    const { coverage } = require('../tools/compare-maps.cjs');
    for (const i of [0, 1, 3, 4, 5]) assert.equal(coverage(b.road, slots[i], shortest).length, 2);
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 落叶坳 · 上下两路交替出兵，合流后同路进西寨，十一台均可近战', async () => {
    const { app, drag } = scene({ guided: true, cleared: 15 });
    app.stage = 15;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(roads.length, 2);
    assert.equal(b.field, 11);
    assert.deepEqual(
        roads.map((r) => r.sample(0)),
        [
            { x: 684, y: 89 },
            { x: 684, y: 660 },
        ],
    );
    assert.deepEqual(
        b.plan.slice(0, 4).map((s) => s.route),
        [0, 1, 0, 1],
    );
    for (let d = 0; d <= 340; d += 5) {
        const [a, c] = roads.map((r) => r.sample(r.length - d));
        assert.ok(Math.hypot(a.x - c.x, a.y - c.y) < 1e-6);
    }
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(distances.every((d) => d < shortest));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 隐松栈 · 右下入场，单路折返，十一座木台均可近战及拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 16 });
    app.stage = 16;
    app.newGame(1);
    const b = app.b;
    assert.equal(b.fieldMap.roads.length, 1);
    assert.equal(b.field, 11);
    assert.deepEqual(b.road.sample(0), { x: 640, y: 658 });
    assert.deepEqual(b.road.sample(100), { x: 540, y: 658 });
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(b.fieldMap.distances.every((d) => d < shortest));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 伏虎林 · 同口分兵，穿过四座桥再合流，十三台均可近战和拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 17 });
    app.stage = 17;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(b.field, 13);
    assert.equal(roads.length, 2);
    assert.deepEqual(
        b.plan.slice(0, 4).map((s) => s.route),
        [0, 1, 0, 1],
    );
    for (const [i, x, y] of [
        [0, 215, 381],
        [0, 418, 214],
        [1, 411, 547],
        [1, 533, 374],
    ])
        assert.ok(roads[i].clearance({ x, y }) < 2);
    for (let d = 0; d <= 180; d += 5) {
        assert.deepEqual(roads[0].sample(d), roads[1].sample(d));
        const [a, c] = roads.map((r) => r.sample(r.length - d));
        assert.ok(Math.hypot(a.x - c.x, a.y - c.y) < 1e-6);
    }
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(distances.every((d) => d < shortest));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 断崖梯 · 从营地登阶，依次通过下桥、东弯、上桥，十座石台均可近战和拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 18 });
    app.stage = 18;
    app.newGame(1);
    const b = app.b;
    assert.equal(b.fieldMap.roads.length, 1);
    assert.equal(b.field, 10);
    assert.deepEqual(b.road.sample(0), { x: 74, y: 704 });
    for (const [fraction, x, y] of [
        [0.2, 320, 615],
        [0.45, 510, 427],
        [0.6, 650, 292],
        [0.8, 390, 239],
    ]) {
        const point = b.road.sample(b.road.length * fraction);
        assert.ok(Math.hypot(point.x - x, point.y - y) < 9);
    }
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(b.fieldMap.distances.every((d) => d < shortest));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 悬索渡 · 双营交替出兵，过索桥后共用石阶，十台均可近战及拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 19 });
    app.stage = 19;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(b.field, 10);
    assert.equal(roads.length, 2);
    assert.deepEqual(
        b.plan.slice(0, 4).map((s) => s.route),
        [0, 1, 0, 1],
    );
    for (const [i, x] of [202, 566].entries()) {
        assert.deepEqual(roads[i].sample(0), { x: i ? 694 : 74, y: 121 });
        for (const y of [190, 340, 495]) assert.ok(roads[i].clearance({ x, y }) < 1);
    }
    for (let d = 0; d <= 208; d += 4)
        for (const road of roads) {
            const p = road.sample(road.length - d);
            assert.ok(Math.hypot(p.x - 384, p.y - 362 - d) < 1e-6);
        }
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(distances.every((d) => d < shortest));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 鹰嘴岩 · 从右上营地沿西崖翻越鹰首桥，经南桥折返寨门，十二座石台均可近战和拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 20 });
    app.stage = 20;
    app.newGame(1);
    const b = app.b;
    assert.equal(b.fieldMap.roads.length, 1);
    assert.equal(b.field, 12);
    assert.deepEqual(b.road.sample(0), { x: 694, y: 121 });
    for (const [x, y] of [
        [400, 122],
        [96, 360],
        [384, 351],
        [665, 616],
        [500, 672],
        [389, 591],
    ])
        assert.ok(b.road.clearance({ x, y }) < 2);
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(b.fieldMap.distances.every((d) => d < shortest));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 一线天 · 同营分兵过石桥与吊桥，东侧合流，九座石台均可近战和拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 21 });
    app.stage = 21;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(b.field, 9);
    assert.equal(roads.length, 2);
    assert.deepEqual(
        b.plan.slice(0, 4).map((s) => s.route),
        [0, 1, 0, 1],
    );
    const [short, long] = roads;
    assert.ok(long.length - short.length > 550);
    assert.ok(short.clearance({ x: 412, y: 429 }) < 1);
    assert.ok(long.clearance({ x: 412, y: 141 }) < 1);
    for (let d = 0; d <= 120; d += 4) assert.deepEqual(long.sample(d), short.sample(d));
    for (let d = 0; d <= 1020; d += 4) {
        const a = long.sample(long.length - d),
            c = short.sample(short.length - d);
        assert.ok(Math.hypot(a.x - c.x, a.y - c.y) < 1e-6);
    }
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(b.fieldMap.distances.every((d) => d < shortest));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 赤壁栈关 · 横穿谷底后绕东崖回寨，十一座石台均可近战和拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 22 });
    app.stage = 22;
    app.newGame(1);
    const b = app.b;
    assert.equal(b.fieldMap.roads.length, 1);
    assert.equal(b.field, 11);
    assert.deepEqual(b.road.sample(0), { x: 86, y: 132 });
    for (const [x, y] of [
        [77, 300],
        [200, 382],
        [330, 500],
        [500, 674],
        [748, 400],
        [600, 113],
        [489, 300],
        [562, 448],
        [624, 375],
    ])
        assert.ok(b.road.clearance({ x, y }) < 2);
    const shortest = Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach));
    assert.ok(b.fieldMap.distances.every((d) => d < shortest));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 天险关 · 两翼沿崖下行，谷底合流，十二台均可近战和拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 23 });
    app.stage = 23;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(roads.length, 2);
    assert.equal(b.field, 12);
    for (const [i, road] of roads.entries()) {
        assert.deepEqual(road.sample(0), { x: i ? 775 : 377, y: 186 });
        for (const [x, y] of [
            [123, 318],
            [240, 521],
            [124, 794],
            [400, 1008],
            [576, 932],
            [576, 700],
            [576, 554],
        ])
            assert.ok(road.clearance({ x: i ? 1152 - x : x, y }) < 2);
    }
    assert.ok(
        distances.every(
            (d) => d < Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach)),
        ),
    );
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 辕门道 · 西营入场，十一台均可近战和拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 24 });
    app.stage = 24;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(roads.length, 1);
    assert.equal(b.field, 11);
    assert.deepEqual(roads[0].sample(0), { x: 98, y: 154 });
    assert.ok(
        distances.every(
            (d) => d < Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach)),
        ),
    );
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 点将台 · 东西分路，十二台均可近战和拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 25 });
    app.stage = 25;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(roads.length, 2);
    assert.equal(b.field, 12);
    assert.deepEqual(
        roads.map((r) => r.sample(0)),
        Array(2).fill({ x: 758, y: 757 }),
    );
    assert.ok(roads[1].length > 2 * roads[0].length);
    for (const road of roads) assert.deepEqual(road.sample(road.length), { x: 701, y: 149 });
    assert.deepEqual(
        [0, 1].map((route) => b.plan.filter((s) => s.route === route).length),
        [12, 11],
    );
    assert.ok(
        distances.every(
            (d) => d < Math.min(...rules.heroes.map(require('../temp/test/Targeting.js').effectiveReach)),
        ),
    );
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 烽火营 · 南北汇流，西侧远程台和十一座近战台均可拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 26 });
    app.stage = 26;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(roads.length, 2);
    assert.equal(b.field, 12);
    assert.deepEqual(
        roads.map((r) => r.sample(0)),
        [
            { x: 76, y: 99 },
            { x: 76, y: 746 },
        ],
    );
    for (const road of roads)
        for (const [x, y] of [
            [424, 407],
            [701, 714],
            [781, 230],
        ])
            assert.ok(road.points.some((p) => p.x === x && p.y === y));
    for (const road of roads) assert.deepEqual(road.sample(road.length), { x: 787, y: 150 });
    assert.deepEqual(
        [0, 1].map((route) => b.plan.filter((s) => s.route === route).length),
        [12, 12],
    );
    const reach = require('../temp/test/Targeting.js').effectiveReach;
    assert.deepEqual(
        rules.heroes.filter((h) => reach(h) > distances[4]).map((h) => h.heroId),
        ['lin', 'hua'],
    );
    assert.ok(distances.every((d, i) => i === 4 || d < Math.min(...rules.heroes.map(reach))));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 铁骑坡 · 骑兵沿长坡折返，十一座木台均能拖放和近战', async () => {
    const { app, drag } = scene({ guided: true, cleared: 27 });
    app.stage = 27;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(roads.length, 1);
    assert.equal(b.field, 11);
    assert.deepEqual(b.road.sample(0), { x: 99, y: 117 });
    assert.ok(b.level.waves[21][2] === 26);
    const reach = require('../temp/test/Targeting.js').effectiveReach;
    assert.ok(distances.every((d) => d < Math.min(...rules.heroes.map(reach))));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 连环寨 · 西口分兵，绕内寨后共守东门，十座木台可拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 28 });
    app.stage = 28;
    app.newGame(1);
    const b = app.b;
    const { roads, distances } = b.fieldMap;
    assert.equal(b.field, 10);
    assert.equal(roads.length, 2);
    assert.deepEqual([...new Set(b.plan.map((p) => p.route))].sort(), [0, 1]);
    for (const road of roads) {
        assert.deepEqual(road.sample(0), { x: 76, y: 425 });
        assert.deepEqual(road.sample(road.length), { x: 781, y: 423 });
    }
    assert.ok(roads[0].sample(490).y < 230 && roads[1].sample(490).y > 620);
    const reach = require('../temp/test/Targeting.js').effectiveReach;
    assert.ok(distances.every((d) => d < Math.min(...rules.heroes.map(reach))));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('PROD-04.4 忠义堂前 · 三路同时进兵，共守中轴，九座木台可拖放', async () => {
    const { app, drag } = scene({ guided: true, cleared: 29 });
    app.stage = 29;
    app.newGame(1);
    const b = app.b;
    const { roads, distances, entrances } = b.fieldMap;
    assert.equal(b.field, 9);
    assert.equal(entrances, 3);
    assert.deepEqual(
        roads.map((r) => r.sample(0)),
        [
            { x: 75, y: 790 },
            { x: 789, y: 790 },
            { x: 228, y: 728 },
        ],
    );
    for (const road of roads) {
        const join = road.sample(road.length - 265);
        assert.ok(Math.hypot(join.x - 432, join.y - 450) < 1e-6);
        assert.deepEqual(road.sample(road.length), { x: 432, y: 185 });
    }
    assert.deepEqual(
        b.plan
            .filter((p) => p.at === 0)
            .map((p) => p.route)
            .sort(),
        [0, 1, 2],
    );
    const reach = require('../temp/test/Targeting.js').effectiveReach;
    assert.ok(distances.every((d) => d < Math.min(...rules.heroes.map(reach))));
    b.recruit();
    for (let i = 0; i < b.field; i++) {
        drag(b.field, i);
        assert.ok(b.slots[i]);
        drag(i, b.field);
        assert.ok(b.slots[b.field]);
    }
    await require('./field-art.cjs')(b.fieldMap);
});

test('UX-03 满阵时立绘与相邻名牌分离，空位补人不改变尺寸', () => {
    const { app } = scene({ guided: true, cleared: 12 });
    for (let stage = 0; stage < rules.campaign.length; stage++) {
        app.stage = stage;
        app.newGame(1);
        const b = app.b;
        const frames = [];
        const labels = [];
        app.p.art = (key, x, y, w, h) => {
            if (key === b.c.heroes[0].sprite) frames.push([x, y, w, h]);
        };
        app.p.box = (x, y, w, h, color, radius, edge) => {
            if (radius === 10 && frames.length === labels.length + 1) labels.push(y + h / 2);
        };
        const fill = (i) => (b.slots[i] = { kind: 0, id: i + 1, level: 1, cd: 1 });
        fill(0);
        app.render();
        const single = frames[0];
        frames.length = labels.length = 0;
        for (let i = 1; i < b.field; i++) fill(i);
        app.render();
        assert.equal(frames.length, b.field);
        assert.deepEqual(frames[0], single);
        for (let i = 0; i < b.field; i++) {
            const [x, y, w, h] = frames[i];
            assert.ok(labels[i] > y + h / 2);
            for (let j = 0; j < b.field; j++) {
                if (i === j) continue;
                const [cx, cy, width, height] = frames[j];
                assert.ok(
                    Math.abs(x - cx) >= (w + width) / 2 ||
                        labels[i] <= cy - height / 2 ||
                        labels[j] <= y - h / 2,
                    [stage + 1, i, j].join('/'),
                );
            }
        }
    }
});
