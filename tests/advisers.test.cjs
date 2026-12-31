const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, describe, validate, randomStream } = require('../temp/test/Battle.js');
const { Trial } = require('../temp/test/Trial.js');
const { battleRules, initialProgress, settleBattle } = require('../temp/test/Progress.js');
const { rules, beforeTwin, enemy, levelPoint, adviserPoint } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const { play } = require('../tools/compare-balance.cjs');

const zhu = rules.adviserPool.indexOf('zhu-wu');
const wall = rules.buffPool.indexOf('wall');
function defenders(hall = 0) {
    return new Battle(battleRules(rules, { hall, training: {} }), 0, zhu, () => 0);
}
function arrive(b, ...kinds) {
    b.mobs = kinds.map((kind, i) => enemy(b.road, b.road.length - 0.01, kind, 5000, i + 1));
    b.tick(1 / 30);
}

test('PROD-03.4 four adviser cards fit the stage column edges with separate tap targets', () => {
    const { app, tap, labels } = scene({});
    app.home();
    app.render();
    tap([360, 1018]);
    assert.doesNotMatch(labels(), /汤隆|破甲|开局\s*\d+\s*(?:金|铜钱)|额外铜钱|开局铜钱不变|金币/);
    assert.match(labels(), /首胜可得 100 两银子.*随行军师 · 吴用.*击杀铜钱\s*\+15%/);
    const cards = app.hits.filter((hit) => hit.y === 826);
    assert.equal(cards.length, 4);
    let right = 100;
    for (const [i, { x, w }] of cards.entries()) {
        assert.ok(x - w / 2 > right);
        right = x + w / 2;
        assert.ok(right <= 619);
        tap(adviserPoint(i));
        assert.equal(app.adviser, i);
    }
});

