const test = require('node:test'),
    assert = require('node:assert/strict');
const { rules } = require('./fixtures.cjs');
const { Battle, validate, randomStream } = require('../temp/test/Battle.js');
const battle = (stage, tuning) =>
    new Battle(validate({ ...rules, tuning }), stage - 1, null, randomStream(69));
function hp(b, kind) {
    b.wave = kind === 4 ? b.level.waves.length - 1 : 0;
    b.spawn({ kind, at: 0, route: 0 });
    return b.mobs.pop().hp;
}
function hit(b, kind) {
    b.spawn({ kind: 0, at: 0, route: 0 });
    const m = b.mobs.pop();
    Object.assign(m, b.stand(0));
    b.mobs = [m];
    b.attack(0, { kind, level: 1, cd: 0 }, 0);
    return m.max - m.hp;
}
test('CFG-03 chapter 3, boss 18 and Lu only', () => {
    const tuning = { 'chapter3.normal.hp': 0.9, 'tiger-defense.boss.hp': 0.85, 'global.lu.damage': 1.25 };
    for (let n = 1; n <= 30; n++) {
        const a = battle(n),
            b = battle(n, tuning);
        for (const k of [0, 3, 4]) {
            const ratio = k === 4 && n === 18 ? 0.85 : k === 0 && n >= 13 && n <= 18 ? 0.9 : 1;
            const base = rules.enemies[k].hp * a.level.hp * (k === 4 ? (a.level.bossScale ?? 1) : 1);
            assert.equal(hp(b, k), Math.round(base * ratio));
            if (ratio === 1) assert.equal(hp(a, k), Math.round(base));
        }
    }
    const a = battle(18),
        b = battle(18, tuning);
    assert.equal(hit(a, 0), 48);
    assert.equal(hit(b, 0), 60);
    assert.equal(hit(b, 1), rules.heroes[1].damage);
});
test('CFG-03 stacked multipliers, timing and invalid keys', () => {
    const b = battle(18, {
        'global.normal.hp': 1.2,
        'chapter3.normal.hp': 0.9,
        'tiger-defense.normal.hp': 0.8,
        'tiger-defense.bossAt': 2,
        'tiger-defense.interval': 0.5,
    });
    assert.equal(hp(b, 0), 151);
    b.wave = b.level.waves.length - 1;
    assert.equal(b.scheduleWave().find((s) => s.kind === 4).at, 2);
    for (const tuning of [{ 'chapter6.normal.hp': 1 }, { trainingLimit: 4 }, { 'weight.wall': 0 }])
        assert.throws(() => battle(1, tuning), /tuning/);
});
