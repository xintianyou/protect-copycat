const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, validate } = require('../temp/test/Battle.js');
const { maxSilver, upgrade } = require('../temp/test/Growth.js');
const { train } = require('../temp/test/Training.js');
const { initialProgress, read, save, settleBattle, questGains } = require('../temp/test/Progress.js');
const { claimQuest, ready, updateQuests } = require('../temp/test/Quests.js');
const { rules, enemy } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');

const defs = rules.quests;
const state = (progress, claimed = false) => ({ progress, claimed });
const fresh = () => initialProgress(rules.campaign);
const claim = (p, id) => claimQuest(p, defs, id);
const main = 'ls.progress.5';
function storage() {
    const data = new Map();
    const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
    return {
        data,
        load: () => read(store, rules.campaign, rules, defs),
        write: (p) => save(store, p, rules, defs),
    };
}

test('M3-03 validate task IDs, attainable targets, page capacity and whole silver rewards', () => {
    for (const change of [
        { questId: 'constructor' },
        { questId: 'repel' },
        { name: '' },
        { metric: 'missing' },
        { group: 'reward' },
        { target: 0 },
        { target: 1.5 },
        { silver: -2 },
        { silver: maxSilver + 1 },
        { silver: 1.1 },
        { metric: 'buildings', target: 4 },
        { metric: 'cleared', target: rules.campaign.length + 1 },
        { metric: 'biographies', target: rules.heroes.length + 1 },
    ]) {
        const config = structuredClone(rules);
        Object.assign(config.quests[0], change);
        assert.throws(() => validate(config), /quests/);
    }
    for (const quests of [null, [], [...defs, { ...defs[0], questId: 'fifth' }]]) {
        assert.throws(() => validate({ ...rules, quests }), /quests/);
    }
});

test('M3-03 a loss counts recruits, kills and merged runs once, not elapsed frames or retries', () => {
    const p = fresh();
    const b = new Battle(rules);
    Object.assign(b, { mode: 'fight', recruits: 6, kills: 31, firstMerge: 0 });
    settleBattle(p, b);
    assert.deepEqual(p.quests, {});
    b.mode = 'loss';
    settleBattle(p, b);
    settleBattle(p, b);
    assert.equal(p.silver, 0);
    assert.equal(p.cleared, 0);
    assert.deepEqual(p.quests, { muster: state(6), repel: state(31), combine: state(1) });
    assert.deepEqual(questGains(b), { muster: 6, repel: 31, combine: 1 });
    assert.equal(claim(p, 'muster'), false);
    const next = new Battle(rules);
    Object.assign(next, { mode: 'win', recruits: 8, kills: 72, firstMerge: 5, leaks: [1, 0, 0, 0, 0] });
    settleBattle(p, next);
    assert.deepEqual(questGains(next), { muster: 4, repel: 69, combine: 1, campaign: 1 });
    assert.equal(p.silver, 100);
    assert.equal(p.quests.flawless, undefined);
    assert.ok(claim(p, 'muster'));
    const replay = new Battle(rules);
    Object.assign(replay, { mode: 'win', recruits: 11, kills: 81, firstMerge: 0 });
    settleBattle(p, replay);
    assert.deepEqual(questGains(replay), { rematch: 1, flawless: 1 });
    assert.deepEqual(p.quests.muster, state(10, true));
    assert.equal(p.silver, 150);
    assert.equal(claim(p, 'muster'), false);
    assert.equal(claim(p, 'missing'), false);
});

test('M3-03 abandoning a fight after merging and scoring a kill only writes the trial', () => {
    const { app, b, tap, drag, data } = scene({ guided: true });
    const before = structuredClone(app.profile);
    for (let i = 0; i < 2; i++) {
        tap([196, 1214]);
        drag(b.field, 0);
    }
    tap([544, 1214]);
    b.plan = [];
    const weak = { ...enemy(b.road, 100, 0, 1), x: b.stand(0).x + 5, y: b.stand(0).y };
    b.mobs = [weak, enemy(b.road, 200, 1, 1000, 2)];
    app.update(0.05);
    assert.equal(b.kills, 1);
    assert.equal(b.firstMerge, 0);
    tap([643, 37]);
    tap([360, 865]);
    assert.equal(app.page, 'home');
    const trial = JSON.parse(data.get('ls.trials.1'))[0];
    assert.equal(trial.result, 'abandon');
    assert.deepEqual(trial.questGains, {});
    assert.deepEqual(app.profile, before);
});

test('M3-03 v4 primary and backup restore durable milestones only, without rewriting old data', () => {
    for (const suffix of ['', '.backup']) {
        const { data, load, write } = storage();
        const old = {
            version: 4,
            cleared: 3,
            unlocked: rules.campaign.slice(0, 3),
            training: { lin: 3, lu: 1 },
            hall: 2,
            treasury: 1,
            silver: 63,
            sound: false,
            guided: true,
            mergeGuide: 'merged',
        };
        const key = 'ls.progress.4' + suffix;
        const text = JSON.stringify({ ...old, quests: { rematch: state(1, true) }, kills: 999 });
        data.set('ls.progress.4', '?');
        data.set(key, text);
        data.set('ls.trials.1', JSON.stringify([{ kills: 100, recruits: 30, result: 'win', leaks: [0] }]));
        const p = load();
        assert.deepEqual(p, {
            ...old,
            unlocked: rules.campaign.slice(0, 4),
            version: 5,
            quests: { village: state(2), brothers: state(2), campaign: state(3) },
        });
        assert.equal(data.has(main), false);
        assert.ok(claim(p, 'campaign'));
        assert.ok(write(p));
        assert.equal(data.get(key), text);
        assert.deepEqual(load(), p);
        data.set(main, '?');
        const recovered = load();
        assert.deepEqual(recovered, p);
        assert.equal(recovered.silver, 143);
        assert.equal(claim(recovered, 'campaign'), false);
    }
});

