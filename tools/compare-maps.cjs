// M2-05. Run an isolated copy of the same wave on both maps, without changing game resources.
const assert = require('node:assert/strict');
const { Battle, randomStream, validate } = require('../temp/test/Battle.js');
const { rules, fourBuffs } = require('../tests/fixtures.cjs');

const seed = 17;
const wave = 7;
const round = (n) => Number(n.toFixed(3));

// Intersect a range circle with every segment in the actual movement table.
// Merge at shared vertices, but keep distinct visits to the circle on a winding road.
function coverage(road, center, reach) {
    const ranges = [];
    for (let i = 1; i < road.points.length; i++) {
        const a = road.points[i - 1],
            b = road.points[i];
        const length = b.s - a.s;
        const dx = (b.x - a.x) / length,
            dy = (b.y - a.y) / length;
        const x = center.x - a.x,
            y = center.y - a.y;
        const along = x * dx + y * dy;
        const halfSquared = reach ** 2 - (x * dy - y * dx) ** 2;
        if (halfSquared <= 0) continue;
        const half = Math.sqrt(halfSquared);
        const start = a.s + Math.max(0, along - half);
        const end = a.s + Math.min(length, along + half);
        if (end <= start) continue;
        const last = ranges.at(-1);
        if (last && start <= last[1] + 1e-8) last[1] = end;
        else ranges.push([start, end]);
    }
    return ranges;
}

function play(source, stage, mapId, positions) {
    const config = structuredClone(source);
    const level = config.stages[stage];
    level.mapId = mapId;
    level.waves = [level.waves[wave - 1]];
    config.choiceAfter = [];
    const b = new Battle(validate(config), stage, config.adviserPool.indexOf('wu-yong'), randomStream(seed));
    for (let i = 0; i < 5; i++) {
        assert.ok(b.recruit());
        const id = b.c.heroes[b.slots[b.field].kind].heroId;
        const slot = b.fieldMap.slots.findIndex((s) => s.slotId === positions[id]);
        assert.notEqual(b.move(b.field, slot), 'cancel', id + ' / ' + positions[id]);
    }
    const bossKind = b.c.waveColumns.indexOf('boss');
    const bossSpeed = b.c.enemies[bossKind].speed;
    const heroes = {};
    const windows = [];
    for (const [id, slotId] of Object.entries(positions)) {
        const slot = b.fieldMap.slots.findIndex((s) => s.slotId === slotId);
        const unit = b.slots[slot];
        assert.equal(b.c.heroes[unit.kind].heroId, id);
        const { origin, reach } = b.range(slot, unit.kind);
        const ranges = coverage(b.road, origin, reach);
        heroes[id] = {
            slotId,
            level: unit.level,
            reach,
            ranges: ranges.map((pair) => pair.map(round)),
            bossPassSeconds: round(ranges.reduce((n, [a, z]) => n + z - a, 0) / bossSpeed),
            attacks: 0,
            hits: 0,
            kills: 0,
            bossHits: 0,
        };
        windows.push({ row: heroes[id], origin, frames: 0 });
    }

    // Count once per attack phase, before cooldowns, targeting or damage.
    function countBoss(p) {
        for (const w of windows)
            if (Math.hypot(p.x - w.origin.x, p.y - w.origin.y) <= w.row.reach) w.frames++;
    }
    const spawns = [],
        leaks = [],
        strikes = [];
    const hp = new Map();
    const event = (e) => ({
        enemy: b.c.waveColumns[e.kind],
        time: round(b.elapsed),
        s: round(e.s),
        x: round(e.x),
        y: round(e.y),
        hp: Math.max(0, e.hp),
    });
    // onAttack runs after damage and before removal. HP deltas include secondary
    // pierce/area hits, even if another hero attacks during this same simulation step.
    b.onAttack = (slot, target, kind) => {
        const id = b.c.heroes[kind].heroId;
        const row = heroes[id];
        row.attacks++;
        if (id === 'wu-song') {
            const boss = b.mobs.find((e) => e.kind === bossKind && e.hp > 0);
            const origin = b.stand(slot);
            const bossInReach =
                target.kind === bossKind ||
                (!!boss && Math.hypot(boss.x - origin.x, boss.y - origin.y) <= row.reach);
            strikes.push({ ...event(target), bossInReach });
        }
        for (const e of b.mobs) {
            if (e.hp >= (hp.get(e.id) ?? e.max)) continue;
            hp.set(e.id, e.hp);
            row.hits++;
            if (e.kind === bossKind) row.bossHits++;
            if (e.hp <= 0) row.kills++;
        }
    };
    let bossKill = null;
    b.onKill = (e) => {
        if (e.kind === bossKind) bossKill = event(e);
    };
    assert.ok(b.start());
    for (let frame = 0; frame < 120 * 30 && !b.over; frame++) {
        const before = b.mobs.slice();
        const boss = before.find((e) => e.kind === bossKind);
        if (boss) countBoss(boss);
        const cursor = b.cursor;
        b.tick(1 / 30);
        for (let i = cursor; i < b.cursor; i++) {
            const { at, kind } = b.plan[i];
            // New mobs can be attacked at s=0 in the frame in which they spawn.
            if (kind === bossKind) countBoss(b.road.sample(0));
            spawns.push({ enemy: b.c.waveColumns[kind], planned: round(at), actual: round(b.elapsed) });
        }
        // Snapshot before pooled mobs can be recycled by the next tick.
        for (const e of before) if (e.hp > 0 && e.s >= b.road.length) leaks.push(event(e));
    }
    assert.ok(b.over);
    for (const w of windows) w.row.bossSeconds = round(w.frames / 30);
    assert.deepEqual(b.leaks, [leaks.length]);
    assert.equal(
        b.kills,
        Object.values(heroes).reduce((n, h) => n + h.kills, 0),
    );
    return {
        mapId,
        length: round(b.road.length),
        adviser: b.c.advisers[b.adviser].id,
        buffs: b.buffs,
        spawns,
        heroes,
        strikes,
        bossKill,
        leaks,
        kills: b.kills,
        gate: b.gate,
        result: b.mode,
    };
}

