const test = require('node:test'),
    assert = require('node:assert/strict');
const { Battle, randomStream, validate } = require('../temp/test/Battle.js');
const { read, save, battleRules } = require('../temp/test/Progress.js');
const { rules: c, targets, deploy, enemy } = require('./fixtures.cjs');
function auto(stage, seed, defend = true, adviser = seed % 2) {
    const b = new Battle(c, stage, adviser, randomStream(seed));
    b.recruit();
    const order = targets(b.fieldMap);
    b.move(b.field, defend ? order[0] : 0);
    b.start();
    const maxFrames = Math.max(5000, b.level.waves.length * 600);
    for (let frame = 0; frame < maxFrames && !b.over; frame++) {
        if (b.mode === 'choice') b.choose(b.options[0]);
        if (defend) {
            while (!b.blocked) {
                const reserve = b.slots.indexOf(null, b.field);
                if (!b.recruit() || !deploy(b, order, reserve, (src, dest) => b.move(src, dest))) break;
            }
        }
        b.tick(0.1);
    }
    return b;
}
test('M2-01 a full 13-post field merges on the field and leaves the other reserves intact', () => {
    const cfg = structuredClone(c);
    cfg.stages[0].slotOverrides = { 'post-1': false, 'post-3': false };
    const b = new Battle(validate(cfg), 0, 0, () => 0);
    const order = targets(b.fieldMap);
    b.coins = b.slots.length * cfg.price;
    for (const i of order) {
        assert.ok(b.recruit());
        assert.equal(b.move(b.field, i), 'move');
    }
    while (b.recruit()) {}
    const reserve = b.field + 1;
    b.slots[reserve].kind = 1;
    const original = structuredClone(b.slots);
    const moves = [];
    const move = (src, dest) => {
        assert.ok(dest < b.field);
        moves.push(b.move(src, dest));
    };
    assert.ok(deploy(b, order, reserve, move));
    assert.deepEqual(moves, ['merge', 'move']);
    assert.equal(b.slots[reserve], null);
    for (let i = b.field; i < b.slots.length; i++)
        if (i !== reserve) assert.deepEqual(b.slots[i], original[i]);
    assert.ok(deploy(b, order, b.field, move));
    assert.deepEqual(moves, ['merge', 'move', 'merge']);
    assert.equal(b.slots[b.field], null);
});
test('fixed seed complete campaign and defeat', () => {
    for (let stage = 0; stage < c.stages.length; stage++) {
        const b = auto(stage, 37);
        console.log(stage + 1, b.mode, Math.round(b.elapsed), b.gate, b.kills, b.recruits, b.buffs, b.leaks);
        assert.equal(b.mode, 'win');
        assert.equal(b.buffs.length, 2);
        if (!stage) assert.ok(b.elapsed >= 180 && b.elapsed <= 300);
        const snapshot = JSON.stringify(b);
        b.tick(0.1);
        b.recruit();
        assert.equal(JSON.stringify(b), snapshot);
    }
    const failed = auto(0, 17, false);
    assert.equal(failed.mode, 'loss');
    assert.equal(new Battle(c).mobs.length, 0);
});
test('recruit, invalid actions and capacity', () => {
    const b = new Battle(c);
    assert.ok(!b.start());
    for (let i = 0; i < 5; i++) assert.ok(b.recruit());
    assert.equal(b.coins, 0);
    b.coins = 100;
    assert.ok(!b.recruit());
    assert.equal(b.coins, 100);
    assert.ok(b.dismiss(15));
    assert.equal(b.coins, 150);
    b.recruit();
    b.move(15, 0);
    assert.ok(!b.recruit());
    assert.equal(b.move(0, -1), 'cancel');
    assert.equal(b.move(0, 0), 'cancel');
    assert.equal(b.move(0, 0.1), 'cancel');
    b.slots[16].kind = (b.slots[0].kind + 1) % 5;
    assert.equal(b.move(16, 0), 'swap');
});
test('merge in both directions, cooldown, level cap, 16 copies', () => {
    for (const i of [0, 15])
        for (const j of [1, 16]) {
            const b = new Battle(c, 0, 0, () => 0);
            b.recruit();
            b.recruit();
            b.move(15, i);
            b.move(16, j);
            b.slots[i].cd = 1.1;
            assert.equal(b.move(i, j), 'merge');
            assert.equal(b.slots[i], null);
            assert.equal(b.slots[j].cd, 1.1);
        }
    const b = new Battle(c, 0, 0, () => 0);
    b.coins = 3200;
    for (let i = 0; i < 32; i++) {
        b.recruit();
        let j = 0;
        while (b.slots[j] && j < 4) {
            assert.equal(b.move(j, 15), 'merge');
            j++;
        }
        b.move(15, j === 4 && b.slots[4] ? 5 : j);
    }
    assert.equal(b.slots[4].level, 5);
    assert.equal(b.move(4, 5), 'cancel');
    assert.equal(b.slots.filter(Boolean).length, 2);
});
function duel(kind = 2, config = c) {
    const b = new Battle(config, 0, 1, () => kind / config.recruitPool.length + 0.05);
    b.recruit();
    b.move(15, 0);
    b.start();
    b.plan = [];
    b.wave = 4;
    return b;
}
const road = new Battle(c).road;
const mob = (kind, remaining, hp = 1, id = 1) => enemy(road, road.length - remaining, kind, hp, id);
test('death before gate, boss is not the last, lethal leaks and shield', () => {
    const b = duel();
    b.mobs = [mob(4, 0.01), mob(0, 1000, 1, 2)];
    b.tick(0.04);
    assert.equal(b.mode, 'fight');
    assert.equal(b.kills, 1);
    assert.equal(b.gate, 1000);
    b.gate = 70;
    Object.assign(b.mobs[0], mob(0, 0.1, 1, 2));
    b.tick(0.04);
    assert.equal(b.mode, 'loss');
    const a = duel();
    a.mobs = [mob(4, 0.01, 3000)];
    a.shield = 300;
    a.tick(0.04);
    assert.equal(a.mode, 'loss');
    const d = duel();
    d.mobs = [mob(4, 0.01)];
    d.tick(0.04);
    assert.equal(d.mode, 'win');
});
test('pause and choices survive hide/show', () => {
    const b = duel();
    b.wave = 1;
    b.tick(0.1);
    assert.equal(b.options.length, 3);
    const options = [...b.options];
    b.hide();
    b.tick(30);
    assert.ok(!b.choose(options[0]));
    b.show();
    assert.deepEqual(b.options, options);
    b.choose(options[0]);
    assert.ok(!b.choose(options[0]));
    b.hide();
    b.show();
    const now = b.elapsed;
    b.tick(30);
    assert.equal(b.elapsed, now);
    b.paused = false;
    b.wave = 3;
    b.mode = 'fight';
    b.plan = [];
    b.tick(0.1);
    assert.equal(b.options.length, 3);
    assert.ok(!b.options.includes(options[0]));
});
test('pierce, archery priority, shock, axes and bond', () => {
    for (const k of [0, 1, 3, 4]) {
        const b = duel(k);
        b.move(0, 3);
        b.mobs = [mob(0, 50, 200), mob(0, 45, 200, 2), mob(0, 4, 200, 3)];
        b.tick(0.04);
        assert.deepEqual(
            b.mobs.map((e) => e.hp < 200),
            k === 1 || k === 3 ? [false, false, true] : [true, true, true],
        );
        assert.equal(b.mobs[0].left > 0, k === 0);
    }
    const b = duel();
    b.recruit();
    b.slots[15].kind = 0;
    b.move(15, 14);
    assert.ok(b.hasBond('lu-wu'));
    b.move(14, 15);
    assert.ok(!b.hasBond('lu-wu'));
});
test('config and local backup', () => {
    const v = structuredClone(c);
    v.stages[0].waves[4][4] = 0;
    assert.throws(() => validate(v));
    const map = new Map(),
        s = { getItem: (k) => map.get(k), setItem: (k, v) => map.set(k, v) };
    const p = read(s, c.campaign);
    p.cleared = 2;
    p.unlocked = c.campaign.slice(0, 3);
    p.sound = false;
    save(s, p);
    map.set('ls.progress.5', '?');
    assert.deepEqual(read(s, c.campaign), p);
    map.clear();
    map.set('ls.progress.5', '?');
    assert.equal(read(s, c.campaign), null);
});
test('full board, refund and empty reserve', () => {
    const b = new Battle(c, 0, 0, () => 0.99);
    b.coins = 2000;
    for (let i = 0; i < 20; i++) {
        assert.ok(b.recruit());
        if (i < 15) b.move(15, i);
    }
    for (let j = 0; j < 20; j++) {
        b.slots[j].kind = j % 5;
        b.slots[j].level = 1 + Math.floor(j / 5);
    }
    assert.equal(
        b.slots.some((v, i) => b.slots.some((u, j) => b.result(i, j) === 'merge')),
        false,
    );
    assert.equal(b.recruit(), false);
    assert.ok(b.dismiss(15));
    assert.ok(b.dismiss(16));
    assert.ok(b.recruit());
    const last = new Battle(c);
    last.recruit();
    last.coins = 0;
    assert.equal(last.dismiss(15), false);
});
test('same class attack bonuses add, critical hits and armor floor', () => {
    const b = duel();
    b.buffs = [2];
    b.recruit();
    b.slots[15].kind = 0;
    b.move(15, 14);
    b.mobs = [mob(4, 19, 3000)];
    b.tick(0.04);
    assert.equal(b.mobs[0].hp, 3000 - Math.floor(98 * (1 + 0.1 + 0.25 + 0.15) * 1.7) + 12);
    const weak = duel(4);
    weak.c = structuredClone(c);
    weak.c.enemies[4].armor = 999;
    weak.mobs = [mob(4, 19, 3000)];
    weak.tick(0.04);
    assert.equal(weak.mobs[0].hp, 2999);
});
test('shield, coin boost and no wave advance while awaiting next spawn', () => {
    const b = duel();
    b.buffs = [0, 1];
    b.shield = 300;
    b.adviser = 0;
    b.plan = [{ kind: 0, at: 4 }];
    b.mobs = [mob(0, 1), mob(1, 1.2, 300, 2)];
    b.tick(0.04);
    assert.equal(b.earned, 35);
    assert.equal(b.shield, 150);
    assert.equal(b.gate, 1000);
    assert.equal(b.mode, 'fight');
    b.hide();
    b.tick(30);
    b.show();
    assert.equal(b.paused, true);
    assert.equal(b.cursor, 0);
});
test('seed sweep and consecutive restarts always settle within five minutes', () => {
    for (let i = 0; i < 30; i++) {
        const b = auto(i % 3, i + 33);
        assert.ok(b.over);
        assert.ok(b.elapsed < 300);
        assert.ok(
            b.kills + b.leaks.reduce((a, x) => a + x, 0) <=
                b.level.waves.flatMap((w) => w).reduce((a, x) => a + x, 0),
        );
    }
});

