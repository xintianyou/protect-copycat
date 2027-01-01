import type { Rules } from './Battle';

export const buildings = ['hall', 'treasury', 'armory'] as const;
export type Building = (typeof buildings)[number];
export type Village = Record<Building, { costs: number[]; perLevel: number }>;
export type Estate = { silver: number; hall: number; treasury: number; armory?: number };
export const maxSilver = 999999;
export const maxLevel = 3;

const positive = (v: number) => Number.isSafeInteger(v) && v > 0 && v <= maxSilver;

export function validateGrowth(c: Rules) {
    for (const id of buildings) {
        const spec = c.village?.[id];
        if (
            !Array.isArray(spec?.costs) ||
            spec.costs.length !== maxLevel ||
            !spec.costs.every(positive) ||
            !positive(spec.perLevel)
        )
            throw Error('建筑 village.' + id + ' 配置错误');
    }
    // The menu previews both kinds of victory before loading any map.
    for (const stage of c.stages) {
        for (const field of ['firstRewards', 'repeatRewards'] as const) {
            const rewards = stage[field];
            if (
                !Array.isArray(rewards) ||
                rewards.length !== 1 ||
                rewards[0]?.resourceId !== 'silver' ||
                !positive(rewards[0].amount)
            )
                throw Error('关卡 ' + stage.levelId + ' · ' + field + ' 银两配置错误');
        }
    }
}

export function unlockedBuilding(id: Building, cleared: number) {
    return id !== 'armory' || cleared >= 2;
}

export function validEstate(p: Estate & { cleared: number }) {
    return (
        Number.isSafeInteger(p.silver) &&
        p.silver >= 0 &&
        p.silver <= maxSilver &&
        buildings.every((id) => {
            const level = p[id];
            if (id === 'armory' && level === undefined) return true;
            return (
                level !== undefined &&
                Number.isSafeInteger(level) &&
                level >= 0 &&
                level <= maxLevel &&
                (!level || unlockedBuilding(id, p.cleared))
            );
        })
    );
}

export function upgrade(p: Estate & { cleared: number }, village: Village, id: Building) {
    if (!unlockedBuilding(id, p.cleared)) return false;
    const level = p[id] ?? 0;
    const cost = village[id].costs[level];
    if (cost === undefined || p.silver < cost) return false;
    p.silver -= cost;
    p[id] = level + 1;
    return true;
}

export function gateHealth(c: Rules, p: Estate) {
    return c.gate + p.hall * c.village.hall.perLevel;
}

export function rewardFor(c: Rules, p: Estate & { cleared: number }, stage: number) {
    const level = c.stages[stage];
    const first = stage === p.cleared;
    const base = (first ? level.firstRewards : level.repeatRewards)[0].amount;
    const bonus = first ? 0 : p.treasury * c.village.treasury.perLevel;
    const amount = Math.min(base + bonus, maxSilver - p.silver);
    return { first, base, bonus, amount };
}

// Price only newly reached milestones using the battle's configuration.
export function endlessGain(previous: number, best: number, tuning?: Rules['tuning']) {
    if (best <= previous) return 0;
    const crossed = (interval: number) => Math.floor(best / interval) - Math.floor(previous / interval);
    return (
        crossed(5) * (tuning?.['endless.milestoneSilver'] ?? 5) +
        crossed(10) * (tuning?.['endless.bossSilver'] ?? 5)
    );
}
