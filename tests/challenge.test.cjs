const test = require('node:test');
const assert = require('node:assert/strict');
const { rules } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const { phase, claimChallenge, finishChallenge, validateQuests } = require('../temp/test/Quests.js');
const { initialProgress, read, save } = require('../temp/test/Progress.js');
const { maxSilver } = require('../temp/test/Growth.js');
const c = rules.challenge,
    start = Date.parse(c.start),
    end = Date.parse(c.end);
const cleared = { endless: true, mode: 'break', wave: c.waves };
test('M5-04 optional config rejects malformed dates, IDs, targets and awards', () => {
    validateQuests({ ...rules, challenge: undefined });
    for (const change of [
        { start: c.end },
        { end: '2027-02-29T00:00:00+08:00' },
        { start: '2026-12-27' },
        { id: 'constructor' },
        { name: '' },
        { silver: maxSilver + 1 },
        { silver: 0 },
        { waves: 0 },
        { waves: 1.5 },
    ]) {
        assert.throws(() => validateQuests({ ...rules, challenge: { ...c, ...change } }), /challenge/);
    }
});
test('M5-04 only cleared waves count, including the upgrade boundary and exact deadline', () => {
    const p = initialProgress(rules.campaign);
    assert.deepEqual(
        [start - 1, start, end - 1, end].map((t) => phase(c, t)),
        ['未开放', '进行中', '进行中', '已结束'],
    );
    for (const t of [start - 1, end]) assert.equal(finishChallenge(p, c, cleared, t), false);
    for (const change of [{ mode: 'loss' }, { endless: false }, { wave: c.waves - 1 }, { mode: 'fight' }])
        assert.equal(finishChallenge(p, c, { ...cleared, ...change }, start), false);
    assert.equal(claimChallenge(p, c, start), false);
    assert.ok(finishChallenge(p, c, { ...cleared, mode: 'choice', wave: c.waves - 1 }, start));
    assert.equal(claimChallenge(p, c, end), false);
    assert.equal(p.silver, 0);
});
test('M5-04 old save, cap, double tap, restart, backup, rotation and return to an old ID', () => {
    const data = new Map(),
        store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
    const restart = () => read(store, rules.campaign, rules, rules.quests);
    const p = initialProgress(rules.campaign);
    p.endlessBest = 100;
    p.silver = maxSilver;
    assert.ok(save(store, p));
    assert.equal(claimChallenge(restart(), c, start), false);
    assert.ok(finishChallenge(p, c, cleared, start));
    assert.equal(claimChallenge(p, c, start), false);
    p.silver = 80;
    assert.ok(save(store, p));
    const next = restart();
    assert.ok(claimChallenge(next, c, end - 1));
    assert.equal(claimChallenge(next, c, end - 1), false);
    assert.ok(save(store, next));
    data.set('ls.progress.5', '{');
    const restored = restart();
    assert.equal(restored.silver, 80 + c.silver);
    assert.equal(claimChallenge(restored, c, end - 1), false);
    assert.ok(finishChallenge(restored, { ...c, id: 'other' }, cleared, start));
    assert.equal(finishChallenge(restored, c, cleared, start), false);
    assert.equal(save(store, { ...restored, challenges: { bad: 1 } }), false);
});
test('M5-04 live phase changes disable stale entry and claim actions without a scene reload', (t) => {
    let now = start - 1;
    t.mock.method(Date, 'now', () => now);
    const { app, tap, labels } = scene({ guided: true, silver: 10 });
    app.home();
    app.render();
    tap([65, 469]);
    tap([360, 825]);
    assert.equal(app.page, 'event');
    now = start;
    app.update(0.1);
    assert.match(labels(), /通关第一章后可参加挑战/);
    tap([360, 825]);
    assert.equal(app.page, 'event');
    app.profile.cleared = 6;
    app.render();
    assert.match(labels(), /参加挑战/);
    now = end;
    tap([360, 825]);
    assert.equal(app.page, 'event');
    now = start;
    app.profile.challenges = { [c.id]: 'ready' };
    app.render();
    assert.match(labels(), /领取 30 两/);
    now = end;
    tap([360, 825]);
    app.update(0.1);
    assert.match(labels(), /奖励已过期/);
    assert.equal(app.profile.silver, 10);
});

test('M5-05 adjacent manual events isolate claims and preserve lifetime settlement and growth', () => {
    const { Battle } = require('../temp/test/Battle.js');
    const { settleBattle } = require('../temp/test/Progress.js');
    const legacy = require('../docs/v13/m4-06/legacy.json').progress;
    const next = { ...c, id: 'next-week', start: c.end, end: '2027-01-10T00:00:00+08:00' };
    validateQuests({ ...rules, challenge: next });
    for (const claimed of [false, true]) {
        const data = new Map();
        const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
        const restart = (p) => {
            assert.ok(save(store, p));
            return read(store, rules.campaign, rules, rules.quests);
        };
        const p = restart({ ...legacy, endlessBest: 9 });
        const run = new Battle(rules, 0, 0, Math.random, true);
        Object.assign(run, cleared);
        assert.ok(finishChallenge(p, c, run, end - 1));
        if (claimed) assert.ok(claimChallenge(p, c, end - 1));
        assert.equal(claimChallenge(p, c, end), false);
        assert.equal(claimChallenge(p, next, end), false);
        run.mode = 'loss';
        run.wave = 10;
        settleBattle(p, run);
        const q = restart(p);
        const expected = {
            ...legacy,
            unlocked: rules.campaign.slice(0, 7),
            endlessBest: 10,
            silver: legacy.silver + 10 + (claimed ? c.silver : 0),
            challenges: { [c.id]: claimed ? 'claimed' : 'ready' },
        };
        assert.deepEqual(q, expected);
        assert.ok(finishChallenge(q, next, cleared, end));
        assert.ok(claimChallenge(q, next, end));
        const saved = restart(q);
        assert.equal(claimChallenge(saved, next, end), false);
        assert.deepEqual(saved, {
            ...expected,
            silver: expected.silver + next.silver,
            challenges: { ...expected.challenges, [next.id]: 'claimed' },
        });
    }
});

test('PROD-03.4 challenge keeps the reward pending until the whole amount fits', (t) => {
    let now = start - 1;
    t.mock.method(Date, 'now', () => now);
    const { app, tap, labels } = scene({ guided: true, silver: maxSilver - 3 });
    app.profile.challenges = { [c.id]: 'ready' };
    app.home();
    app.render();
    tap([65, 469]);
    assert.doesNotMatch(labels(), /已过期/);
    now = start;
    app.update(0.1);
    assert.match(labels(), /请先花费至少 27 两/);
    tap([360, 825]);
    assert.equal(app.profile.challenges[c.id], 'ready');
    app.profile.silver = maxSilver - c.silver;
    app.render();
    tap([360, 825]);
    assert.equal(app.profile.silver, maxSilver);
    assert.equal(app.profile.challenges[c.id], 'claimed');
});