test('M3-03 invalid claim flags, excessive counters, unknown IDs or nested data fall back to backup', () => {
    const { data, load, write } = storage();
    const p = fresh();
    p.quests = { repel: state(11), muster: state(10, true) };
    assert.ok(write(p));
    for (const quests of [
        null,
        [],
        undefined,
        { muster: null },
        { muster: state(-1) },
        { muster: state(2.5) },
        { muster: state(11) },
        { repel: state(1, true) },
        { repel: state(100, 1) },
        { other: state(5) },
        { muster: { ...state(1), coins: 90 } },
    ]) {
        const bad = { ...p, quests };
        assert.equal(write(bad), false);
        data.set(main, JSON.stringify(bad));
        assert.deepEqual(load(), p);
    }
    data.delete(main + '.backup');
    assert.equal(load(), null);
});

test('M3-03 both buildings and two different biographies count once even after upgrades and reorder', () => {
    const p = { ...fresh(), silver: 1400 };
    for (const id of ['hall', 'hall', 'treasury']) {
        assert.ok(upgrade(p, rules.village, id));
        updateQuests(p, defs);
        assert.deepEqual(p.quests.village, state(id === 'hall' ? 1 : 2));
    }
    for (const [heroId, level] of [
        ['lin', 0],
        ['lin', 1],
        ['hua', 0],
    ]) {
        assert.ok(train(p, rules, { heroId, level, cost: rules.trainingCosts[level] }));
        updateQuests(p, defs);
        assert.deepEqual(p.quests.brothers, state(heroId === 'lin' ? 1 : 2));
    }
    const reversed = validate({ ...rules, quests: defs.slice().reverse() });
    assert.ok(claimQuest(p, reversed.quests, 'village'));
    assert.equal(claim(p, 'village'), false);
    assert.deepEqual(p.quests.brothers, state(2));
    assert.ok(claim(p, 'brothers'));
    assert.equal(p.silver, 880);
});

test('M3-03 full balance holds the entire reward until there is room', () => {
    const p = fresh();
    p.quests.repel = state(100);
    p.silver = maxSilver - 29;
    assert.equal(claim(p, 'repel'), false);
    assert.ok(
        ready(
            p,
            defs.find((q) => q.questId === 'repel'),
        ),
    );
    assert.equal(p.silver, maxSilver - 29);
    p.silver--;
    assert.ok(claim(p, 'repel'));
    assert.equal(p.silver, maxSilver);
    p.silver -= 100;
    assert.equal(claim(p, 'repel'), false);
});

test('M3-03 hide cancels touch, failed save and repeated taps cannot issue a second award', () => {
    const { app, tap, touch, labels, data, events } = scene({ guided: true, quests: { muster: state(10) } });
    app.home();
    app.render();
    tap([227, 1155]);
    const button = [547, 408];
    touch('down', button);
    events.hide();
    events.show();
    touch('up', button);
    assert.equal(app.profile.silver, 0);
    const set = data.set;
    data.set = () => {
        throw Error('quota');
    };
    tap(button);
    tap(button);
    assert.match(labels(), /保存失败/);
    assert.deepEqual(app.profile.quests.muster, state(10, true));
    assert.equal(app.profile.silver, 20);
    data.set = set;
    tap([360, 57]);
    tap(button);
    assert.doesNotMatch(labels(), /保存失败/);
    assert.deepEqual(JSON.parse(data.get(main)), app.profile);
    assert.equal(data.get(main), data.get(main + '.backup'));
    assert.equal(app.profile.silver, 20);
});

test('JYT-04 v5 muster resumes after permanent recruitment and counts paid and free summons only once', () => {
    const { data, load, write } = storage();
    const legacy = { ...fresh(), silver: 50, quests: { muster: state(8) } };
    data.set(main, JSON.stringify(legacy));
    const history = JSON.stringify([{ result: 'win', recruits: 8, freeRecruits: 1 }]);
    data.set('ls.trials.1', history);
    const p = load();
    assert.ok(train(p, rules, { heroId: 'shi-jin', cost: 50, level: 0 }));
    updateQuests(p, defs);
    assert.deepEqual(p.quests.muster, state(8));
    const b = new Battle(rules);
    assert.ok(b.recruit());
    b.buffs.push(rules.buffPool.indexOf('rally'));
    assert.ok(b.recruit());
    assert.deepEqual([b.recruits, b.freeRecruits, b.coins], [2, 1, 400]);
    b.mode = 'loss';
    settleBattle(p, b);
    assert.equal(questGains(b).muster, 2);
    assert.ok(claim(p, 'muster'));
    assert.ok(write(p));
    data.set(main, '{');
    const restored = load();
    assert.deepEqual(restored.quests.muster, state(10, true));
    assert.equal(claim(restored, 'muster'), false);
    assert.equal(restored.silver, 20);
    assert.equal(data.get('ls.trials.1'), history);
});
