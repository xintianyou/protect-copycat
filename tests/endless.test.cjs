const assert = require('node:assert/strict');
const test = require('node:test');
const { rules } = require('./fixtures.cjs');
const { play } = require('../tools/compare-balance.cjs');
const { scene } = require('./scene.cjs');

test('M5-01 forecasts match spawned units through wave 21 and both bosses can die without victory', () => {
    const rows = [],
        choices = [];
    const row = play(rules, 0, 0, 'fill-entry', 1, {
        endless: true,
        observe(b) {
            const spawn = b.spawn;
            b.spawn = function (s) {
                const i = this.wave;
                if (!rows[i]) rows.push({ wave: i + 1, forecast: this.forecast, actual: [0, 0, 0, 0, 0] });
                spawn.call(this, s);
                const mob = this.mobs.at(-1);
                rows[i].actual[mob.kind]++;
                if (!mob.kind) rows[i].soldierHP = mob.max;
            };
        },
        onChoice(b) {
            choices.push([b.wave + 1, b.forecast]);
        },
    });
    assert.equal(row.result, 'loss');
    assert.ok(rows.length > 21);
    for (const [i, preview] of choices) assert.deepEqual(rows[i].forecast, preview);
    for (const { wave: n, actual, forecast, soldierHP } of rows.slice(0, -1)) {
        assert.equal(actual[3], Number(n % 5 === 0));
        assert.equal(actual[4], Number(n % 10 === 0));
        assert.equal(forecast.boss, !!actual[4]);
        assert.equal(
            forecast.enemies,
            actual
                .slice(0, 4)
                .map((v, i) => (v ? rules.enemies[i].name : ''))
                .filter(Boolean)
                .join('、'),
        );
        if (n > 1) assert.ok(soldierHP > rows[n - 2].soldierHP);
    }
    console.log(
        'M5-01',
        JSON.stringify({
            seed: row.seed,
            loss: rows.length,
            kills: row.kills,
            seconds: row.seconds,
            trace: rows.slice(0, 21),
        }),
    );
});

test('M5-01 home, pause, loss, retry and exit respect the first chapter gate and preserve progress', () => {
    for (let cleared = 0; cleared <= 6; cleared++) {
        const { app, tap, drag } = scene({ cleared, guided: true, silver: 130, mergeGuide: 'pending' });
        app.home();
        app.render();
        const profile = structuredClone(app.profile);
        app.stage = Math.min(cleared, 5);
        tap([609, 913]);
        app.render();
        if (cleared < 6) {
            assert.equal(app.page, 'home');
            assert.match(app.p.labels.join(' '), /无限试炼尚未解锁.*通关第一章.*前往闯关/);
            tap([360, 1082]);
            assert.equal(app.page, 'home');
            tap([206, 751]);
            app.render();
            assert.doesNotMatch(app.p.labels.join(' '), /前往闯关/);
            app.stage = 0;
            tap([609, 913]);
            app.render();
            tap([472, 751]);
            app.render();
            assert.equal(app.page, 'levels');
            assert.equal(app.stage, cleared);
            assert.equal(app.trialPrompt, false);
            assert.doesNotMatch(app.p.labels.join(' '), /首通奖/);
            assert.deepEqual(app.profile, profile);
            continue;
        }
        assert.equal(app.page, 'endlessPrep');
        tap([360, 900]);
        app.render();
        const b = app.b;
        assert.ok(b.endless);
        assert.equal(app.learningMerge, false);
        tap([196, 1214]);
        drag(b.field, 0);
        tap([544, 1214]);
        assert.equal(b.mode, 'fight');
        tap([643, 32]);
        app.update(0.2);
        assert.equal(b.elapsed, 0);
        tap([360, 865]);
        tap([360, 865]);
        app.update(0.2);
        assert.equal(app.page, 'battle');
        assert.equal(app.b, b);
        assert.equal(b.elapsed, 0);
        tap([235, 715]);
        assert.ok(b.paused);
        tap([360, 742]);
        assert.equal(b.paused, false);
        for (let i = 0; i < 10000 && !b.over; i++) {
            if (b.mode === 'choice') tap([360, 548]);
            app.update(0.25);
        }
        assert.equal(b.mode, 'loss');
        tap([360, 819]);
        app.render();
        assert.notEqual(app.b, b);
        assert.deepEqual(
            [app.b.endless, app.b.wave, app.b.mode, app.b.recruits, app.b.buffs.length],
            [true, 0, 'ready', 0, 0],
        );
        tap([643, 32]);
        tap([360, 865]);
        assert.equal(app.page, 'battle');
        tap([485, 715]);
        app.render();
        assert.equal(app.page, 'home');
        assert.ok(b.wave > 0);
        assert.deepEqual(app.profile, {
            ...profile,
            endlessBest: b.wave,
            silver: profile.silver + 5 * (Math.floor(b.wave / 5) + Math.floor(b.wave / 10)),
        });
        tap([360, 1082]);
        app.render();
        tap([360, 970]);
        assert.equal(app.b.endless, false);
        assert.equal(app.b.level.levelId, rules.campaign[Math.min(cleared, 5)]);
    }
});

