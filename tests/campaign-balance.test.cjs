const test = require('node:test');
const assert = require('node:assert/strict');
const { Battle, validate } = require('../temp/test/Battle.js');
const { rules } = require('./fixtures.cjs');

test('BAL-01.1 campaign preserves opening HP and scales non-bosses independently through the last wave', () => {
    for (const [i, s] of rules.stages.entries()) {
        const b = new Battle(rules, i);
        assert.ok(s.hpGrowth > 0 && s.bossScale > 1);
        for (const wave of [0, 1, s.waves.length - 1]) {
            b.wave = wave;
            for (const [kind, e] of rules.enemies.entries()) {
                b.spawn({ kind, at: 0, route: 0 });
                const mob = b.mobs.pop();
                const factor = kind === 4 ? s.bossScale : 1 + s.hpGrowth * (wave / (s.waves.length - 1));
                assert.equal(mob.max, Math.round(e.hp * (s.hp * factor)));
                assert.equal(mob.hp, mob.max);
            }
        }
    }
    for (const field of ['hpGrowth', 'bossScale']) {
        const c = structuredClone(rules);
        c.stages[0][field] = -1;
        assert.throws(() => validate(c), new RegExp(field));
    }
});

test('BAL-01.1 endless keeps the original spawn schedule, HP and gold for 30 waves', () => {
    const b = new Battle(rules, 0, null, Math.random, true);
    for (let n = 1; n <= 30; n++) {
        if (n > 1) b.nextWave();
        const counts = [
            Math.min(18, 9 + Math.floor(n / 2)),
            Math.min(8, Math.floor(n / 2)),
            Math.min(8, Math.floor(n / 3)),
            +(n % 5 === 0),
            +(n % 10 === 0),
        ];
        assert.deepEqual(
            counts.map((_, k) => b.plan.filter((s) => s.kind === k).length),
            counts,
        );
        for (const [i, s] of b.plan.entries()) {
            assert.equal(s.at, (22 * i) / (b.plan.length - 1));
            b.spawn(s);
            const mob = b.mobs.at(-1);
            const scale = 1 + 0.055 * (n - 1) + (s.kind === 4 ? 0.025 : 0.1) * Math.max(0, n - 20) ** 2;
            assert.equal(mob.max, Math.round([100, 300, 120, 650, 3000][s.kind] * scale));
            const coins = b.coins;
            mob.hp = 0;
            b.collectKills();
            assert.equal(b.coins - coins, [25, 25, 25, 50, 0][s.kind]);
        }
    }
});

test('BAL-01.1 three phases account for all enemies, recruits and outcomes on a three-entrance map', () => {
    const { run, summarize } = require('../tools/compare-campaign.cjs');
    const stage = rules.campaign.indexOf('hall-defense');
    const row = run(rules, stage, 0, 'fill-entry', 17);
    const report = summarize([row]);
    assert.equal(report.wins, 1);
    assert.equal(
        report.phases.reduce((s, p) => s + p.kills + p.leaks, 0) + 1,
        rules.stages[stage].waves.flat().reduce((s, n) => s + n, 0),
    );
    assert.equal(
        report.phases.reduce((s, p) => s + p.recruits, 0),
        55,
    );
    assert.ok(report.boss > 0 && report.boss < 1);
    for (const p of report.phases) {
        assert.equal(p.reached, 1);
        assert.equal(p.survived, 1);
        assert.ok(p.distance > 0 && p.distance < 1 && p.half >= 0 && p.half <= 1);
    }
});