test('all six previews and attack edges follow the current post after moving', () => {
    for (const h of c.heroes) {
        const config =
            h.unlock === 'initial'
                ? c
                : battleRules(c, {
                      hall: 0,
                      training: { [h.heroId]: 1 },
                      swap: { incoming: h.heroId, outgoing: 'li' },
                  });
        const kind = config.recruitPool.indexOf(h.heroId);
        const b = duel(kind, config);
        assert.equal(b.c.heroes[b.slots[0].kind].heroId, h.heroId);
        for (let i = 0; i < b.field; i++) {
            const preview = b.range(i, kind);
            assert.equal(preview.origin.slotId, b.stand(i).slotId);
            assert.equal(preview.reach, h.reach);
        }
        for (const delta of [-0.01, 0, 0.01]) {
            const d = duel(kind, config);
            d.move(0, 6);
            const post = d.stand(6);
            const e = { ...mob(0, 500, 500), x: post.x + h.reach + delta, y: post.y };
            d.mobs = [e];
            assert.equal(d.range(6, kind).target, delta > 0 ? undefined : e);
            d.tick(1 / 30);
            assert.equal(e.hp < 500, delta <= 0);
        }
    }
});
test('all power descriptions and Wu Song damage match the configured bonuses', () => {
    const { describe, skillText } = require('../temp/test/Battle.js');
    assert.deepEqual(c.buffs.map(describe), [
        '寨门立即获得 300 点护盾',
        '击杀铜钱增加 25%',
        '全体近战好汉伤害 +25%',
        '所有敌人移速降低 15%',
        '全体远程好汉攻速 +15%',
        '下一次召唤免费，储备满时保留',
        '战斗中合到战场格，落点半径 180\n造成 200 范围伤害，储备格、波间无效',
        '普攻对精英和首领的伤害 +10%',
    ]);
    assert.deepEqual(c.advisers.map(describe), [
        '击杀铜钱 +15%',
        '全军伤害 +10%',
        '开局护盾 +200',
        '全军攻速 +10%',
    ]);
    assert.equal(describe({ ...c.buffs[0], value: 120 }), '寨门立即获得 120 点护盾');
    assert.equal(describe({ ...c.advisers[0], value: 0.22 }), '击杀铜钱 +22%');
    assert.equal(skillText(c.heroes[2]), '单体重击 · 对精英和首领 +70%');
    for (const kind of c.enemies.keys()) {
        const b = duel(2);
        b.adviser = 0;
        const front = mob(kind, 5, 1000),
            back = mob(kind, 10, 1000, 2);
        b.mobs = [back, front];
        b.tick(0.04);
        assert.equal(
            1000 - front.hp,
            Math.floor(98 * (kind === 3 || kind === 4 ? 1.7 : 1)) - c.enemies[kind].armor,
        );
        assert.equal(back.hp, 1000);
    }
});
test('the final wave waits through an empty field, then resolves once after the last spawn', () => {
    const b = duel();
    b.leaks = Array(5).fill(0);
    b.plan = [{ kind: 0, at: 0.2 }];
    b.mobs = [mob(4, 10)];
    b.tick(0.1);
    assert.equal(b.kills, 1);
    assert.equal(b.mobs.length, 0);
    assert.equal(b.mode, 'fight');
    b.tick(0.15);
    assert.equal(b.mobs.length, 1);
    assert.equal(b.mode, 'fight');
    Object.assign(b.mobs[0], mob(0, 0.01));
    b.slots[0].cd = 0;
    b.tick(0.04);
    assert.equal(b.gate, c.gate);
    assert.equal(b.kills, 2);
    assert.equal(b.earned, c.enemies[0].reward);
    assert.equal(b.mode, 'win');
    const lost = duel();
    lost.leaks = Array(5).fill(0);
    lost.gate = 20;
    lost.shield = 120;
    lost.plan = [{ kind: 0, at: 1 }];
    lost.mobs = [mob(4, 0.01), mob(0, 0.01, 100, 2), mob(0, 0.01, 100, 3)];
    lost.tick(0.04);
    assert.equal(lost.kills, 1);
    assert.equal(lost.shield, 0);
    assert.equal(lost.gate, 0);
    assert.equal(lost.leaks[4], 2);
    assert.equal(lost.mode, 'loss');
    for (const run of [b, lost]) {
        const frozen = JSON.stringify(run);
        for (let i = 0; i < 10; i++) {
            run.tick(0.25);
            assert.equal(run.recruit(), false);
            assert.equal(run.move(0, 15), 'cancel');
            assert.equal(run.choose(0), false);
        }
        assert.equal(JSON.stringify(run), frozen);
    }
});
test('choice previews agree with single-entrance spawns and wait before starting the countdown', () => {
    for (let stage = 0; stage < c.stages.length; stage++) {
        const b = new Battle(c, stage, 0, () => 0);
        b.recruit();
        b.move(b.field, targets(b.fieldMap)[0]);
        b.start();
        for (let wave = 0; wave < b.level.waves.length; wave++) {
            const counts = b.level.waves[wave];
            assert.equal(b.wave, wave);
            assert.equal(
                b.plan.length,
                counts.reduce((a, b) => a + b, 0),
            );
            assert.equal(
                b.forecast.enemies,
                c.enemies
                    .filter((_, i) => i !== 4 && counts[i])
                    .map((e) => e.name)
                    .join('、'),
            );
            const boss = b.plan.find((s) => s.kind === 4);
            assert.equal(b.forecast.boss, !!boss);
            if (wave === b.level.waves.length - 1) break;
            b.mode = 'fight';
            b.plan = [];
            b.tick(1 / 30);
            if (b.mode === 'choice') {
                const preview = b.forecast,
                    now = [b.elapsed, b.countdown, ...b.options];
                for (let i = 0; i < 120; i++) b.tick(0.25);
                assert.deepEqual([b.elapsed, b.countdown, ...b.options], now);
                assert.ok(b.choose(b.options[0]));
                assert.deepEqual(b.forecast, preview);
            }
            assert.equal(b.mode, 'break');
            assert.equal(b.countdown, c.breakTime);
        }
    }
});