test('M4-10 shield follows the configured effect and pool order, rejects invalid point values', () => {
    assert.deepEqual(rules.adviserPool, ['wu-yong', 'gong-sun-sheng', 'zhu-wu', 'song-jiang']);
    const raw = structuredClone(rules);
    const a = raw.advisers[zhu];
    a.value = 175;
    raw.advisers.reverse();
    raw.adviserPool.unshift(...raw.adviserPool.splice(zhu, 1));
    const c = validate(raw);
    const b = new Battle(c);
    assert.equal(b.shield, 175);
    assert.equal(describe(c.advisers[0]), '开局护盾 +175');
    assert.equal(new Trial(b, 1).summary().adviserId, 'zhu-wu');
    assert.equal(new Battle(c, 0, null).shield, 0);
    for (const value of [0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
        a.value = value;
        assert.throws(() => validate(raw), /军师/);
    }
    a.value = 200;
    a.effect = 'unknown';
    assert.throws(() => validate(raw), /军师/);
});

test('M4-10 no adviser occupies posts, changes the opening draws or activates bonds', () => {
    for (const stage of rules.stages.keys()) {
        const reference = new Battle(rules, stage, null, randomStream(17));
        for (let i = 0; i < 5; i++) assert.ok(reference.recruit());
        for (const index of rules.advisers.keys()) {
            const b = new Battle(rules, stage, index, randomStream(17));
            assert.deepEqual([b.coins, b.gate, b.shield], [500, 1000, index === zhu ? 200 : 0]);
            assert.ok(b.slots.every((u) => !u));
            assert.ok(!b.start());
            for (let i = 0; i < 5; i++) assert.ok(b.recruit());
            assert.deepEqual(b.slots, reference.slots);
            assert.ok(rules.bonds.every((bond) => !b.hasBond(bond.id)));
            assert.equal(new Trial(b, 17).summary().adviserId, rules.adviserPool[index]);
        }
    }
});

test('M4-10 leaks absorb in order, carry the balance across waves and add Wall once to remaining shield', () => {
    const b = defenders(3);
    b.mode = 'fight';
    b.plan = [];
    arrive(b, 0);
    assert.deepEqual([b.gate, b.shield, b.mode, b.leaks], [1150, 130, 'break', [1, 0]]);
    b.hide();
    b.show();
    b.tick(1);
    assert.equal(b.shield, 130);
    b.paused = false;
    while (b.mode === 'break') b.tick(1 / 30);
    b.plan = [];
    arrive(b, 2);
    assert.equal(b.mode, 'choice');
    assert.equal(b.shield, 35);
    assert.ok(b.choose(wall));
    assert.ok(!b.choose(wall));
    assert.deepEqual([b.shield, b.gate], [335, 1150]);
    while (b.mode === 'break') b.tick(1 / 30);
    b.plan = [{ kind: 0, at: 10 }];
    arrive(b, 1, 3);
    assert.deepEqual([b.gate, b.shield, b.leaks, b.earned], [1115, 0, [1, 1, 2], 0]);
    b.tick(0.2);
    assert.equal(b.gate, 1115);
    arrive(b, 0);
    assert.equal(b.gate, 1045);
    assert.equal(rules.gate, 1000);
});

test('M4-10 exact depletion, ordinary lethal overflow and boss bypass with every hall level', () => {
    for (const hall of [0, 1, 2, 3]) {
        const b = defenders(hall);
        b.mode = 'choice';
        b.options = [wall];
        b.choose(wall);
        b.mode = 'fight';
        arrive(b, 4);
        assert.deepEqual([b.mode, b.gate, b.shield, b.bossReached, b.leaks], ['loss', 0, 500, true, [0, 1]]);
        assert.equal(new Trial(b, 1).summary(true).retryReason, '首领到门');
    }
    const b = defenders();
    b.mode = 'choice';
    b.options = [wall];
    b.choose(wall);
    b.mode = 'fight';
    arrive(b, 1, 0, 0, 0, 0, 0);
    assert.deepEqual([b.gate, b.shield], [1000, 0]);
    arrive(b, 3, 3, 3, 3, 1);
    assert.deepEqual([b.mode, b.gate, b.bossReached], ['loss', 0, false]);
});

test('M4-10 an absorbed leak still prevents the perfect defense achievement', () => {
    const b = defenders();
    b.mode = 'fight';
    b.wave = b.level.waves.length - 1;
    b.leaks = Array(b.wave + 1).fill(0);
    b.plan = [];
    b.mobs = [enemy(b.road, 1, 4, 0), enemy(b.road, b.road.length - 0.1, 0, 100, 2)];
    b.tick(1 / 30);
    assert.deepEqual([b.mode, b.gate, b.shield, b.leaks.at(-1)], ['win', 1000, 130, 1]);
    const p = initialProgress(rules.campaign);
    settleBattle(p, b);
    assert.equal(p.quests.flawless, undefined);
});

test('M4-10 switch stages, retry boss defeat, then change adviser without carrying shield or buffs', () => {
    const { app, tap, labels, data } = scene({ guided: true, cleared: 6, hall: 2 });
    app.home();
    app.render();
    tap([360, 1082]);
    tap(adviserPoint(zhu));
    tap(adviserPoint(zhu));
    for (const i of [5, 2, 1]) tap(levelPoint(i));
    assert.match(labels(), /首领抵门仍会失守/);
    tap([360, 970]);
    const b = app.b;
    assert.deepEqual([b.stage, b.adviser, b.gate, b.shield], [1, zhu, 1100, 200]);
    b.mode = 'choice';
    b.options = [wall];
    b.choose(wall);
    b.mode = 'fight';
    b.mobs = [enemy(b.road, b.road.length - 0.01, 4, 5000)];
    app.update(0.05);
    assert.equal(b.mode, 'loss');
    tap([360, 819]);
    const retry = app.b;
    assert.deepEqual(
        [retry.stage, retry.adviser, retry.gate, retry.shield, retry.buffs],
        [1, zhu, 1100, 200, []],
    );
    const history = () => JSON.parse(data.get('ls.trials.1'));
    assert.equal(history().length, 1);
    const [run] = history();
    assert.deepEqual(
        [run.adviserId, run.adviser, run.retryReason, run.buffIds],
        ['zhu-wu', '朱武', '首领到门', ['wall']],
    );
    tap([643, 35]);
    tap([360, 865]);
    tap([360, 1082]);
    tap(adviserPoint(1));
    assert.doesNotMatch(labels(), /首领抵门仍会失守/);
    tap([360, 970]);
    assert.deepEqual([app.b.adviser, app.b.shield], [1, 0]);
    assert.deepEqual(
        history().map((r) => r.adviserId),
        ['zhu-wu', 'zhu-wu'],
    );
});

test('M4-10 delayed reinforcements save the gate with the same attacks and leaks before wave five', () => {
    const run = (adviser) =>
        play(beforeTwin, 4, adviser, 'merge-entry', 3098215353, { afterChoices: [0, 8] });
    const wu = run(0),
        z = run(zhu);
    assert.equal(wu.opening, z.opening);
    assert.equal(wu.waveEnds, z.waveEnds.split('|').slice(0, 4).join('|'));
    assert.equal(wu.waveLeaks, z.waveLeaks.split('|').slice(0, 4).join('|'));
    assert.deepEqual([wu.result, wu.bossReached, z.result, z.gate, z.leaks], ['loss', false, 'win', 135, 7]);
    assert.equal(z.bossKill, 381.233);
    assert.deepEqual([z.earned, z.coins, z.recruits], [8443, 7743, 13]);
});

test('M4-10 same spear hit, kill reward and gate shield isolate each adviser effect', () => {
    const strike = (index) => {
        const b = new Battle(rules, 0, index, randomStream(1));
        b.recruit();
        b.move(b.field, 0);
        assert.ok(b.start());
        b.plan = [];
        const target = { ...enemy(b.road, 500, 0, 1), x: b.stand(0).x + 10, y: b.stand(0).y };
        b.mobs = [target];
        b.tick(1 / 30);
        return [1 - target.hp, b.earned, b.shield];
    };
    assert.deepEqual(strike(0), [66, 28, 0]);
    assert.deepEqual(strike(1), [72, 25, 0]);
    assert.deepEqual(strike(zhu), [66, 25, 200]);
    assert.deepEqual(strike(null), [66, 25, 0]);
});

const song = rules.adviserPool.indexOf('song-jiang');
function hit(b, slot = 0) {
    b.plan = [];
    const { x, y } = b.stand(slot);
    const target = { ...enemy(b.road, 500, 0, 1000), x: x + 20, y };
    b.mobs = [target];
    b.tick(1 / 30);
    return [1000 - target.hp, b.slots[slot].cd];
}

test('M4-11 Song follows effect, configured speed and pool order, rejects invalid rates and a sixth card', () => {
    const raw = structuredClone(beforeTwin);
    const a = raw.advisers[song];
    raw.adviserPool.unshift(...raw.adviserPool.splice(song, 1));
    for (const value of [0, -1, Infinity, NaN, '0.1']) {
        a.value = value;
        assert.throws(() => validate(raw), /军师/);
    }
    a.value = 0.25;
    const c = validate(raw);
    assert.equal(describe(c.advisers[0]), '全军攻速 +25%');
    const b = new Battle(c, 0, 0, () => 0);
    b.recruit();
    b.move(b.field, 0);
    b.start();
    assert.deepEqual(hit(b), [48, 0.96]);
    assert.equal(new Trial(b, 1).summary().adviserId, 'song-jiang');
    raw.advisers.push({ ...a, id: 'extra', name: '第六人' });
    raw.adviserPool.push('extra');
    assert.throws(() => validate(raw), /战斗数值/);
});

test('M4-11 trained Shi Jin joins alongside Lin, merges after start and retains Lu-Wu and Fury damage', () => {
    const c = battleRules(rules, {
        hall: 0,
        training: { 'shi-jin': 3 },
        swap: { incoming: 'shi-jin', outgoing: 'lin' },
    });
    const b = new Battle(c, 0, song);
    function place(id, slot) {
        b.rng = () => (c.recruitPool.indexOf(id) + 0.5) / c.recruitPool.length;
        assert.ok(b.recruit());
        return b.move(b.field, slot);
    }
    place('shi-jin', 0);
    place('lu', 1);
    place('wu-song', 2);
    b.slots[1].cd = b.slots[2].cd = 5;
    assert.ok(b.start());
    assert.equal(b.hasBond('lu-wu'), true);
    assert.equal(b.hasBond('lin-hua'), false);
    b.mode = 'choice';
    b.options = [c.buffPool.indexOf('fury')];
    assert.ok(b.choose(b.options[0]));
    b.mode = 'fight';
    assert.equal(place('shi-jin', 0), 'merge');
    assert.deepEqual(hit(b), [117, 0.4 / (1.1 + 0.05)]);
    assert.equal(c.heroes[5].damage, 38);
    assert.equal(rules.heroes.find((h) => h.heroId === 'shi-jin').damage, 32);
});

test('M4-11 Song changes cadence only, including with all bonds and a combat merge burst', () => {
    for (const [adviser, burst, damage, rate] of [
        [0, 210, 172, 1],
        [1, 230, 184, 1],
        [song, 210, 172, 1.1],
    ]) {
        const b = new Battle(battleRules(rules, { hall: 0, training: { lu: 3 } }), 0, adviser);
        b.coins = 600;
        for (const [i, id] of [...rules.recruitPool, 'lu'].entries()) {
            b.rng = () => (rules.recruitPool.indexOf(id) + 0.5) / 5;
            assert.ok(b.recruit());
            if (i < 5) b.move(b.field, i);
        }
        assert.ok(b.start());
        for (const g of rules.bonds)
            assert.equal(
                b.hasBond(g.id),
                g.members.every((id) => rules.recruitPool.includes(id)),
            );
        b.buffs = ['fury', 'burst'].map((id) => rules.buffPool.indexOf(id));
        const e = { ...enemy(b.road, 1, 0, 1000), ...b.stand(0) };
        b.mobs = [e];
        assert.equal(b.move(b.field, 0), 'merge');
        assert.equal(1000 - e.hp, burst);
        for (let i = 1; i < 5; i++) b.slots[i].cd = 5;
        // 54 trained attack × 2.2 for level two, plus both melee and area bonds and Fury.
        assert.deepEqual(hit(b), [damage, 1.2 / rate]);
    }
});

test('M4-11 old save, stage switch and defeat retry keep Song once and clear Rain; changing adviser restores speed', () => {
    const old = require('../docs/v13/m4-06/legacy.json').progress;
    const { app, tap, labels, data } = scene(structuredClone(old));
    app.home();
    app.render();
    tap([360, 1082]);
    tap(adviserPoint(song));
    tap(adviserPoint(song));
    for (const stage of [1, 5, 0]) tap(levelPoint(stage));
    assert.match(labels(), /全体好汉出手更快/);
    tap([360, 970]);
    const fire = (b) => {
        b.rng = () => 0.3;
        b.recruit();
        b.move(b.field, 0);
        b.start();
        return hit(b);
    };
    const b = app.b;
    b.buffs = [rules.buffPool.indexOf('rain')];
    assert.deepEqual(fire(b), [75, 1.15 / 1.25]);
    b.mobs = [enemy(b.road, b.road.length - 0.01, 4, 5000)];
    app.update(0.05);
    assert.equal(b.mode, 'loss');
    tap([360, 819]);
    assert.deepEqual([app.b.stage, app.b.adviser, app.b.buffs], [0, song, []]);
    assert.deepEqual(fire(app.b), [75, 1.15 / 1.1]);
    assert.deepEqual(app.profile, { ...old, unlocked: rules.campaign.slice(0, 7) });
    const [run] = JSON.parse(data.get('ls.trials.1'));
    assert.deepEqual(
        [run.adviserId, run.adviser, run.buffIds, run.retryReason],
        ['song-jiang', '宋江', ['rain'], '首领到门'],
    );
    tap([643, 35]);
    tap([360, 865]);
    tap([360, 1082]);
    tap(adviserPoint(1));
    tap([360, 970]);
    assert.deepEqual(fire(app.b), [82, 1.15]);
});

test('M4-11 attack speed and damage win different boss races with identical openings and buffs', () => {
    const traces = require('../tools/compare-advisers.cjs').bossTraces();
    for (const index of [0, 2]) {
        const [damage, speed] = traces.slice(index, index + 2);
        assert.equal(speed.row.opening, damage.row.opening);
        assert.equal(speed.row.buffs, damage.row.buffs);
        assert.ok(speed.hits.length > damage.hits.length);
    }
    assert.deepEqual(
        traces.map((t) => [t.row.bossKill, t.hits.at(-1).remaining, t.spread.result]),
        [
            [214.233, -12, 'win'],
            [null, 42, 'win'],
            [null, 57, 'win'],
            [235.3, -14, 'win'],
        ],
    );
});

test('M4-16 penetration is configured, capped per target and never changes shared armor', () => {
    const { beforeChapter: archive } = require('./fixtures.cjs');
    const raw = structuredClone(archive);
    const tang = raw.adviserPool.indexOf('tang-long');
    const a = raw.advisers[tang];
    for (const value of [0, -1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
        a.value = value;
        assert.throws(() => validate(raw), /军师/);
    }
    raw.adviserPool.reverse();
    a.value = 3;
    const c = validate(raw);
    assert.equal(describe(c.advisers[0]), '全军破甲 +3');
    function strike(config, index, kind, endless = false) {
        const b = new Battle(config, 0, index, () => 0, endless);
        b.recruit();
        b.move(b.field, 0);
        b.start();
        b.plan = [];
        const { x, y } = b.stand(0);
        const target = { ...enemy(b.road, 500, kind, 1000), x: x + 20, y };
        b.mobs = [target];
        b.tick(1 / 30);
        return 1000 - target.hp;
    }
    assert.equal(strike(c, 0, 1), 42);
    for (const [kind, { armor }] of archive.enemies.entries()) {
        for (const endless of [false, true]) {
            assert.equal(strike(archive, tang, kind, endless), 48 - Math.max(0, armor - 5));
            assert.equal(strike(archive, null, kind, endless), 48 - armor);
        }
    }
});
