import type { Battle, Rules } from './Battle';
import type { Progress } from './Progress';
import { buildings, maxSilver } from './Growth';

export const goals = {
    recruits: '累计召唤好汉',
    kills: '累计击杀敌人',
    mergeRuns: '完成过合成的对局',
    replays: '重玩已通关关卡并获胜',
    perfect: '零漏怪通关',
    cleared: '通关不同关卡',
    buildings: '升至一级的建筑',
    biographies: '培养至一级的好汉',
};
export type Quest = {
    questId: string;
    group: 'task' | 'achievement';
    name: string;
    metric: keyof typeof goals;
    target: number;
    silver: number;
};
export type QuestLog = Record<string, { progress: number; claimed: boolean }>;
const validId = (id: string) => typeof id === 'string' && !!id.trim() && !(id in Object.prototype);

export function validateQuests(c: Rules) {
    if (c.challenge !== undefined) validateChallenge(c.challenge);
    if (!Array.isArray(c.quests)) throw Error('任务 quests 配置缺失');
    const ids = new Set<string>();
    for (const q of c.quests) {
        if (
            !validId(q?.questId) ||
            ids.has(q.questId) ||
            !['task', 'achievement'].includes(q.group) ||
            typeof q.name !== 'string' ||
            !q.name.trim() ||
            !Object.prototype.hasOwnProperty.call(goals, q.metric) ||
            !Number.isSafeInteger(q.target) ||
            q.target <= 0 ||
            !Number.isSafeInteger(q.silver) ||
            q.silver <= 0 ||
            q.silver > maxSilver ||
            (q.metric === 'cleared' && q.target > c.campaign.length) ||
            (q.metric === 'biographies' && q.target > c.heroes.length) ||
            (q.metric === 'buildings' && q.target > buildings.length)
        )
            throw Error('任务 quests · ' + q?.questId + ' 配置错误');
        ids.add(q.questId);
    }
    for (const group of ['task', 'achievement']) {
        const count = c.quests.filter((q) => q.group === group).length;
        if (count < 1 || count > 4) throw Error('任务 quests · ' + group + ' 每页需 1～4 项');
    }
}

export function validQuests(log: QuestLog, defs?: Quest[]) {
    if (!log || typeof log !== 'object' || Array.isArray(log)) return false;
    return Object.entries(log).every(([id, entry]) => {
        const q = defs?.find((row) => row.questId === id);
        return (
            validId(id) &&
            !!entry &&
            Object.keys(entry).length === 2 &&
            Number.isSafeInteger(entry.progress) &&
            entry.progress >= 0 &&
            typeof entry.claimed === 'boolean' &&
            (!defs || (!!q && entry.progress <= q.target && (!entry.claimed || entry.progress === q.target)))
        );
    });
}

// Missing entries mean zero. Only a settled battle supplies increments. Persistent
// milestones can also be reconstructed from older saves without replaying trial logs.
export function updateQuests(p: Progress, defs: Quest[], battle?: Battle, replay = false) {
    const totals = {
        cleared: p.cleared,
        buildings: buildings.filter((id) => (p[id] ?? 0) > 0).length,
        biographies: Object.keys(p.training).length,
    };
    const increments = {
        recruits: battle?.recruits ?? 0,
        kills: battle?.kills ?? 0,
        mergeRuns: battle && battle.firstMerge >= 0 ? 1 : 0,
        replays: replay ? 1 : 0,
        perfect: battle?.mode === 'win' && battle.leaks.every((n) => n === 0) ? 1 : 0,
    };
    const changes: Record<string, number> = {};
    for (const { questId, metric, target } of defs) {
        const old = p.quests[questId]?.progress ?? 0;
        if (old >= target) continue;
        const value =
            metric === 'cleared' || metric === 'buildings' || metric === 'biographies'
                ? totals[metric]
                : old + increments[metric];
        const progress = Math.min(target, value);
        if (progress > old) {
            p.quests[questId] = { progress, claimed: false };
            changes[questId] = progress - old;
        }
    }
    return changes;
}

export function ready(p: Progress, q: Quest) {
    const state = p.quests[q.questId];
    return !!state && !state.claimed && state.progress === q.target;
}

export function claimQuest(p: Progress, defs: Quest[], questId: string) {
    const q = defs.find((row) => row.questId === questId);
    if (!q || !ready(p, q) || p.silver + q.silver > maxSilver) return false;
    p.silver += q.silver;
    p.quests[questId].claimed = true;
    return true;
}

export type Challenge = {
    id: string;
    name: string;
    start: string;
    end: string;
    waves: number;
    silver: number;
};
export type ChallengeLog = Record<string, 'ready' | 'claimed'>;
function challengeId(id: string) {
    return validId(id) && /^[a-z0-9-]{1,40}$/.test(id);
}
function validTime(value: string) {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\+08:00$/.test(value)) return false;
    const ms = Date.parse(value);
    return (
        Number.isFinite(ms) && new Date(ms + 8 * 3600000).toISOString().slice(0, 16) === value.slice(0, 16)
    );
}
function validateChallenge(c: Challenge) {
    if (
        !c ||
        !challengeId(c.id) ||
        typeof c.name !== 'string' ||
        !c.name.trim() ||
        c.name.length > 8 ||
        !validTime(c.start) ||
        !validTime(c.end) ||
        c.start >= c.end ||
        !Number.isSafeInteger(c.waves) ||
        c.waves < 1 ||
        c.waves > 999 ||
        !Number.isSafeInteger(c.silver) ||
        c.silver < 1 ||
        c.silver > maxSilver
    )
        throw Error('限时挑战 challenge 配置错误');
}
export function validChallenges(log: ChallengeLog | undefined) {
    return (
        log === undefined ||
        (!!log &&
            typeof log === 'object' &&
            !Array.isArray(log) &&
            Object.entries(log).every(
                ([id, state]) => challengeId(id) && (state === 'ready' || state === 'claimed'),
            ))
    );
}
export function phase(c: Challenge, now = Date.now()) {
    return now < Date.parse(c.start) ? '未开放' : now < Date.parse(c.end) ? '进行中' : '已结束';
}
export function finishChallenge(p: Progress, c: Challenge, b: Battle, now = Date.now()) {
    // At the upgrade screen the index still points to the wave just cleared.
    const defended = b.mode === 'choice' ? b.wave + 1 : b.mode === 'break' ? b.wave : 0;
    if (!b.endless || defended !== c.waves || phase(c, now) !== '进行中' || p.challenges?.[c.id])
        return false;
    (p.challenges ??= {})[c.id] = 'ready';
    return true;
}
export function claimChallenge(p: Progress, c: Challenge, now = Date.now()) {
    if (phase(c, now) !== '进行中' || p.challenges?.[c.id] !== 'ready' || p.silver + c.silver > maxSilver)
        return false;
    p.challenges[c.id] = 'claimed';
    p.silver += c.silver;
    return true;
}
