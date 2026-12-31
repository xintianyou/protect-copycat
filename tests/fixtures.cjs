const { validate } = require('../temp/test/Battle.js');
const { resolveMap } = require('../temp/test/BattleMap.js');
const levels = require('../assets/resources/levels.json');
const rules = validate({
    ...levels,
    maps: [...new Set(levels.stages.map((s) => s.mapId))].map((id) =>
        require('../assets/resources/maps/' + id + '.json'),
    ),
});

// Historical balance replays and fixed-facing animation poses use the former downhill approach.
const oldStages = rules.stages.map(({ hpGrowth, bossScale, ...stage }) => stage);
const beforeAscent = validate({
    ...rules,
    stages: oldStages,
    maps: rules.maps.map((m) =>
        m.mapId === 's-pass'
            ? {
                  ...m,
                  path: require('../docs/prod/01-3/original.json').path,
                  slots: require('../docs/prod/01-3/original.json').slots,
              }
            : m,
    ),
});

// Restore the units replaced by each new column for historical comparisons.
function restoreColumn(config, version, id, replaced) {
    const column = config.waveColumns.indexOf(id);
    const stages = structuredClone(config.stages);
    for (const stage of stages)
        stage.waves = stage.waves.map((wave) => {
            if (wave.length <= column) return wave;
            const counts = wave.slice(0, column);
            counts[config.waveColumns.indexOf(replaced)] += wave[column];
            while (counts.length > 5 && !counts.at(-1)) counts.pop();
            return counts;
        });
    return validate({
        ...config,
        version,
        stages,
        waveColumns: config.waveColumns.slice(0, column),
        enemies: config.enemies.filter((e) => e.enemyId !== id),
    });
}
// Historical configurations 32–39 included Tang. Keep him out of the live catalog.
const tang = { id: 'tang-long', name: '汤隆', effect: 'pierce', desc: '全军破甲 +{value}', value: 5 };
const beforeChapter = validate({
    ...rules,
    advisers: [...rules.advisers, tang],
    adviserPool: [...rules.adviserPool, tang.id],
    campaign: rules.campaign.slice(0, 6),
    version: 39,
    maps: beforeAscent.maps
        .filter((m) => m.chapterId <= 6)
        .map((m) => (m.mapId === 'juma-pass' ? require('../assets/resources/maps/zigzag-pass.json') : m)),
    stages: oldStages.slice(0, 6).map((s) => (s.mapId === 'juma-pass' ? { ...s, mapId: 'zigzag-pass' } : s)),
});
const beforeMud = validate({
    ...beforeChapter,
    version: 38,
    maps: beforeChapter.maps.map((m) => ({ ...m, specialRules: [] })),
});
const beforeLoop = validate({
    ...beforeMud,
    version: 37,
    maps: beforeMud.maps.filter((m) => m.mapId !== 'loop-pass'),
    stages: beforeMud.stages.map((s) =>
        s.levelId === 'zhu-manor'
            ? { ...s, mapId: 's-pass', slotOverrides: { 'post-4': false, 'post-13': false } }
            : s,
    ),
});
const beforeFork = validate({
    ...beforeLoop,
    version: 36,
    maps: beforeLoop.maps.filter((m) => m.mapId !== 'fork-pass'),
    stages: beforeLoop.stages.map((s) =>
        s.levelId === 'chained-cavalry'
            ? { ...s, mapId: 'yellow-ridge', slotOverrides: { 'east-ledge': false } }
            : s,
    ),
});
const beforeTwin = validate({
    ...beforeFork,
    version: 35,
    maps: beforeFork.maps.filter((m) => m.mapId !== 'twin-pass'),
    stages: beforeFork.stages.map((s) =>
        s.levelId === 'heroes-assembly'
            ? { ...s, mapId: 's-pass', slotOverrides: { 'post-5': false, 'post-7': false, 'post-14': false } }
            : s,
    ),
});
const beforeZigzag = validate({
    ...beforeTwin,
    version: 34,
    maps: beforeTwin.maps.filter((m) => m.mapId !== 'zigzag-pass'),
    stages: beforeTwin.stages.map((s) =>
        s.levelId === 'tong-guan'
            ? { ...s, mapId: 'yellow-ridge', slotOverrides: { 'west-ledge': false } }
            : s,
    ),
});
const beforeHunt = validate({
    ...beforeZigzag,
    version: 33,
    buffPool: rules.buffPool.filter((id) => id !== 'hunt'),
});
const beforeWuHua = validate({
    ...beforeHunt,
    version: 32,
    bonds: rules.bonds.filter((bond) => bond.id !== 'wu-hua'),
});
const beforeTang = validate({
    ...beforeWuHua,
    version: 31,
    adviserPool: rules.adviserPool,
});
const beforeBlade = restoreColumn(beforeTang, 30, 'blade', 'cavalry');
const beforeArcher = restoreColumn(beforeBlade, 25, 'archer', 'soldier');

