import type { Rules } from './Battle';
import { maxSilver } from './Growth';

type Hero = Rules['heroes'][number];
// Only paid ranks are stored. Recruiting a non-starter includes rank one in every v4/v5 save.
export type Training = Record<string, number>;
export const trainingCap = 3;
const validId = (id: string) => typeof id === 'string' && !!id.trim() && !(id in Object.prototype);

export function validateTraining(c: Rules) {
    if (
        !Array.isArray(c.trainingCosts) ||
        c.trainingCosts.length !== trainingCap ||
        !c.trainingCosts.every((n) => Number.isSafeInteger(n) && n > 0 && n <= maxSilver)
    )
        throw Error('培养费用 trainingCosts 配置错误');
    const spec = c.shockMastery;
    const lu = c.heroes.find((h) => h.heroId === 'lu');
    if (
        !spec ||
        !Array.isArray(spec.costs) ||
        spec.costs.length !== shockCap ||
        !spec.costs.every((n) => Number.isSafeInteger(n) && n > 0 && n <= maxSilver) ||
        !Number.isSafeInteger(spec.radiusPerLevel) ||
        spec.radiusPerLevel <= 0 ||
        lu?.attack !== 'shock' ||
        lu.shape !== 'area' ||
        lu.center !== 'target' ||
        !Number.isFinite(lu.radius + shockCap * spec.radiusPerLevel)
    )
        throw Error('震击专精 shockMastery 配置错误');
    for (const h of c.heroes) {
        const t = h.training;
        if (
            !validId(h.heroId) ||
            typeof t?.title !== 'string' ||
            !t.title.trim() ||
            typeof t.story !== 'string' ||
            !t.story.trim() ||
            !Number.isSafeInteger(t.attack) ||
            t.attack <= 0 ||
            !Number.isSafeInteger(h.damage + trainingCap * t.attack)
        )
            throw Error('好汉 ' + h.heroId + ' · training 配置错误');
    }
}

export function validTraining(value: Training, heroIds?: string[]) {
    return (
        !!value &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        Object.entries(value).every(
            ([id, level]) =>
                validId(id) &&
                (!heroIds || heroIds.includes(id)) &&
                Number.isInteger(level) &&
                level >= 1 &&
                level <= trainingCap,
        )
    );
}

export function ownsHero(h: Hero, levels: Training) {
    const rank = levels[h.heroId];
    return h.unlock === 'initial' || (Number.isInteger(rank) && rank >= 1 && rank <= trainingCap);
}

export function trainingInfo(h: Hero, levels: Training, costs: number[], limit = trainingCap) {
    const level = Math.min(levels[h.heroId] ?? 0, limit);
    const damage = h.damage + h.training.attack * level;
    const cost = level < limit ? costs[level] : undefined;
    return { level, damage, cost, nextDamage: cost ? damage + h.training.attack : damage };
}

// Re-check the exact offer the player confirmed, including the level before spending.
export const shockCap = 2;
type Student = { silver: number; training: Training; shockLevel?: number };
export function validShock(p: Pick<Student, 'training' | 'shockLevel'>) {
    const n = p.shockLevel;
    return (
        n === undefined ||
        (Number.isInteger(n) && n >= 0 && n <= shockCap && (!n || p.training.lu === trainingCap))
    );
}
export type TrainingOffer = { shock?: boolean; heroId: string; level: number; cost: number };
export function train(p: Student, c: Rules, offer: TrainingOffer) {
    const h = c.heroes.find((h) => h.heroId === offer.heroId);
    if (!h) return false;
    if (offer.shock) {
        const level = p.shockLevel ?? 0;
        const cost = c.shockMastery.costs[level];
        if (
            h.heroId !== 'lu' ||
            p.training.lu !== trainingCap ||
            !validShock(p) ||
            level >= shockCap ||
            level !== offer.level ||
            !cost ||
            cost !== offer.cost ||
            p.silver < cost
        )
            return false;
        p.silver -= cost;
        p.shockLevel = level + 1;
        return true;
    }
    const { level, cost } = trainingInfo(h, p.training, c.trainingCosts, c.tuning?.trainingLimit);
    if (!cost || level !== offer.level || cost !== offer.cost || p.silver < cost) return false;
    p.silver -= cost;
    p.training[h.heroId] = level + 1;
    return true;
}

export type Swap = { incoming: string; outgoing: string };
export function validSwap(c: Rules, levels: Training, swap: Swap) {
    return (
        !!swap &&
        c.recruitPool.includes(swap.outgoing) &&
        c.heroes.some((h) => h.heroId === swap.incoming && h.unlock === 'training' && ownsHero(h, levels))
    );
}

export function validLineup(c: Rules, levels: Training, ids: unknown): ids is string[] {
    return (
        Array.isArray(ids) &&
        ids.length === c.recruitPool.length &&
        new Set(ids).size === ids.length &&
        Array.from(ids).every((id) => c.heroes.some((h) => h.heroId === id && ownsHero(h, levels)))
    );
}

// Old v5 saves replaced a single starter. Keep that slot when expanding to five IDs.
export function trainedHeroes(c: Rules, levels: Training, shockLevel = 0) {
    return c.heroes
        .filter((hero) => ownsHero(hero, levels))
        .map((hero) => {
            const level = Math.min(levels[hero.heroId] ?? 0, c.tuning?.trainingLimit ?? trainingCap);
            const damage = hero.damage + level * hero.training.attack;
            if (
                hero.heroId === 'lu' &&
                hero.shape === 'area' &&
                shockLevel &&
                validShock({ training: levels, shockLevel })
            )
                return {
                    ...hero,
                    damage,
                    trainingLevel: level,
                    shockLevel,
                    radius: hero.radius + shockLevel * c.shockMastery.radiusPerLevel,
                };
            return { ...hero, damage, trainingLevel: level };
        });
}
