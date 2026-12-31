import { Receipt, validReceipt, environment, endpoints } from './Network';
import { ChallengeLog, validChallenges, Quest, QuestLog, updateQuests, validQuests } from './Quests';
import { validShock, Training, validTraining, trainedHeroes, Swap, validSwap, validLineup } from './Training';
import type { Battle, Rules } from './Battle';
import { Estate, gateHealth, maxSilver, rewardFor, validEstate } from './Growth';

const mergeStates = ['pending', 'shown', 'skipped', 'merged'] as const;
export interface Progress extends Estate {
    pending?: Receipt[];
    pendingEnv?: string;
    version: 5;
    quests: QuestLog;
    training: Training;
    shockLevel?: number;
    swap?: Swap;
    lineup?: string[];
    challenges?: ChallengeLog;
    endlessBest?: number;
    cleared: number;
    unlocked: string[];
    sound: boolean;
    guided?: boolean;
    mergeGuide?: (typeof mergeStates)[number];
}
// Use the same permanent bonuses in the scene, retries and balance simulations.
export function battleRules(c: Rules, p: Estate & Pick<Progress, 'training' | 'shockLevel'>): Rules {
    const heroes = trainedHeroes(c, p.training, p.shockLevel);
    return {
        ...c,
        gate: gateHealth(c, p),
        openingShield: (p.armory ?? 0) * c.village.armory.perLevel,
        heroes,
        recruitPool: heroes.map((h) => h.heroId),
    };
}

export interface Store {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}
const key = 'ls.progress.5';
// Keep both v5 copies readable by the original six-stage client. Older builds
// rewrite the wallet on replay, so keep the cleared ID sequence in separate keys.
const legacySize = 6;
const extension = key + '.chapters';
function restoreChapters(s: Store, campaign: string[], p: Progress) {
    if (p.cleared !== legacySize || campaign.length <= legacySize) return;
    for (const suffix of ['', '.backup']) {
        try {
            const ids = JSON.parse(s.getItem(extension + suffix) || 'null');
            if (
                !Array.isArray(ids) ||
                ids.length <= legacySize ||
                !ids.every(
                    (id, i) => typeof id === 'string' && id && (i >= campaign.length || id === campaign[i]),
                )
            )
                continue;
            p.cleared = Math.min(ids.length, campaign.length);
            p.unlocked = campaign.slice(0, p.cleared + 1);
            return;
        } catch {
            /* Try the second copy without invalidating the base save. */
        }
    }
}
export function initialProgress(campaign: string[]): Progress {
    return {
        version: 5,
        quests: {},
        training: {},
        cleared: 0,
        silver: 0,
        hall: 0,
        treasury: 0,
        sound: true,
        unlocked: campaign.slice(0, 1),
    };
}
export function complete(p: Progress, campaign: string[], stage: number) {
    if (
        !Number.isInteger(stage) ||
        stage < 0 ||
        stage >= campaign.length ||
        !p.unlocked.includes(campaign[stage])
    )
        return false;
    const before = p.unlocked.length;
    p.cleared = Math.max(p.cleared, stage + 1);
    p.unlocked = campaign.slice(0, p.cleared + 1);
    return p.unlocked.length > before;
}
// At loss the zero-based wave index counts fully defended waves.
// Every fifth wave pays 5 silver, with another 5 for a boss wave.
function cumulativeSilver(waves: number) {
    return 5 * (Math.floor(waves / 5) + Math.floor(waves / 10));
}
export function nextMilestone(best: number) {
    const wave = best - (best % 5) + 5;
    return { wave, amount: cumulativeSilver(wave) - cumulativeSilver(best) };
}
function validBest(value: number | undefined) {
    return value === undefined || (Number.isSafeInteger(value) && value! >= 0);
}
function settleEndless(p: Progress, defended: number) {
    const previous = p.endlessBest ?? 0;
    const best = Math.max(previous, defended);
    const base = cumulativeSilver(best) - cumulativeSilver(previous);
    const amount = Math.min(base, maxSilver - p.silver);
    if (best > previous) p.endlessBest = best;
    p.silver += amount;
    return { defended, previous, best, base, amount, balance: p.silver };
}