test('M1 one-wave fixture then a complete standalone five-wave win and loss', () => {
    const b = new Battle(c, 0, null, () => 0.65);
    b.recruit();
    b.move(15, 3);
    b.start();
    while (b.mode === 'fight' && b.elapsed < 60) b.tick(0.1);
    assert.equal(b.mode, 'break');
    assert.equal(b.kills + b.leaks[0], 12);
    assert.equal(b.earned, b.kills * 25);
    for (const defend of [true, false]) {
        const run = auto(0, 17, defend, null);
        console.log('M1 seed 17', run.mode, run.elapsed.toFixed(2), run.kills, run.gate, run.highest);
        assert.equal(run.mode, defend ? 'win' : 'loss');
        assert.equal(run.hasBond('lu-wu'), false);
        if (defend) {
            assert.equal(run.wave, 4);
            assert.equal(new Set(run.buffs).size, 2);
            assert.ok(run.elapsed >= 180 && run.elapsed <= 300);
        }
    }
});
test('M1 template order, disabled platforms, invalid references and ranges', () => {
    const raw = structuredClone(c);
    for (const g of [raw.heroes, raw.enemies, raw.buffs]) g.reverse();
    assert.deepEqual(validate(raw), c);
    raw.stages[0].slotOverrides = { 'post-1': false };
    const b = new Battle(validate(raw));
    assert.equal(b.field, 14);
    assert.equal(b.slots.length, 19);
    assert.equal(b.stand(0).slotId, 'post-2');
    b.recruit();
    assert.equal(b.move(14, 0), 'move');
    delete raw.stages[0].slotOverrides;
    assert.equal(new Battle(raw).field, 15);
    for (const corrupt of [
        (x) => (x.heroes[0].heroId = x.heroes[1].heroId),
        (x) => (x.enemies[1].sprite = ''),
        (x) => (x.heroes[0].weight = Infinity),
        (x) => x.heroes.forEach((h) => (h.weight = 0)),
        (x) => x.recruitPool.push('ghost'),
        (x) => (x.maps[0].path.width = 5),
        (x) => (x.maps[0].slots[0].x = NaN),
        (x) => (x.stages[0].waves[0][0] = [0, 0]),
        (x) => x.buffPool.splice(3),
        (x) => (x.buffs[0].excludes = x.buffPool.slice(1, -2)),
        (x) => (x.stages[0].slotOverrides = { ghost: false }),
        (x) => (x.enemies[0].armor = -1),
        (x) => (x.refund = -1),
    ]) {
        const v = structuredClone(c);
        corrupt(v);
        assert.throws(() => validate(v));
    }
});
test('M1 reward precedes a lethal leak even when leaking mob is first', () => {
    const b = duel();
    b.gate = 1;
    b.mobs = [mob(0, 0.1, 100), mob(0, 0.01, 1, 2)];
    const events = [];
    b.onKill = (_, gold) => events.push(gold);
    b.onLeak = () => events.push('leak');
    b.tick(0.1);
    b.tick(0.1);
    assert.deepEqual(events, [25, 'leak']);
    assert.equal(b.mode, 'loss');
});

