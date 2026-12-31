import type { Mob } from './Battle';
import type { Point, Road } from './BattleMap';

export type Attack = {
    priority: 'nearest' | 'gate';
    reach: number;
    limit: number;
} & (
    | { shape: 'single'; center: 'target' }
    | { shape: 'area'; center: 'target' | 'self'; radius: number }
    | { shape: 'strip'; center: 'self'; direction: 'target'; width: number; length: number }
);
export function validAttack(h: Attack) {
    const size = (n: number) => Number.isFinite(n) && n > 0;
    if (
        !['nearest', 'gate'].includes(h.priority) ||
        !size(h.reach) ||
        !Number.isSafeInteger(h.limit) ||
        h.limit < 1
    )
        return false;
    switch (h.shape) {
        case 'single':
            return h.center === 'target' && h.limit === 1;
        case 'area':
            return ['self', 'target'].includes(h.center) && size(h.radius);
        case 'strip':
            return h.center === 'self' && h.direction === 'target' && size(h.width) && size(h.length);
        default:
            return false;
    }
}
export function effectiveReach(h: Attack) {
    if (h.shape === 'strip') return Math.min(h.reach, h.length);
    if (h.shape === 'area' && h.center === 'self') return Math.min(h.reach, h.radius);
    return h.reach;
}
const squared = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
export function direction(origin: Point, target: Point) {
    const x = target.x - origin.x,
        y = target.y - origin.y;
    const d = Math.hypot(x, y);
    return { x: x / d, y: y / d };
}

// A battle owns its scratch storage. The returned list is valid until the next attack.
export class Targeting {
    private hits: Mob[] = [];
    private seen = new Set<number>();
    private readonly roads: readonly Road[];
    constructor(roads: Road | Road[]) {
        this.roads = Array.isArray(roads) ? roads : [roads];
    }
    roadFor(e: Mob) {
        return this.roads[e.route ?? 0];
    }
    private eligible(e: Mob) {
        return e.hp > 0 && e.s >= 0 && e.s < this.roadFor(e).length;
    }
    private compare(origin: Point, h: Attack, a: Mob, b: Mob) {
        return (
            (h.priority === 'nearest' ? squared(origin, a) - squared(origin, b) : 0) ||
            this.roadFor(a).remainingDistance(a.s) - this.roadFor(b).remainingDistance(b.s) ||
            a.id - b.id
        );
    }
    inCircle(origin: Point, radius: number, enemies: readonly Mob[]) {
        this.hits.length = 0;
        this.seen.clear();
        for (const e of enemies) {
            if (!this.eligible(e) || this.seen.has(e.id) || squared(origin, e) > radius ** 2) continue;
            this.seen.add(e.id);
            this.hits.push(e);
        }
        return this.hits;
    }
    selectTarget(origin: Point, h: Attack, enemies: readonly Mob[]) {
        const r2 = effectiveReach(h) ** 2;
        let best: Mob | undefined;
        for (const e of enemies)
            if (
                this.eligible(e) &&
                squared(origin, e) <= r2 &&
                (!best || this.compare(origin, h, e, best) < 0)
            )
                best = e;
        return best;
    }
    resolveHits(origin: Point, h: Attack, target: Mob, enemies: readonly Mob[]) {
        const list = this.hits;
        list.length = 0;
        if (
            !this.eligible(target) ||
            squared(origin, target) > effectiveReach(h) ** 2 ||
            !enemies.includes(target)
        )
            return list;
        if (h.shape !== 'single' && h.limit > 1) {
            const center = h.center === 'self' ? origin : target;
            const axis = h.shape === 'strip' ? direction(origin, target) : undefined;
            const projection = (e: Mob) => (e.x - origin.x) * axis!.x + (e.y - origin.y) * axis!.y;
            this.seen.clear();
            this.seen.add(target.id);
            for (const e of enemies) {
                if (this.seen.has(e.id) || !this.eligible(e) || squared(origin, e) > h.reach ** 2) continue;
                if (h.shape === 'area') {
                    if (squared(center, e) > h.radius ** 2) continue;
                } else {
                    const along = projection(e);
                    const across = (e.x - origin.x) * axis!.y - (e.y - origin.y) * axis!.x;
                    if (along <= 0 || along > h.length || Math.abs(across) > h.width / 2) continue;
                }
                this.seen.add(e.id);
                list.push(e);
            }
            if (axis) list.sort((a, b) => projection(a) - projection(b) || a.id - b.id);
            else list.sort((a, b) => this.compare(origin, h, a, b));
            if (list.length >= h.limit) list.length = h.limit - 1;
        }
        list.unshift(target);
        return list;
    }
}