// The battle instance identifies a run even if retries have identical seeds.
// Saving again, recording a retry and redrawing the result never reapply the reward.
const settlements = new WeakMap<
    Battle,
    {
        endless?: ReturnType<typeof settleEndless>;
        reward?: ReturnType<typeof rewardFor>;
        questGains: Record<string, number>;
    }
>();
export function endlessReceipt(b: Battle) {
    return settlements.get(b)?.endless;
}
export function victoryReceipt(b: Battle) {
    return settlements.get(b)?.reward;
}
export function questGains(b: Battle) {
    return settlements.get(b)?.questGains ?? {};
}
export function settleBattle(p: Progress, b: Battle, sync = !!endpoints[environment]) {
    if (!b.over || settlements.has(b)) return;
    const before = p.silver;
    applySettlement(p, b);
    if (sync && settlements.has(b)) {
        p.pendingEnv = environment;
        (p.pending ??= []).push({
            id:
                Date.now().toString(36) +
                '-' +
                Math.random().toString(36).slice(2) +
                '-' +
                Math.random().toString(36).slice(2),
            level: b.level.levelId,
            ...(b.defendedSeconds > 0 && (b.endless || b.mode === 'win')
                ? { durationMs: Math.round(b.defendedSeconds * 1000) }
                : {}),
            ...(b.endless ? { waves: b.wave } : {}),
            amount: p.silver - before,
            balance: p.silver,
            cleared: p.cleared,
            result: b.mode,
        });
    }
}
function applySettlement(p: Progress, b: Battle) {
    if (!b.over || settlements.has(b)) return;
    if (b.endless) {
        if (b.mode === 'loss') settlements.set(b, { endless: settleEndless(p, b.wave), questGains: {} });
        return;
    }
    if (
        b.stage > p.cleared ||
        b.c.campaign[b.stage] !== b.level.levelId ||
        !p.unlocked.includes(b.level.levelId)
    )
        return;
    const reward = b.mode === 'win' ? rewardFor(b.c, p, b.stage) : undefined;
    if (reward) {
        complete(p, b.c.campaign, b.stage);
        p.silver += reward.amount;
    }
    const questGains = updateQuests(p, b.c.quests, b, reward?.first === false);
    settlements.set(b, { reward, questGains });
}