test('M2 stable campaign and advisers, missing bond, boss and stage references', () => {
    const raw = structuredClone(c);
    raw.advisers.reverse();
    raw.stages.reverse();
    assert.deepEqual(validate(raw), c);
    for (const mutate of [
        (x) => x.bonds[0].members.push('missing'),
        (x) => (x.bonds[0].members = ['lu', 'lu']),
        (x) => (x.advisers[1].id = x.advisers[0].id),
        (x) => (x.stages[0].requires = x.campaign[2]),
        (x) => (x.stages[1].bossId = 'missing'),
        (x) => (x.advisers[0].value = Infinity),
    ]) {
        const bad = structuredClone(c);
        mutate(bad);
        assert.throws(() => validate(bad));
    }
    assert.deepEqual(
        c.stages.map((s) => s.waves.length),
        [5, 7, 10, 12, 14, 16, 17, 18, 19, 20, 22, 24, ...Array(18).fill(25)],
    );
    assert.ok(c.stages.slice(1).every((s) => s.waves.some((w) => w[3] > 0)));
});
test('M2 exact bond membership after merge and swap, no duplicate stack', () => {
    const b = duel(2);
    b.rng = () => 0;
    b.recruit();
    b.recruit();
    assert.equal(b.hasBond('lu-wu'), false);
    b.move(15, 14);
    b.move(16, 13);
    assert.equal(b.hasBond('lu-wu'), true);
    b.mobs = [mob(3, 5, 1000)];
    b.tick(0.04);
    assert.equal(1000 - b.mobs[0].hp, Math.floor(98 * 1.25 * 1.7) - 10);
    assert.equal(b.move(14, 13), 'merge');
    assert.equal(b.hasBond('lu-wu'), true);
    b.rng = () => 0.7;
    b.recruit();
    assert.equal(b.move(15, 13), 'swap');
    assert.equal(b.hasBond('lu-wu'), false);
    b.move(15, 0);
    assert.equal(b.hasBond('lu-wu'), false);
    b.move(15, 2);
    assert.equal(b.hasBond('lu-wu'), true);
});
test('M2 old primary/backup, new backup, repeated clears, append-only campaign and no tactical save leakage', () => {
    const { complete } = require('../temp/test/Progress.js');
    const map = new Map(),
        store = { getItem: (k) => map.get(k), setItem: (k, v) => map.set(k, v) };
    const old = JSON.stringify({ version: 1, cleared: 1, sound: false, guided: true, coins: 500 });
    map.set('ls.progress.1', old);
    const migrated = read(store, c.campaign);
    assert.deepEqual(migrated, {
        version: 5,
        quests: {},
        training: {},
        silver: 0,
        hall: 0,
        treasury: 0,
        cleared: 1,
        sound: false,
        guided: true,
        unlocked: c.campaign.slice(0, 2),
    });
    map.set('ls.progress.1', 'broken');
    map.set('ls.progress.1.backup', old);
    assert.deepEqual(read(store, c.campaign), migrated);
    assert.ok(!complete(migrated, c.campaign, 2));
    assert.ok(!complete(migrated, c.campaign, 0));
    assert.ok(complete(migrated, c.campaign, 1));
    assert.ok(!complete(migrated, c.campaign, 1));
    assert.ok(complete(migrated, c.campaign, 2));
    assert.equal(migrated.cleared, 3);
    assert.ok(complete(migrated, c.campaign, 3));
    assert.equal(migrated.cleared, 4);
    for (let stage = 4; stage < c.campaign.length; stage++) {
        assert.equal(complete(migrated, c.campaign, stage), stage + 1 < c.campaign.length);
        assert.equal(migrated.cleared, stage + 1);
    }
    assert.ok(save(store, { ...migrated, coins: 44, buffs: [0], drag: {} }));
    assert.deepEqual(JSON.parse(map.get('ls.progress.5')), {
        ...migrated,
        cleared: 6,
        unlocked: c.campaign.slice(0, 6),
    });
    assert.equal(map.get('ls.progress.1.backup'), old);
    map.set('ls.progress.5', '?');
    assert.deepEqual(read(store, c.campaign), migrated);
    assert.equal(read(store, [...c.campaign, 'future']).unlocked.at(-1), 'future');
    map.clear();
    map.set('ls.progress.5', JSON.stringify({ ...migrated, cleared: 0 }));
    assert.equal(read(store, c.campaign), null);
    assert.equal(
        save(
            {
                setItem() {
                    throw Error('quota');
                },
            },
            migrated,
        ),
        false,
    );
});