const { Battle } = require('../temp/test/Battle.js');
const { maxSilver, rewardFor } = require('../temp/test/Growth.js');
const {
    initialProgress,
    read,
    save,
    settleBattle,
    endlessReceipt,
    nextMilestone,
} = require('../temp/test/Progress.js');

function loss(p, wave) {
    const b = new Battle(rules, 0, 0, Math.random, true);
    b.wave = wave;
    b.mode = 'loss';
    settleBattle(p, b);
    settleBattle(p, b);
    return endlessReceipt(b);
}

test('M5-02 old save, tie, lower score, new records and skipped milestones across restarts', () => {
    const original = require('../docs/v13/m4-06/legacy.json').progress;
    const data = new Map([['ls.progress.5', JSON.stringify(original)]]);
    const store = { getItem: (key) => data.get(key), setItem: (key, v) => data.set(key, v) };
    const load = () => read(store, rules.campaign, rules, rules.quests);
    let p = load();
    assert.deepEqual(p, { ...original, unlocked: rules.campaign.slice(0, 7) });
    const ledger = [];
    let previous = 0,
        balance = p.silver;
    for (const [wave, best, amount, next, award] of [
        [5, 5, 5, 10, 10],
        [5, 5, 0, 10, 10],
        [4, 5, 0, 10, 10],
        [9, 9, 0, 10, 10],
        [10, 10, 10, 15, 5],
        [25, 25, 20, 30, 10],
    ]) {
        const row = loss(p, wave);
        balance += amount;
        assert.deepEqual(row, { defended: wave, previous, best, base: amount, amount, balance });
        ledger.push(row);
        assert.deepEqual(nextMilestone(best), { wave: next, amount: award });
        assert.ok(save(store, p, rules, rules.quests));
        assert.equal(data.get('ls.progress.5'), data.get('ls.progress.5.backup'));
        p = load();
        assert.deepEqual(p, {
            ...original,
            unlocked: rules.campaign.slice(0, 7),
            endlessBest: best,
            silver: balance,
        });
        previous = best;
    }
    data.set('ls.progress.5', '{');
    assert.deepEqual(load(), p);
    console.log('M5-02', JSON.stringify(ledger));
});

test('M5-02 wave one loss, full wallet, no retroactive credit and campaign first victory', () => {
    const p = initialProgress(rules.campaign);
    assert.equal(loss(p, 0).amount, 0);
    assert.deepEqual(p, initialProgress(rules.campaign));
    p.silver = maxSilver - 2;
    assert.deepEqual(loss(p, 10), {
        defended: 10,
        previous: 0,
        best: 10,
        base: 15,
        amount: 2,
        balance: maxSilver,
    });
    assert.equal(loss(p, 15).amount, 0);
    p.silver = 0;
    assert.equal(loss(p, 15).amount, 0);
    const main = new Battle(rules);
    const first = rewardFor(rules, p, 0);
    assert.equal(first.first, true);
    main.mode = 'win';
    settleBattle(p, main);
    assert.deepEqual([p.silver, p.cleared, p.endlessBest], [first.amount, 1, 15]);
});

test('M5-02 invalid optional records preserve old wallets and cannot be saved', () => {
    for (const endlessBest of [-1, 1.2, null, '5', Number.MAX_SAFE_INTEGER + 1]) {
        const clean = { ...initialProgress(rules.campaign), silver: 55 };
        const broken = { ...clean, endlessBest };
        const s = { getItem: () => JSON.stringify(broken), setItem: () => assert.fail() };
        assert.deepEqual(read(s, rules.campaign), clean);
        assert.equal(save(s, broken), false);
    }
});

