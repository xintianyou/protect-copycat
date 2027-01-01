const test = require('node:test');
const assert = require('node:assert/strict');
const { rules } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const { ownsHero, train } = require('../temp/test/Training.js');
const { read, save, initialProgress, battleRules } = require('../temp/test/Progress.js');

const owned = (p) => rules.heroes.filter((h) => ownsHero(h, p.training)).map((h) => h.heroId);
const key = 'ls.progress.5';

test('JYT-01 five starters have their stories before training, with no wallet, stats or quest changes', () => {
    const { app, tap, labels, data } = scene();
    app.home();
    app.render();
    assert.match(labels(), /聚义堂/);
    const before = structuredClone(app.profile);
    const original = data.get(key);
    assert.deepEqual(owned(before), ['lu', 'lin', 'wu-song', 'hua', 'li']);
    tap([496, 1155]);
    assert.match(labels(), /聚义堂 已拥有 5 \/ 7/);
    assert.equal(labels().match(/培养 0 级/g)?.length, 5);
    assert.match(labels(), /史进.*招募需50两银子.*秦明.*招募需50两银子/);
    for (const [i, h] of rules.heroes.entries()) {
        tap([360, 287 + 116 * i]);
        assert.equal(labels().includes(h.training.story), i < 5);
        if (i < 5) assert.match(labels(), /已拥有.*培养 0.*培养升至 1 级/);
        else assert.match(labels(), /未招募.*永久招募需 50 两银子，还差 50 两/);
        tap([360, 975]);
        tap([485, 745]);
        assert.equal(app.pendingTraining, undefined);
        tap([360, 1096]);
    }
    assert.deepEqual(app.profile, before);
    assert.equal(data.get(key), original);
    assert.deepEqual(battleRules(rules, before).recruitPool, owned(before));
});

test('JYT-01 cancelling, hiding, replaying a stale confirmation and double touch cannot buy twice or spend on training', () => {
    const { app, tap, touch, events, labels, data } = scene({ silver: 300 });
    app.home();
    app.render();
    tap([496, 1155]);
    tap([360, 867]);
    const buy = [360, 975],
        yes = [485, 745];
    tap(buy);
    assert.match(labels(), /史进.*永久招募.*直接获得培养 1 级.*确认招募/);
    const stale = app.hits.find((hit) => hit.x === 485).run;
    tap([235, 745]);
    tap(buy);
    events.hide();
    events.show();
    tap(yes);
    assert.equal(app.profile.silver, 300);
    assert.deepEqual(app.profile.training, {});
    tap([360, 1096]);
    tap([360, 983]);
    tap(buy);
    stale();
    assert.equal(app.profile.silver, 300);
    touch('down', yes, 1);
    touch('down', yes, 2);
    touch('up', yes, 1);
    touch('up', yes, 2);
    tap(yes);
    assert.match(labels(), /已拥有.*培养升至 2 级.*200 两/);
    assert.doesNotMatch(labels(), /永久招募/);
    assert.deepEqual(app.profile.training, { 'qin-ming': 1 });
    assert.equal(app.profile.silver, 250);
    assert.equal(app.profile.quests.brothers.progress, 1);
    assert.equal(data.get(key), data.get(key + '.backup'));
    tap(buy);
    assert.match(labels(), /确认培养/);
    tap(yes);
    assert.equal(app.profile.silver, 50);
    assert.equal(app.profile.training['qin-ming'], 2);
    assert.equal(app.profile.quests.brothers.progress, 1);
});

test('JYT-01 old ranks imply ownership from either save, including swapped lineups and extended chapters', () => {
    const old = require('../docs/v13/m4-11/lineup-fresh.json').selected;
    const recruit = { heroId: 'qin-ming', level: 0, cost: 50 };
    for (const version of [4, 5])
        for (const suffix of ['', '.backup']) {
            const data = new Map();
            const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
            const load = () => read(store, rules.campaign, rules, rules.quests);
            const id = 'ls.progress.' + version;
            data.set(id, '{');
            data.set(id + suffix, JSON.stringify({ ...old, version }));
            if (version === 5)
                data.set(key + '.chapters' + suffix, JSON.stringify(rules.campaign.slice(0, 10)));
            const p = load();
            assert.deepEqual(owned(p), [...rules.recruitPool, 'shi-jin']);
            assert.deepEqual(p.training, old.training);
            assert.equal(p.silver, old.silver);
            assert.equal(p.cleared, version === 5 ? 10 : 6);
            assert.deepEqual(p.swap, version === 5 ? old.swap : undefined);
            const before = structuredClone(p);
            assert.equal(train(p, rules, { ...recruit, heroId: 'shi-jin' }), false);
            assert.deepEqual(p, before);
            assert.equal(train(p, rules, recruit), true);
            assert.equal(save(store, p, rules, rules.quests), true);
            data.set(key, '{');
            const restored = load();
            assert.deepEqual(restored, {
                ...before,
                training: { ...old.training, 'qin-ming': 1 },
                silver: old.silver - 50,
            });
            assert.equal(owned(restored).length, 7);
            assert.equal(train(restored, rules, recruit), false);
            assert.deepEqual(restored, p);
            assert.deepEqual(battleRules(rules, restored).recruitPool, owned(restored));
        }
});

test('JYT-01 recruitment uses the configured first price and leaves exactly zero on an exact balance', () => {
    const c = { ...rules, trainingCosts: [65, 125, 180] };
    const p = { ...initialProgress(c.campaign), silver: 65 };
    const offer = { heroId: 'shi-jin', level: 0, cost: 65 };
    assert.equal(train(p, c, { ...offer, cost: 50 }), false);
    assert.ok(train(p, c, offer));
    assert.equal(p.silver, 0);
    assert.equal(p.training['shi-jin'], 1);
    assert.equal(train(p, c, { heroId: 'qin-ming', level: 0, cost: 65 }), false);
});
