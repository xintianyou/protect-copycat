import type { Rules } from './Battle';
import { effectiveReach } from './Targeting';

export type Point = { x: number; y: number };
type PathNode = Point & { nodeId: string; type?: 'line' | 'quadratic'; control?: Point };
type Post = Point & { slotId: string; enabled: boolean; radius: number; zone: string };
export interface MapConfig {
    mapId: string;
    name: string;
    chapterId: number;
    unlockCondition: 'stage';
    exclusiveStageId?: string;
    backgroundRef: string;
    backgroundBundle?: string;
    heroRadius?: number;
    artRefs: { gate: string; slot: string };
    size: { width: number; height: number };
    entranceNodeId: string;
    gateNodeId: string;
    path: {
        width: number;
        nodes: PathNode[];
        loop?: { fromNodeId: string; toNodeId: string; laps: number };
        branch?: { fromNodeId: string; toNodeId: string; via: PathNode[] };
        additionalRoutes?: { entranceNodeId: string; nodes: PathNode[] }[];
    };
    slots: Post[];
    specialRules: { type: 'mud'; fromNodeId: string; toNodeId: string; slowPercent: number }[];
}
type Waypoint = Point & { s: number };
const positive = (n: number) => Number.isFinite(n) && n > 0;
const valid = (p: Point) => p && Number.isFinite(p.x) && Number.isFinite(p.y);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const cross = (a: Point, b: Point, p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
function segmentDistance(p: Point, a: Point, b: Point) {
    const dx = b.x - a.x,
        dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function intersects(a: Point, b: Point, c: Point, d: Point) {
    return (
        Math.max(a.x, b.x) >= Math.min(c.x, d.x) &&
        Math.max(c.x, d.x) >= Math.min(a.x, b.x) &&
        Math.max(a.y, b.y) >= Math.min(c.y, d.y) &&
        Math.max(c.y, d.y) >= Math.min(a.y, b.y) &&
        cross(a, b, c) * cross(a, b, d) <= 0 &&
        cross(c, d, a) * cross(c, d, b) <= 0
    );
}

// Rendering, movement and clearance all use this same arc-length table.
export class Road {
    readonly points: Waypoint[] = [];
    get length() {
        return this.points[this.points.length - 1].s;
    }
    readonly mud: { start: Waypoint; end: Waypoint; slowPercent: number }[] = [];
    constructor(nodes: PathNode[], loop?: MapConfig['path']['loop'], rules: MapConfig['specialRules'] = []) {
        if (!Array.isArray(nodes) || nodes.length < 2) throw Error('path.nodes 缺少通路');
        const offsets: number[] = [];
        const ids = new Set<string>();
        for (let i = 0; i < nodes.length; i++) {
            offsets.push(this.points.length);
            const n = nodes[i],
                a = nodes[i - 1];
            const key = 'path.nodes[' + i + ']';
            if (!valid(n) || !n.nodeId || ids.has(n.nodeId)) throw Error(key + ' 坐标或 nodeId 无效');
            ids.add(n.nodeId);
            if (!i) {
                if (n.type || n.control) throw Error(key + ' 入口不能有前段');
                this.points.push({ x: n.x, y: n.y, s: 0 });
                continue;
            }
            if (!positive(distance(a, n))) throw Error(key + ' 零长度段');
            if (n.type === 'line' && !n.control) this.append(n);
            else if (n.type === 'quadratic' && n.control && valid(n.control)) {
                const c = n.control;
                if (cross(a, n, c) === 0 && segmentDistance(c, a, n) > 1e-8) throw Error(key + ' 曲段折返');
                // Max deviation of a quadratic from its chord scales as 1 / steps².
                const bend = Math.hypot(a.x - 2 * c.x + n.x, a.y - 2 * c.y + n.y);
                const steps = Math.max(1, Math.ceil(Math.sqrt(bend / (4 * 0.05))));
                if (!Number.isFinite(steps) || steps > 4096) throw Error(key + ' control 超限');
                for (let j = 1; j <= steps; j++) {
                    const t = j / steps,
                        u = 1 - t;
                    this.append({
                        x: u * u * a.x + 2 * u * t * c.x + t * t * n.x,
                        y: u * u * a.y + 2 * u * t * c.y + t * t * n.y,
                    });
                }
            } else throw Error(key + ' type 或 control 无效');
        }
        const pts = this.points;
        let start = -1,
            end = -1;
        if (loop !== undefined) {
            if (!loop || !Number.isInteger(loop.laps) || loop.laps < 1 || loop.laps > 3)
                throw Error('path.loop 圈数须为 1 到 3');
            const from = nodes.findIndex((n) => n.nodeId === loop.fromNodeId);
            const to = nodes.findIndex((n) => n.nodeId === loop.toNodeId);
            if (from < 1 || to <= from || to >= nodes.length - 1 || distance(nodes[from], nodes[to]) !== 0)
                throw Error('path.loop 必须在同一路口闭合并保留出口');
            start = offsets[from + 1] - 1;
            end = offsets[to + 1] - 1;
        }
        // Only the four segments incident to the declared junction may meet twice.
        for (let j = 3; j < pts.length; j++) {
            for (let i = 1; i < j - 1; i++) {
                const a = pts[i - 1],
                    b = pts[i],
                    c = pts[j - 1],
                    d = pts[j];
                if (!intersects(a, b, c, d)) continue;
                if ((i === start || i === start + 1) && (j === end || j === end + 1)) {
                    const u = i === start ? a : b,
                        v = j === end ? c : d;
                    if (segmentDistance(u, c, d) > 0 && segmentDistance(v, a, b) > 0) continue;
                }
                throw Error('path.nodes 道路自交或成环');
            }
        }
        // Unroll once at load time. Travel and targeting keep one increasing distance.
        if (loop && loop.laps > 1) {
            const tail = pts.splice(end + 1);
            const lap = pts.slice(start + 1);
            const length = pts[end].s - pts[start].s;
            for (let i = 1; i < loop.laps; i++) for (const p of lap) pts.push({ ...p, s: p.s + i * length });
            for (const p of tail) pts.push({ ...p, s: p.s + (loop.laps - 1) * length });
        }
        for (const rule of rules) {
            const i = nodes.findIndex((n) => n.nodeId === rule?.fromNodeId);
            const a = nodes[i],
                b = nodes[i + 1];
            if (
                rule?.type !== 'mud' ||
                !Number.isInteger(rule.slowPercent) ||
                rule.slowPercent <= 0 ||
                rule.slowPercent >= 100 ||
                !a ||
                !b ||
                b.nodeId !== rule.toNodeId ||
                b.type !== 'line' ||
                (a.x !== b.x && a.y !== b.y)
            )
                throw Error('specialRules 泥地须为水平或垂直直道，减速 1～99%');
            for (let j = 1; j < pts.length; j++) {
                if (distance(a, pts[j - 1]) === 0 && distance(b, pts[j]) === 0)
                    this.mud.push({ start: pts[j - 1], end: pts[j], slowPercent: rule.slowPercent });
            }
        }
    }
    private append(p: Point) {
        const pts = this.points,
            a = pts[pts.length - 1],
            prev = pts[pts.length - 2];
        const len = distance(a, p);
        if (
            !positive(len) ||
            (prev &&
                cross(prev, a, p) === 0 &&
                (p.x - a.x) * (a.x - prev.x) + (p.y - a.y) * (a.y - prev.y) < 0)
        )
            throw Error('path.nodes 道路退化或折返');
        pts.push({ x: p.x, y: p.y, s: a.s + len });
    }
    inMud(s: number) {
        return this.mud.some(({ start, end }) => s >= start.s && s < end.s);
    }
    // Spend the frame's normal-speed travel budget only at the local rate.
    travel(s: number, budget: number) {
        for (const { start, end, slowPercent } of this.mud) {
            if (s >= end.s) continue;
            if (s + budget <= start.s) break;
            if (s < start.s) {
                budget -= start.s - s;
                s = start.s;
            }
            const rate = 1 - slowPercent / 100;
            const cost = (end.s - s) / rate;
            if (budget <= cost) return s + budget * rate;
            budget -= cost;
            s = end.s;
        }
        return this.advance(s, budget);
    }
    advance(s: number, distance: number) {
        return Math.min(this.length, s + Math.max(0, distance));
    }
    remainingDistance(s: number) {
        return Math.max(0, this.length - s);
    }
    sample(s: number, out: Point = { x: 0, y: 0 }) {
        const pts = this.points;
        let lo = 0,
            hi = pts.length - 1;
        while (hi - lo > 1) {
            const mid = (hi + lo) >>> 1;
            if (pts[mid].s > s) hi = mid;
            else lo = mid;
        }
        const a = pts[lo],
            b = pts[hi],
            t = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s)));
        out.x = a.x + t * (b.x - a.x);
        out.y = a.y + t * (b.y - a.y);
        return out;
    }
    clearance(p: Point) {
        let nearest = Infinity;
        for (let i = 1; i < this.points.length; i++)
            nearest = Math.min(nearest, segmentDistance(p, this.points[i - 1], this.points[i]));
        return nearest;
    }
}