test('M4-18 hunt multiplies Wu Song before armor only against elites and bosses', () => {
    const hunt = c.buffPool.indexOf('hunt');
    for (const kind of c.enemies.keys()) {
        const b = duel(2);
        b.adviser = 0;
        b.wave = 1;
        b.mode = 'choice';
        b.options = [0, 1, hunt];
        assert.ok(b.choose(hunt));
        b.mode = 'fight';
        b.plan = [];
        const target = mob(kind, 5, 1000);
        b.mobs = [target];
        b.tick(0.04);
        const special = ['elite', 'boss'].includes(c.enemies[kind].enemyId);
        assert.equal(1000 - target.hp, (special ? 183 : 98) - c.enemies[kind].armor);
    }
});

test('M4-18 hunt checks each victim of the same area attack and cannot stack', () => {
    const hunt = c.buffPool.indexOf('hunt');
    const invalid = structuredClone(c);
    invalid.buffs[hunt].stackable = true;
    assert.throws(() => validate(invalid), /强化配置/);
    const b = duel(0);
    b.adviser = 0;
    b.buffs = [hunt];
    const group = [0, 3, 4].map((kind, i) => mob(kind, 5 + i, 1000, i + 1));
    b.mobs = group;
    b.tick(0.04);
    assert.deepEqual(
        group.map((e) => 1000 - e.hp),
        [48, 42, 40],
    );
});