export function read(s: Store, campaign: string[], catalog?: Rules, defs?: Quest[]): Progress | null {
    let corrupt = false;
    for (const version of [5, 4, 3, 2, 1]) {
        for (const suffix of ['', '.backup']) {
            try {
                const text = s.getItem('ls.progress.' + version + suffix);
                if (!text) continue;
                const p = JSON.parse(text);
                const unlocked = campaign.slice(0, p.cleared + 1);
                if (
                    p.version !== version ||
                    !Number.isSafeInteger(p.cleared) ||
                    p.cleared < 0 ||
                    p.cleared > campaign.length ||
                    typeof p.sound !== 'boolean' ||
                    (p.guided !== undefined && typeof p.guided !== 'boolean') ||
                    (version >= 3 && !validEstate(p)) ||
                    (version >= 4 &&
                        !validTraining(
                            p.training,
                            catalog?.heroes.map((h) => h.heroId),
                        )) ||
                    (version === 5 &&
                        (!validShock(p) || !validQuests(p.quests, defs) || !validChallenges(p.challenges))) ||
                    // Also accept an old last-stage clear when the campaign was extended.
                    (version >= 2 &&
                        (!Array.isArray(p.unlocked) ||
                            p.unlocked.length < Math.max(1, p.cleared) ||
                            p.unlocked.length > unlocked.length ||
                            p.unlocked.some((id: string, i: number) => id !== unlocked[i])))
                ) {
                    corrupt = true;
                    continue;
                }
                const result = { ...initialProgress(campaign), cleared: p.cleared, unlocked, sound: p.sound };
                if (
                    p.pendingEnv === environment &&
                    Array.isArray(p.pending) &&
                    p.pending.every(validReceipt)
                ) {
                    result.pending = p.pending;
                    result.pendingEnv = p.pendingEnv;
                }
                if (p.guided !== undefined) result.guided = p.guided;
                if (version >= 2 && mergeStates.includes(p.mergeGuide)) result.mergeGuide = p.mergeGuide;
                if (version >= 3) {
                    result.silver = p.silver;
                    result.hall = p.hall;
                    result.treasury = p.treasury;
                }
                if (version >= 4) result.training = p.training;
                if (version === 5) {
                    result.quests = p.quests;
                    if (p.shockLevel !== undefined) result.shockLevel = p.shockLevel;
                    if (p.armory !== undefined) result.armory = p.armory;
                    if (p.challenges) result.challenges = p.challenges;
                    if (validBest(p.endlessBest) && p.endlessBest) result.endlessBest = p.endlessBest;
                    // An invalid optional selection must never roll back a valid wallet or quest log.
                    if (catalog && validLineup(catalog, result.training, p.lineup)) result.lineup = p.lineup;
                    else if (catalog && validSwap(catalog, result.training, p.swap))
                        result.swap = { incoming: p.swap.incoming, outgoing: p.swap.outgoing };
                    else if (catalog && p.lineup !== undefined && !suffix) {
                        // Recover only the formation. Ownership and silver come from the newer main copy.
                        try {
                            const backup = JSON.parse(s.getItem(key + '.backup') || 'null');
                            if (backup?.version === 5 && validLineup(catalog, result.training, backup.lineup))
                                result.lineup = backup.lineup;
                        } catch {
                            /* No usable formation. Keep the starting five. */
                        }
                    }
                }
                if (version === 5) restoreChapters(s, campaign, result);
                if (defs) updateQuests(result, defs);
                return result;
            } catch {
                corrupt = true;
            }
        }
    }
    return corrupt ? null : initialProgress(campaign);
}
export function save(s: Store, p: Progress, catalog?: Rules, defs?: Quest[]) {
    try {
        // Explicit allow-list: never serialize tactical state into the permanent save.
        if (
            (p.lineup !== undefined && (!catalog || !validLineup(catalog, p.training, p.lineup))) ||
            (p.swap !== undefined && (!catalog || !validSwap(catalog, p.training, p.swap))) ||
            !validChallenges(p.challenges) ||
            !validShock(p) ||
            !validBest(p.endlessBest) ||
            !validQuests(p.quests, defs) ||
            !validEstate(p) ||
            !validTraining(
                p.training,
                catalog?.heroes.map((h) => h.heroId),
            )
        )
            return false;
        const { version, cleared, unlocked, sound, guided, mergeGuide, silver, hall, treasury } = p;
        const data = JSON.stringify({
            version,
            pending: p.pending,
            pendingEnv: p.pendingEnv,
            training: p.training,
            shockLevel: p.shockLevel,
            lineup: p.lineup,
            swap: !p.lineup && p.swap ? { incoming: p.swap.incoming, outgoing: p.swap.outgoing } : undefined,
            quests: p.quests,
            challenges: p.challenges,
            endlessBest: p.endlessBest,
            cleared: Math.min(cleared, legacySize),
            unlocked: unlocked.slice(0, legacySize),
            sound,
            guided,
            mergeGuide,
            silver,
            hall,
            treasury,
            armory: p.armory,
        });
        if (cleared > legacySize) {
            let ids = unlocked.slice(0, cleared);
            // A shorter release must preserve later chapters during replays.
            for (const suffix of ['', '.backup']) {
                let previous;
                try {
                    previous = JSON.parse(s.getItem(extension + suffix) || 'null');
                } catch {}
                if (
                    Array.isArray(previous) &&
                    previous.length > ids.length &&
                    previous.every(
                        (id, i) =>
                            typeof id === 'string' &&
                            id &&
                            (!catalog || i >= catalog.campaign.length || id === catalog.campaign[i]),
                    ) &&
                    ids.every((id, i) => previous[i] === id)
                )
                    ids = previous;
            }
            // Repair both copies before a shorter primary can mask the backup.
            for (const suffix of ['', '.backup']) {
                s.setItem(extension + suffix, JSON.stringify(ids));
            }
        } else if (cleared < legacySize && catalog && catalog.campaign.length > legacySize) {
            for (const suffix of ['', '.backup']) s.setItem(extension + suffix, '[]');
        }
        s.setItem(key, data);
        s.setItem(key + '.backup', data);
        return true;
    } catch {
        return false;
    }
}

export const chapterSize = 6;
export function canPlayEndless(profile: Progress) {
    return profile.cleared >= chapterSize;
}