// Pre-M4-12 simulations use the four original Tong Guan waves and five columns.
const originalStages = structuredClone(beforeArcher.stages);
const tongGuan = originalStages.find((s) => s.levelId === 'tong-guan');
tongGuan.waves[4] = [5, 4, 10, 1, 0];
tongGuan.waves[7] = [4, 10, 6, 3, 0];
tongGuan.waves[11] = [5, 11, 4, 2, 0];
tongGuan.waves[13] = [4, 12, 5, 3, 0];
const beforeSiege = validate({
    ...beforeBlade,
    version: 24,
    waveColumns: ['soldier', 'armor', 'cavalry', 'elite', 'boss'],
    enemies: beforeArcher.enemies.filter((e) => e.enemyId !== 'siege'),
    stages: originalStages,
});

// Keep the two original advisers for archived M4-05 through M4-09 comparisons.
const sevenBuffs = validate({ ...beforeSiege, version: 22, adviserPool: ['wu-yong', 'gong-sun-sheng'] });
const sixBuffs = validate({
    ...sevenBuffs,
    version: 21,
    buffPool: ['wall', 'wealth', 'fury', 'fear', 'rain', 'rally'],
});
const fiveBuffs = validate({
    ...sevenBuffs,
    version: 20,
    buffPool: ['wall', 'wealth', 'fury', 'fear', 'rain'],
});
const fourBuffs = validate({ ...sevenBuffs, version: 19, buffPool: ['wall', 'wealth', 'fury', 'fear'] });

// Preserve the seed-17 opening on the original map. Other layouts use their own enabled post order.
function targets({ map, slots }) {
    const order = slots.map((_, i) => i);
    if (map.mapId !== 's-pass') return order;
    const priority = [4, 7, 14, 6, 10, 3, 11, 13, 5, 2, 9, 8, 12, 1, 15].map((n) => 'post-' + n);
    const rank = (i) => {
        const index = priority.indexOf(slots[i].slotId);
        return index < 0 ? priority.length : index;
    };
    return order.sort((a, b) => rank(a) - rank(b));
}

// Both the simulation and scene drive the same strategy, using their own move handlers.
function deploy(b, order, reserve, move) {
    const field = b.fieldMap.slots.map((_, i) => i);
    const partner = (src) => field.find((i) => b.result(src, i) === 'merge');
    let dest = order.find((i) => !b.slots[i]) ?? partner(reserve);
    if (dest == null) {
        dest = field.find((i) => partner(i) != null);
        if (dest == null) return false;
        move(dest, partner(dest));
    }
    move(reserve, dest);
    return true;
}

