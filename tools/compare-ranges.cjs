// UX-02. Use identical rosters and spawns across range variants.
const assert = require('node:assert/strict');
const { Battle, randomStream } = require('../temp/test/Battle.js');
const { effectiveReach } = require('../temp/test/Targeting.js');
const { rules } = require('../tests/fixtures.cjs');
const { baseline, compare, coverage } = require('./compare-maps.cjs');

// Same five draws, no reinforcements. Record actual primary attacks without altering combat.
function playRidge(config, wu, hua) {
    const stage = config.campaign.indexOf('birthday-gifts');
    const b = new Battle(config, stage, config.adviserPool.indexOf('wu-yong'), randomStream(17));
    for (const id of ['east-watch', 'bend', wu, 'east-watch', hua]) {
        assert.ok(b.recruit());
        const slot = b.fieldMap.slots.findIndex((p) => p.slotId === id);
        assert.notEqual(b.move(b.field, slot), 'cancel', id);
    }
    const attacks = { outbound: 0, return: 0, boss: 0 };
    const [entry, east] = b.fieldMap.map.path.nodes;
    const arm = east.y - entry.y;
    b.onAttack = (slot, e, kind) => {
        const id = config.heroes[kind].heroId;
        if (id === 'hua') {
            if (e.s <= arm) attacks.outbound++;
            if (b.road.remainingDistance(e.s) <= arm) attacks.return++;
        }
        if (id === 'wu-song' && config.enemies[e.kind].enemyId === 'boss') attacks.boss++;
    };
    assert.ok(b.start());
    for (let i = 0; i < 1800 && !b.over; i++) {
        if (b.mode === 'choice') b.choose(b.options[0]);
        b.tick(0.2);
    }
    assert.ok(b.over);
    assert.equal(b.leaks.length, 7);
    return { b, attacks };
}

const round = (n) => Number(n.toFixed(3));
const hero = (config, id) => config.heroes.find((h) => h.heroId === id);

// Average the fraction of the full road visible from each enabled post.
// This is geometric coverage, not the time a live target spends under fire.
function byStage(config, stage, reach) {
    const {
        level,
        fieldMap: { road, slots },
    } = new Battle(config, stage);
    const fractions = slots.map((p) => {
        const ranges = coverage(road, p, reach);
        return ranges.reduce((total, [a, b]) => total + b - a, 0) / road.length;
    });
    const pct = (n) => round(100 * n);
    return {
        levelId: level.levelId,
        mapId: level.mapId,
        meanPct: pct(fractions.reduce((a, b) => a + b) / slots.length),
        maxPct: pct(Math.max(...fractions)),
        postsPct: Object.fromEntries(slots.map((p, i) => [p.slotId, pct(fractions[i])])),
    };
}

function measure(config) {
    const hua = effectiveReach(hero(config, 'hua')),
        lin = effectiveReach(hero(config, 'lin'));
    const { runs } = compare(config);
    return {
        hua,
        lin,
        archerCoverage: config.stages.map((_, i) => byStage(config, i, hua)),
        wave7: runs.map((r) => ({
            mapId: r.mapId,
            wu: r.heroes['wu-song'].slotId,
            huaBossSeconds: r.heroes.hua.bossSeconds,
            huaBossHits: r.heroes.hua.bossHits,
            linBossHits: r.heroes.lin.bossHits,
            bossKilledAt: r.bossKill?.time ?? null,
            bossReachedHp: r.leaks.find((e) => e.enemy === 'boss')?.hp ?? null,
        })),
        fullRidge: ['east-ledge', 'west-ledge'].map((wu) => {
            const { b } = playRidge(config, wu, 'west-pine');
            return {
                wu,
                result: b.mode,
                kills: b.kills,
                elapsed: round(b.elapsed),
                buffs: b.buffs.map((i) => config.buffs[i].id),
            };
        }),
    };
}

function compareRanges() {
    const original = baseline();
    const variants = [original];
    for (const [id, reach] of [
        ['lin', 340],
        ['hua', 361],
        ['hua', 370],
        ['hua', 380],
        ['hua', 400],
        ['hua', 420],
    ]) {
        const config = structuredClone(original);
        hero(config, id).reach = reach;
        variants.push(config);
    }
    return {
        baselineVersion: original.version,
        version: rules.version,
        seed: 17,
        selected: { hua: effectiveReach(hero(rules, 'hua')), lin: effectiveReach(hero(rules, 'lin')) },
        variants: variants.map(measure),
    };
}
if (require.main === module) console.log(JSON.stringify(compareRanges(), null, 2));
module.exports = { compareRanges, playRidge };