function compare(config = rules) {
    const stage = config.campaign.indexOf('birthday-gifts');
    const pass = { lin: 'post-4', li: 'post-14', 'wu-song': 'post-6', hua: 'post-10' };
    const ridge = { lin: 'east-watch', li: 'bend', 'wu-song': 'east-ledge', hua: 'west-pine' };
    const runs = [
        play(config, stage, 's-pass', pass),
        play(config, stage, 'yellow-ridge', ridge),
        play(config, stage, 'yellow-ridge', { ...ridge, 'wu-song': 'west-ledge' }),
        play(config, stage, 's-pass', { ...pass, 'wu-song': 'post-12' }),
    ];
    const { spawns } = runs[0];
    for (const run of runs) assert.deepEqual(run.spawns, spawns);
    const level = config.stages[stage];
    return {
        version: config.version,
        seed,
        source: level.levelId,
        wave,
        enemies: config.enemies.map(({ enemyId, hp, armor, speed, reward, hit }) => ({
            enemyId,
            hp: Math.round(hp * level.hp),
            armor,
            speed,
            reward,
            hit,
        })),
        spawns,
        runs: runs.map(({ spawns, ...run }) => run),
    };
}

// Undo the range and bond changes since the archived M2-05 run. Check the entire
// output so a later balance change cannot silently be labelled version 8.
function baseline() {
    const config = structuredClone(fourBuffs);
    config.version = 8;
    config.bonds = config.bonds.filter((b) => b.id === 'lu-wu');
    config.heroes.find((h) => h.heroId === 'hua').reach = 341;
    assert.deepEqual(compare(config), require('../docs/v13/m2-05.json'));
    return config;
}

if (require.main === module) {
    const config = process.argv.includes('--m2-05') ? baseline() : rules;
    console.log(JSON.stringify(compare(config), null, 2));
}
module.exports = { compare, coverage, baseline };