function previewLayout(config, levelId) {
    const level = config.stages.find((s) => s.levelId === levelId);
    if (!level) throw Error('Unknown level ' + levelId);
    const layout = resolveMap(config, level);
    const { map, slots } = layout;
    const ids = targets(layout).map((i) => slots[i].slotId);
    // In the browser opening the fifth recruit (花荣) goes down before reinforcements.
    if (map.mapId === 's-pass' && ids.indexOf('post-11') > 3)
        ids.splice(3, 0, ...ids.splice(ids.indexOf('post-11'), 1));
    const post = (id) => {
        const p = slots.find((s) => s.slotId === id);
        if (!p) throw Error(levelId + ' / ' + map.mapId + ' unavailable slotId ' + id);
        return p;
    };
    return { map, ids, post };
}
// After both choices keep buying and merging using the same moves as a player.
function reinforceCampaign(b, buy = () => b.recruit(), move = (a, d) => b.move(a, d)) {
    if (b.buffs.length !== 2 || !b.active || b.blocked) return;
    const order = targets(b.fieldMap);
    while (b.active && !b.blocked) {
        const reserve = b.slots.indexOf(null, b.field);
        buy();
        if (!b.slots[reserve]) throw Error('召唤失败');
        if (!deploy(b, order, reserve, move)) break;
    }
}
// Seed 1 draws 林冲、林冲、武松、花荣、鲁智深.
function campaignPlan(stage, config = rules) {
    const { map, ids, post } = previewLayout(config, config.campaign[stage]);
    if (map.mapId === 'hall-road')
        ids.splice(0, ids.length, ...[3, 6, 7, 2, 1, 4, 5, 8, 9].map((n) => 'post-' + n));
    if (map.mapId === 'stockade-road')
        ids.splice(0, ids.length, ...[6, 5, 4, 7, 8, 1, 9, 2, 10, 3].map((n) => 'post-' + n));
    if (map.mapId === 'slope-road')
        ids.splice(0, ids.length, ...[5, 3, 4, 9, 2, 6, 7, 10, 1, 8, 11].map((n) => 'post-' + n));
    if (map.mapId === 'beacon-road')
        ids.splice(0, ids.length, ...[7, 11, 8, 5, 12, 9, 10, 2, 4, 1, 3, 6].map((n) => 'post-' + n));
    if (map.mapId === 'muster-road')
        ids.splice(0, ids.length, ...[3, 9, 1, 4, 6, 2, 5, 10, 12, 7, 8, 11].map((n) => 'post-' + n));
    if (map.mapId === 'camp-road')
        ids.splice(0, ids.length, ...[2, 4, 1, 6, 5, 10, 9, 7, 11, 3, 8].map((n) => 'post-' + n));
    if (map.mapId === 'heaven-pass')
        ids.splice(0, ids.length, ...[10, 11, 7, 8, 5, 6, 9, 12, 1, 4, 2, 3].map((n) => 'post-' + n));
    if (map.mapId === 'red-cliff')
        ids.splice(0, ids.length, ...[8, 7, 2, 4, 3, 11, 6, 9, 10, 1, 5].map((n) => 'post-' + n));
    if (map.mapId === 'sky-cleft')
        ids.splice(0, ids.length, ...[7, 6, 3, 4, 9, 8, 1, 2, 5].map((n) => 'post-' + n));
    if (map.mapId === 'eagle-rock')
        ids.splice(0, ids.length, ...[6, 2, 1, 3, 4, 5, 7, 9, 11, 8, 10, 12].map((n) => 'post-' + n));
    if (map.mapId === 'cable-crossing')
        ids.splice(0, ids.length, ...[5, 7, 9, 10, 1, 4, 3, 6, 8, 2].map((n) => 'post-' + n));
    if (map.mapId === 'cliff-stairs')
        ids.splice(0, ids.length, ...[3, 1, 6, 9, 2, 4, 8, 7, 5, 10].map((n) => 'post-' + n));
    // Guard the shared bank and gate before reinforcing either entrance.
    if (map.mapId === 'tiger-forest')
        ids.splice(0, ids.length, ...[4, 1, 5, 9, 13, 10, 7, 8, 12, 11, 2, 3, 6].map((n) => 'post-' + n));
    if (map.mapId === 'maple-hollow')
        ids.splice(0, ids.length, ...[9, 10, 6, 8, 11, 1, 2, 3, 4, 5, 7].map((n) => 'post-' + n));
    if (map.mapId === 'dragon-sluice')
        ids.splice(0, ids.length, ...[8, 6, 5, 9, 3, 7, 4, 2, 1].map((n) => 'post-' + n));
    if (map.mapId === 'double-bridge') [ids[0], ids[4]] = [ids[4], ids[0]];
    if (map.mapId === 'yellow-ridge') [ids[0], ids[3]] = [ids[3], ids[0]];
    return {
        map,
        ids,
        post,
        adviser: stage === 1 ? 1 : 0,
        opening: [ids[0], ids[0], ids[2], ids[3], ids[1]],
        reinforcements: [ids.slice(4, 9), ids.slice(9)],
    };
}
function enemy(road, s, kind = 0, hp = 100, id = 1) {
    return { id, kind, s, hp, max: hp, slow: 0, left: 0, ...road.sample(s) };
}
// Design-space centers independent of the scene hit boxes.
function adviserPoint(index) {
    return [162 + 132 * index, 826];
}
function levelPoint(stage, count = rules.stages.length) {
    const single = stage === count - 1 && count % 2 === 1;
    return [single ? 360 : 226 + (stage % 2) * 268, 318 + Math.floor((stage % 6) / 2) * 134];
}

// Seed 1: a loss, one win per stage and a replay of the final stage.
const lastStage = rules.stages.length - 1;
const campaignWins = [...rules.stages.keys(), lastStage];
const balances = [
    0, 0, 100, 250, 450, 700, 1000, 1350, 1750, 2200, 2700, 3250, 3850, 4500, 5200, 5950, 6750, 7600, 8500,
    9450, 10450, 11500, 12600, 13750, 14950, 16200, 17500, 18850, 20250, 21700, 23200, 24750, 25215,
];
// The browser can advance a frame between starting and withdrawing the only defender.
function campaignQuests(count, firstKills) {
    const entries = {
        muster: count === 1 ? 1 : 10,
        repel: Math.min(100, firstKills + (count === 1 ? 0 : count === 2 ? 81 : 100)),
        combine: Math.min(count - 1, 2),
        rematch: Number(count === campaignWins.length + 1),
        flawless: Number(count >= 2),
        campaign: Math.min(count - 1, 3),
    };
    return Object.fromEntries(
        Object.entries(entries)
            .filter(([, n]) => n > 0)
            .map(([id, progress]) => [id, { progress, claimed: false }]),
    );
}
module.exports = {
    beforeAscent,
    beforeChapter,
    beforeMud,
    beforeLoop,
    beforeFork,
    beforeTwin,
    beforeZigzag,
    beforeHunt,
    beforeWuHua,
    beforeTang,
    beforeBlade,
    beforeArcher,
    beforeSiege,
    sevenBuffs,
    sixBuffs,
    fiveBuffs,
    fourBuffs,
    adviserPoint,
    levelPoint,
    campaignWins,
    lastStage,
    balances,
    campaignQuests,
    rules,
    targets,
    deploy,
    previewLayout,
    reinforceCampaign,
    campaignPlan,
    enemy,
};