export function resolveMap(c: Rules, stage: Rules['stages'][number]) {
    const { mapId, levelId } = stage;
    try {
        const map = c.maps?.find((m) => m.mapId === mapId);
        if (!mapId || !map || new Set(c.maps.map((m) => m.mapId)).size !== c.maps.length)
            throw Error('mapId 缺失或重复');
        if (!map.name) throw Error('name 缺失');
        if (
            !c.stages.some((s) => s.chapter === map.chapterId) ||
            map.chapterId > stage.chapter ||
            map.unlockCondition !== 'stage' ||
            !Array.isArray(map.specialRules) ||
            map.specialRules.length > 1
        )
            throw Error('chapterId、unlockCondition 或 specialRules 错误');
        if (
            map.exclusiveStageId !== undefined &&
            (map.exclusiveStageId !== levelId || map.chapterId !== stage.chapter)
        )
            throw Error('exclusiveStageId 或 chapterId 与专属关卡不符');
        if (!map.backgroundRef) throw Error('backgroundRef 缺失');
        if (!map.artRefs?.gate) throw Error('artRefs.gate 缺失');
        if (!map.artRefs.slot) throw Error('artRefs.slot 缺失');
        // SceneAssets indexes both bundles by sprite name.
        if (map.backgroundRef === map.artRefs.gate || map.backgroundRef === map.artRefs.slot)
            throw Error('backgroundRef 与 artRefs 重名');
        if (map.heroRadius !== undefined && !positive(map.heroRadius)) throw Error('heroRadius 必须为正数');
        const { size, path } = map;
        if (
            !positive(size?.width) ||
            !positive(size?.height) ||
            !positive(path?.width) ||
            c.enemies.some((e, i) => stage.waves.some((w) => w[i] > 0) && e.size > path.width)
        )
            throw Error('size 或 path.width 无法通行');
        const fits = (p: Point, r: number) =>
            p.x >= r && p.y >= r && p.x <= size.width - r && p.y <= size.height - r;
        const { additionalRoutes = [] } = path;
        if (!Array.isArray(additionalRoutes)) throw Error('path.additionalRoutes 格式错误');
        if (path.loop !== undefined && (additionalRoutes.length || path.branch !== undefined))
            throw Error('path.loop 需要单入口且不能分叉');
        if (map.specialRules.length && (additionalRoutes.length || path.branch))
            throw Error('specialRules 泥地需要单一路线');
        const entries = new Set<string>();
        const starts: Point[] = [];
        const roads = [{ entranceNodeId: map.entranceNodeId, nodes: path.nodes }, ...additionalRoutes].map(
            ({ entranceNodeId, nodes }) => {
                const route = new Road(nodes, path.loop, map.specialRules);
                const entry = nodes[0],
                    end = nodes[nodes.length - 1];
                if (
                    entry.nodeId !== entranceNodeId ||
                    end.nodeId !== map.gateNodeId ||
                    entries.has(entranceNodeId) ||
                    starts.some((p) => distance(p, entry) < path.width) ||
                    distance(end, path.nodes[path.nodes.length - 1]) !== 0
                )
                    throw Error('entranceNodeId 或 gateNodeId 错误');
                entries.add(entranceNodeId);
                starts.push(entry);
                if (
                    route.points.some((p) => !fits(p, path.width / 2)) ||
                    !route.points.some((p) => Math.abs(cross(entry, end, p)) > 1e-6)
                )
                    throw Error('path.nodes 越界或缺少转弯');
                return route;
            },
        );
        const entrances = roads.length;
        if (path.branch !== undefined) {
            const branch = path.branch;
            if (!branch || entrances !== 1 || !Array.isArray(branch.via) || !branch.via.length)
                throw Error('path.branch 需要单入口和分支节点');
            const from = path.nodes.findIndex((n) => n.nodeId === branch.fromNodeId);
            const to = path.nodes.findIndex((n) => n.nodeId === branch.toNodeId);
            if (from < 1 || to <= from || to >= path.nodes.length - 1 || path.nodes[to].type !== 'line')
                throw Error('path.branch 分叉或汇合节点错误');
            // Share both trunks by construction. Each enemy keeps one continuous arc length.
            const alternate = new Road([
                ...path.nodes.slice(0, from + 1),
                ...branch.via,
                ...path.nodes.slice(to),
            ]);
            if (alternate.points.some((p) => !fits(p, path.width / 2))) throw Error('path.branch 越界');
            const arm = (via: PathNode[]) =>
                new Road([
                    { nodeId: branch.fromNodeId, x: path.nodes[from].x, y: path.nodes[from].y },
                    ...via,
                    path.nodes[to],
                ]).points;
            const left = arm(path.nodes.slice(from + 1, to)),
                right = arm(branch.via);
            for (let i = 1; i < left.length; i++)
                for (let j = 1; j < right.length; j++) {
                    const a = left[i - 1],
                        b = left[i],
                        c = right[j - 1],
                        d = right[j];
                    if (!intersects(a, b, c, d)) continue;
                    if (i === 1 && j === 1 && segmentDistance(b, c, d) > 0 && segmentDistance(d, a, b) > 0)
                        continue;
                    if (
                        i === left.length - 1 &&
                        j === right.length - 1 &&
                        segmentDistance(a, c, d) > 0 &&
                        segmentDistance(c, a, b) > 0
                    )
                        continue;
                    throw Error('path.branch 支路交叉或重叠');
                }
            roads.push(alternate);
        }
        const road = roads[0],
            gate = path.nodes[path.nodes.length - 1];
        const overrides = stage.slotOverrides ?? {};
        if (typeof overrides !== 'object' || Array.isArray(overrides)) throw Error('slotOverrides 格式错误');
        if (
            !Array.isArray(map.slots) ||
            new Set(map.slots.map((s) => s.slotId)).size !== map.slots.length ||
            map.slots.some(
                (s) =>
                    !valid(s) ||
                    !s.slotId ||
                    !s.zone ||
                    typeof s.enabled !== 'boolean' ||
                    !positive(s.radius) ||
                    !fits(s, s.radius),
            )
        )
            throw Error('slots 格位 ID、坐标或占地错误');
        for (const id of Object.keys(overrides))
            if (typeof overrides[id] !== 'boolean' || !map.slots.some((s) => s.slotId === id))
                throw Error('slotOverrides.' + id);
        const slots = map.slots
            .filter((s) => overrides[s.slotId] ?? s.enabled)
            .map((s) => ({ ...s, enabled: true }));
        if (!slots.length) throw Error('slots 无可用格');
        const distances = slots.map((s) => Math.min(...roads.map((r) => r.clearance(s))));
        slots.forEach((s, i) => {
            if (
                distances[i] < s.radius + path.width / 2 ||
                slots.some((p, j) => j < i && distance(s, p) <= s.radius + p.radius)
            )
                throw Error('slots.' + s.slotId + ' 与道路或其他格重叠');
        });
        for (const hero of c.heroes) {
            const reach = effectiveReach(hero);
            if (
                roads.some((r) => !slots.some((s) => r.clearance(s) < reach)) ||
                (hero.priority === 'gate' && !slots.some((p) => distance(p, gate) <= reach))
            )
                throw Error('slots 无法覆盖道路或寨门末段 ' + hero.heroId);
        }
        return { map, road, roads, entrances, slots, distances };
    } catch (err) {
        throw Error(
            '关卡 ' + levelId + ' 地图 ' + mapId + ' · ' + (err instanceof Error ? err.message : String(err)),
        );
    }
}
