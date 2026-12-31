const test = require('node:test');
const assert = require('node:assert/strict');
const { rules, fourBuffs, enemy } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const { battleRules, read, save } = require('../temp/test/Progress.js');
const { compare } = require('../tools/compare-growth.cjs');

test('M3-04 new games derive both permanent bonuses once without altering the catalog or another profile', () => {
    const original = structuredClone(rules);
    const p = { hall: 2, treasury: 2, silver: 35, training: { lin: 3, lu: 2 } };
    const a = battleRules(rules, p);
    const b = battleRules(rules, { ...p, hall: 0, training: {} });
    assert.deepEqual(battleRules(rules, p), a);
    assert.equal(a.gate, 1100);
    assert.equal(b.gate, 1000);
    assert.deepEqual(
        a.heroes.map((h) => h.damage),
        [52, 75, 98, 37, 25],
    );
    assert.deepEqual(
        b.heroes.map((h) => h.damage),
        [48, 66, 98, 37, 25],
    );
    assert.deepEqual(rules, original);
});

for (const failed of ['ls.progress.5', 'ls.progress.5.backup']) {
    test(
        'M3-04 settlement survives failed writes to ' + failed + ' across navigation and repeated retries',
        () => {
            const { app, b, data, tap, drag, labels } = scene({
                cleared: 1,
                guided: true,
                silver: 35,
                hall: 2,
                treasury: 2,
                training: { lin: 3, lu: 2 },
            });
            const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
            const load = () => read(store, rules.campaign, rules, rules.quests);
            assert.ok(save(store, app.profile, rules, rules.quests));
            tap([196, 1214]);
            drag(b.field, 0);
            tap([544, 1214]);
            b.wave = b.level.waves.length - 1;
            b.leaks = b.level.waves.map(() => 0);
            b.plan = [];
            b.mobs.push(enemy(b.road, 500, 4, 0, 45));
            const write = data.set;
            data.set = function (k, v) {
                if (k === failed) throw Error('quota');
                return write.call(this, k, v);
            };
            app.update(0.04);
            assert.equal(b.mode, 'win');
            assert.equal(app.profile.silver, 85);
            assert.equal(load().silver, failed.endsWith('.backup') ? 85 : 35);
            assert.match(labels(), /保存失败/);
            tap([360, 57]);
            assert.match(labels(), /保存失败/);
            tap([360, 984]);
            assert.equal(app.page, 'home');
            assert.match(labels(), /保存失败/);
            data.set = write;
            tap([360, 57]);
            assert.doesNotMatch(labels(), /保存失败/);
            assert.equal(data.get('ls.progress.5'), data.get('ls.progress.5.backup'));
            assert.equal(app.profile.silver, 85);
            assert.deepEqual(load(), app.profile);
            assert.equal(JSON.parse(data.get('ls.trials.1')).length, 1);
            data.set('ls.progress.5', '{');
            assert.deepEqual(load(), app.profile);
        },
    );
}

// Pin the original traces to the melee-only rules. Keep the same four draws available when replaying with all bonds.
const meleeOnly = { ...fourBuffs, bonds: rules.bonds.filter((b) => b.id === 'lu-wu') };
function replayWithRanged({ row }, profile) {
    const { play } = require('../tools/compare-balance.cjs');
    const c = battleRules(fourBuffs, profile);
    const result = play(
        c,
        c.campaign.indexOf(row.stage),
        c.adviserPool.indexOf(row.adviser),
        row.strategy,
        row.seed,
        { openingOnly: true },
    );
    assert.equal(result.opening, row.opening);
    assert.equal(result.buffs, row.buffs);
    return [result.result, result.kills];
}

test('M3-04 compare matched openings across maps and account for boss damage on a changed outcome', () => {
    const sample = compare([2654435778], meleeOnly);
    assert.equal(sample.runs, 2 * meleeOnly.stages.length * 6 * 8);
    for (const group of Object.values(sample.groups)) {
        for (const r of Object.values(group)) {
            assert.equal(r.n, 8);
            assert.equal(r.wins, group.base.wins + r.gained - r.lost);
        }
    }
    const reversal = sample.reversals.find(
        (r) => r.name === 'migrated' && r.before.row.stage === 'birthday-gifts',
    );
    assert.ok(reversal);
    assert.deepEqual(replayWithRanged(reversal.before, sample.profiles.base), ['win', 113]);
    assert.deepEqual(replayWithRanged(reversal.after, sample.profiles.migrated), ['win', 113]);
    const { before, after } = reversal;
    assert.equal(before.row.opening, after.row.opening);
    assert.equal(before.row.buffs, after.row.buffs);
    assert.equal(before.hits.at(-1).remaining, -2);
    assert.equal(after.hits.at(-1).remaining, 17);
    assert.equal(after.row.bossReached, true);
});

test('M4-01 opening-only cavalry run can lose boss hits after training', () => {
    const sample = compare([2563011911], meleeOnly);
    const { before, after } = sample.reversals.find(
        (r) => r.name === 'fresh' && r.openingOnly && r.before.row.stage === 'chained-cavalry',
    );
    assert.equal(before.row.opening, after.row.opening);
    assert.equal(before.row.buffs, after.row.buffs);
    assert.deepEqual(replayWithRanged(before, sample.profiles.base), ['loss', 219]);
    assert.deepEqual(replayWithRanged(after, sample.profiles.fresh), ['loss', 219]);
    assert.equal(before.hits.at(-1).remaining, -63);
    assert.equal(after.hits.at(-1).remaining, 175);
    assert.equal(after.row.bossReached, true);
});
