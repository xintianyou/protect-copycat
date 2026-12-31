const test = require('node:test');
const assert = require('node:assert/strict');
const { rules, beforeFork } = require('./fixtures.cjs');
const { Battle } = require('../temp/test/Battle.js');
const {
    read,
    save,
    settleBattle,
    victoryReceipt,
    questGains,
    battleRules,
} = require('../temp/test/Progress.js');
const { claimQuest } = require('../temp/test/Quests.js');

const previous = ['liangshan', 'birthday-gifts', 'zhu-manor'];
const main = 'ls.progress.5';
function storage(old) {
    const data = new Map([[main, JSON.stringify(old)]]);
    const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
    return {
        data,
        load: () => read(store, rules.campaign, rules, rules.quests),
        write: (p) => save(store, p, rules, rules.quests),
    };
}

test('M4-01 the fourth stage changes the ridge layout and waves without changing the original route', () => {
    assert.deepEqual(rules.campaign.slice(0, 4), [...previous, 'chained-cavalry']);
    const second = new Battle(rules, 1);
    const fourth = new Battle(beforeFork, 3);
    assert.equal(fourth.level.requires, 'zhu-manor');
    assert.equal(fourth.level.mapId, 'yellow-ridge');
    assert.deepEqual(fourth.fieldMap.map, second.fieldMap.map);
    assert.deepEqual(
        fourth.fieldMap.slots,
        second.fieldMap.slots.filter((p) => p.slotId !== 'east-ledge'),
    );
    assert.equal(fourth.field, 12);
    assert.equal(fourth.slots.length, 17);
    assert.equal(fourth.level.waves.length, 12);
    assert.deepEqual(
        fourth.level.waves.reduce((a, w) => w.map((n, i) => n + a[i])),
        [70, 51, 88, 10, 1],
    );
});

test('M4-01 incomplete v5 saves cannot unlock or settle a fourth-stage win, including after reload', () => {
    for (const cleared of [0, 1, 2]) {
        const old = {
            version: 5,
            cleared,
            unlocked: previous.slice(0, cleared + 1),
            quests: {
                village: { progress: 1, claimed: false },
                brothers: { progress: 1, claimed: false },
                ...(cleared ? { campaign: { progress: cleared, claimed: false } } : {}),
            },
            sound: true,
            hall: 1,
            treasury: 0,
            training: { lin: 2 },
            silver: 37,
        };
        const { load, write, data } = storage(old);
        const p = load();
        assert.deepEqual(p, old);
        const b = new Battle(rules, 3);
        b.mode = 'win';
        settleBattle(p, b);
        assert.equal(victoryReceipt(b), undefined);
        assert.ok(write(p));
        assert.deepEqual(load(), old);
        data.set(main, JSON.stringify({ ...old, unlocked: rules.campaign }));
        assert.deepEqual(load(), old);
        data.delete(main + '.backup');
        assert.equal(load(), null);
    }
});

test('M4-01 an unclaimed three-stage achievement stays ready at 3/3 and pays only once', () => {
    const old = structuredClone(require('../docs/v13/m3-04/fresh.json').progress);
    old.quests.campaign.claimed = false;
    const { load, write } = storage(old);
    const p = load();
    const b = new Battle(rules, 3);
    b.mode = 'win';
    settleBattle(p, b);
    assert.deepEqual(p.quests.campaign, { progress: 3, claimed: false });
    assert.equal(p.silver, old.silver + 250);
    assert.ok(claimQuest(p, rules.quests, 'campaign'));
    assert.ok(write(p));
    const reloaded = load();
    assert.equal(claimQuest(reloaded, rules.quests, 'campaign'), false);
    assert.equal(reloaded.silver, old.silver + 250 + 80);
});

for (const [task, source, stage, firstPay, replayPay, previousPay] of [
    ['M4-01', 'm3-04', 3, 250, 75, 60],
    ['M4-02', 'm4-01', 4, 300, 90, 75],
    ['M4-03', 'm4-02', 5, 350, 105, 90],
])
    for (const name of ['fresh', 'legacy']) {
        test(
            task +
                ' ' +
                source +
                ' ' +
                name +
                ' retains all eight claims, upgrades and battle bonuses through replay and recovery',
            () => {
                const old = require('../docs/v13/' + source + '/' + name + '.json').progress;
                assert.deepEqual(old.unlocked, rules.campaign.slice(0, stage));
                const { load, write, data } = storage(old);
                const p = load();
                const expected = { ...structuredClone(old), unlocked: rules.campaign.slice(0, stage + 1) };
                assert.deepEqual(p, expected);
                assert.equal(data.get(main), JSON.stringify(old));
                assert.equal(data.size, 1);
                for (const [played, mode, base] of [
                    [stage, 'loss', 0],
                    [stage, 'win', firstPay],
                    [stage, 'win', replayPay],
                    [stage - 1, 'win', previousPay],
                ]) {
                    const b = new Battle(battleRules(rules, p), played);
                    assert.equal(b.gate, name === 'fresh' ? 1050 : 1100);
                    assert.equal(
                        b.c.heroes.find((h) => h.heroId === 'lin').damage,
                        name === 'fresh' ? 69 : 75,
                    );
                    b.mode = mode;
                    settleBattle(p, b);
                    settleBattle(p, b);
                    if (mode === 'win') {
                        const first = base === firstPay,
                            bonus = first ? 0 : old.treasury * 10;
                        assert.deepEqual(victoryReceipt(b), { first, base, bonus, amount: base + bonus });
                        expected.silver += base + bonus;
                        expected.cleared = stage + 1;
                        expected.unlocked = rules.campaign.slice(0, stage + 2);
                    } else assert.equal(victoryReceipt(b), undefined);
                    assert.deepEqual(questGains(b), {});
                    for (const q of rules.quests) assert.equal(claimQuest(p, rules.quests, q.questId), false);
                    assert.deepEqual(p, expected);
                    assert.ok(write(p));
                    assert.equal(data.get(main), data.get(main + '.backup'));
                    assert.deepEqual(load(), expected);
                    data.set(main, '{');
                    assert.deepEqual(load(), expected);
                }
            },
        );
    }