test('M5-03 keeps early HP and separates boss growth from other enemies after wave 20', () => {
    const { Battle } = require('../temp/test/Battle.js');
    const b = new Battle(rules, 0, 0, Math.random, true);
    for (const [wave, expected] of [
        [10, [150, 449, 179, 972, 4485]],
        [20, [205, 614, 245, 1329, 6135]],
        [30, [1260, 3778, 1511, 8187, 15285]],
        [60, [16425, 49274, 19709, 106759, 132735]],
    ]) {
        b.wave = wave - 1;
        expected.forEach((hp, kind) => {
            b.spawn({ kind });
            assert.equal(b.mobs.at(-1).max, hp);
        });
    }
});

test('M5-03 counts only runs reaching each boss and uses elapsed minutes for both reward rates', () => {
    const { summarize } = require('../tools/compare-endless.cjs');
    const s = summarize(
        [9, 10, 20].map((wave, i) => ({
            wave,
            seconds: 60 * (i + 1),
            silver: [5, 5, 20][i],
            increment: [5, 0, 15][i],
        })),
    );
    assert.deepEqual(s.bosses[10], { reached: 2, lost: 1, rate: 0.5 });
    assert.deepEqual(s.bosses[20], { reached: 1, lost: 1, rate: 1 });
    assert.equal(s.firstSilverPerMinute, 5);
    assert.equal(s.seriesSilverPerMinute, 3.3333);
});

test('M5-01.1 无尽军师独立选择，按 ID 恢复，取消不覆盖出战记录', () => {
    const open = ({ app, tap }) => {
        app.home();
        app.render();
        tap([609, 913]);
        app.render();
        assert.equal(app.page, 'endlessPrep');
    };
    const ui = scene({ cleared: 6, guided: true });
    const { app, tap, labels } = ui;
    app.adviser = 2;
    open(ui);
    assert.match(labels(), /随行军师 · 吴用/);
    for (const [i, adviser] of rules.advisers.entries()) {
        tap([162 + 132 * i, 716]);
        app.render();
        assert.ok(labels().includes('随行军师 · ' + adviser.name));
        tap([360, 900]);
        assert.equal(app.b.adviser, i);
        assert.ok(app.b.endless);
        app.newGame();
        assert.equal(app.b.adviser, i);
        assert.equal(app.adviser, 2);
        open(ui);
        assert.equal(app.endlessAdviser, i);
    }
    tap([162, 716]);
    tap([360, 1011]);
    assert.equal(app.page, 'home');
    const fresh = scene({ cleared: 6, guided: true });
    for (const [key, value] of ui.data) fresh.data.set(key, value);
    open(fresh);
    assert.match(fresh.labels(), /随行军师 · 宋江/);
    fresh.app.store.setItem('ls.endless.adviser', 'removed');
    open(fresh);
    assert.equal(fresh.app.endlessAdviser, 0);
});

test('M5-01 endless panel and adviser row stay centred with asymmetric insets', () => {
    for (const [width, height, top, bottom] of [
        [320, 568, 0, 0],
        [390, 844, 75, 34],
    ]) {
        const { app } = scene({ cleared: 6, guided: true }, rules, { width, height }, { top, bottom });
        app.prepareEndless();
        const art = {};
        app.p.art = (name, x, y, w, h) => (art[name] = { y, h });
        app.render();
        const board = art['ui-campaign'];
        const button = art['ui-dragon'];
        assert.ok(Math.abs(height - app.offset.y + board.y * app.scale - height / 2) < 1);
        const y = (prefix) => app.p.textPositions.find(({ s }) => s.startsWith(prefix)).y;
        const above = y('随行军师') - 27 / 2 - (y('守住寨门') + 26 / 2);
        const below = button.y - button.h / 2 - (y('吴用') + 29 + 51);
        assert.ok(Math.abs(above - below) < 5, JSON.stringify({ above, below }));
    }
});

test('RANK-01 endless receipt stops timing at the last defended wave', () => {
    const b = new Battle(rules, 0, 0, Math.random, true);
    const p = initialProgress(rules.campaign);
    b.elapsed = 51.125;
    b.finishWave();
    b.elapsed += 15;
    b.mode = 'loss';
    settleBattle(p, b, true);
    assert.equal(p.pending[0].waves, 1);
    assert.equal(p.pending[0].durationMs, 51125);
});
