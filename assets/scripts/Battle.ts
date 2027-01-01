import { Challenge, Quest, validateQuests } from './Quests';
import { validateTraining } from './Training';
import { maxSilver, validateGrowth, Village } from './Growth';
import { activeBond, Bond, validateBonds } from './BondSystem';
import { MapConfig, resolveMap } from './BattleMap';
import { Attack, Targeting, effectiveReach, validAttack } from './Targeting';
// The original five columns keep their positions, including boss at index 4.
type BaseWave = [number, number, number, number, number];
type Wave =
    | BaseWave
    | [...BaseWave, number]
    | [...BaseWave, number, number]
    | [...BaseWave, number, number, number];
const baseColumns = ['soldier', 'armor', 'cavalry', 'elite', 'boss'];
const columns = [...baseColumns, 'siege', 'archer', 'blade'];
type Power = { name: string; desc: string; value: number };
type AdviserEffect = 'gold' | 'damage' | 'shield' | 'attackSpeed' | 'pierce';
type BuffEffect = 'shield' | 'gold' | 'melee' | 'slow' | 'rangedSpeed' | 'freeRecruit' | 'specialDamage';
type Buff = Power & { id: string; excludes: string[]; stackable: boolean } & (
        | { effect: BuffEffect }
        | { effect: 'mergeBurst'; radius: number }
    );
type Hero = Attack & {
    heroId: string;
    training: { title: string; story: string; attack: number };
    shockLevel?: number;
    trainingLevel?: number;
    attack: 'shock' | 'pierce' | 'strike' | 'arrow' | 'axes' | 'rapid' | 'heavy';
    sprite: string;
    portrait: string;
    quality: string | null;
    baseHp: number | null;
    unlock: 'initial' | 'training';
    description: string;
    animation: string | null;
    audio: string | null;
    name: string;
    skill: string;
    weight: number;
    damage: number;
    interval: number;
    bonus?: number;
    melee: boolean;
    slow?: number;
    duration?: number;
};
export interface Rules {
    tuning?: Record<string, number>;
    version: number;
    challenge?: Challenge;
    quests: Quest[];
    village: Village;
    openingShield?: number;
    shockMastery: { costs: number[]; radiusPerLevel: number };
    trainingCosts: number[];
    gate: number;
    initial: number;
    price: number;
    refund: number;
    cap: number;
    growth: number;
    maps: MapConfig[];
    reserve: number;
    recruitPool: string[];
    reservePool: string[];
    waveColumns: string[];
    buffPool: string[];
    heroes: Hero[];
    enemies: {
        enemyId: string;
        sprite: string;
        size: number;
        attack: number;
        shotRange?: number;
        windup?: number;
        sprintMultiplier?: number;
        ability: string;
        animation: string | null;
        effect: string | null;
        name: string;
        hp: number;
        speed: number;
        armor: number;
        hit: number;
        reward: number;
    }[];
    buffs: Buff[];
    adviserPool: string[];
    campaign: string[];
    advisers: (Power & { id: string; effect: AdviserEffect })[];
    bonds: Bond[];
    choiceAfter: number[];
    breakTime: number;
    stages: {
        levelId: string;
        chapter: number;
        requires: string | null;
        bossId: string;
        mapId: string;
        slotOverrides?: Record<string, boolean>;
        firstRewards: { resourceId: string; amount: number }[];
        repeatRewards: { resourceId: string; amount: number }[];
        recommendedPower: number | null;
        name: string;
        hp: number;
        hpGrowth?: number;
        bossScale?: number;
        span: number;
        marchSpeed?: number;
        waves: Wave[];
    }[];
}
export interface Unit {
    id: number;
    kind: number;
    level: number;
    cd: number;
}
export interface Mob {
    route?: number;
    id: number;
    kind: number;
    s: number;
    x: number;
    y: number;
    hp: number;
    max: number;
    slow: number;
    left: number;
    windupLeft?: number;
}
type Mode = 'ready' | 'fight' | 'break' | 'choice' | 'win' | 'loss';
type Spawn = { at: number; kind: number; route?: number };
export const percent = (value: number) => Number((value * 100).toFixed(2)) + '%';
export function describe(power: Power) {
    const desc = 'radius' in power ? power.desc.replace('{radius}', String(power.radius)) : power.desc;
    return desc.replace('{value}', String(power.value)).replace('{percent}', percent(power.value));
}
export function skillText(hero: Hero) {
    return hero.bonus ? hero.skill + ' · 对精英和首领 +' + percent(hero.bonus - 1) : hero.skill;
}
// Resolve IDs at load time. Runtime indices refer to the configured pool / wave columns.
function resolve<T>(rows: T[], order: string[], id: (r: T) => string) {
    const map = new Map(rows.map((r) => [id(r), r]));
    if (map.size !== rows.length || !order.length || new Set(order).size !== order.length)
        throw Error('配置 ID 重复或空池');
    return order.map((key) => {
        const row = map.get(key);
        if (!key || !row) throw Error('缺失配置引用 ' + key);
        return row;
    });
}
const positive = (n: number) => Number.isFinite(n) && n > 0;
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
function eligible(candidate: Buff, chosen: Buff) {
    return (
        (candidate.id !== chosen.id || candidate.stackable) &&
        !candidate.excludes.includes(chosen.id) &&
        !chosen.excludes.includes(candidate.id)
    );
}
function validateTuning(c: Omit<Rules, 'maps'>) {
    if (c.tuning === undefined) return;
    if (!c.tuning || typeof c.tuning !== 'object' || Array.isArray(c.tuning)) throw Error('tuning');
    const limits = new Map<string, number>();
    for (const scope of [
        'global',
        'endless',
        ...Array.from({ length: 5 }, (_, i) => 'chapter' + (i + 1)),
        ...c.campaign,
    ]) {
        for (const stat of [
            'normal.hp',
            'elite.hp',
            'boss.hp',
            'speed',
            'armor',
            'reward',
            ...c.heroes.map((h) => h.heroId + '.damage'),
        ])
            limits.set(scope + '.' + stat, 10);
    }
    for (const stage of [...c.stages, endlessLevel]) {
        limits.set(stage.levelId + '.bossAt', stage.span);
        limits.set(stage.levelId + '.interval', 60);
    }
    for (const b of c.buffs) limits.set('weight.' + b.id, 10000);
    for (const key of ['linear', 'quadratic', 'bossQuadratic', 'threshold'])
        limits.set('endless.' + key, 100);
    limits.set('trainingLimit', 3);
    limits.set('endless.milestoneSilver', maxSilver);
    limits.set('endless.bossSilver', maxSilver);
    for (const [key, n] of Object.entries(c.tuning)) {
        if (
            !limits.has(key) ||
            !Number.isFinite(n) ||
            n < 0 ||
            n > limits.get(key)! ||
            (!n &&
                !key.endsWith('.bossAt') &&
                ![
                    'endless.linear',
                    'endless.quadratic',
                    'endless.bossQuadratic',
                    'endless.threshold',
                ].includes(key)) ||
            ((key === 'trainingLimit' || key.endsWith('Silver')) && !Number.isInteger(n))
        )
            throw Error('tuning.' + key);
    }
}
// Menu data and shared combat definitions. No map or wave traversal here.
export function validateCatalog(raw: Omit<Rules, 'maps'>): Rules {
    if (
        raw.recruitPool.length !== 5 ||
        !Array.isArray(raw.reservePool) ||
        raw.reservePool.length !== 2 ||
        raw.heroes.length !== raw.recruitPool.length + raw.reservePool.length ||
        raw.heroes.some(
            (h) =>
                h.weight !== 1 || h.unlock !== (raw.recruitPool.includes(h.heroId) ? 'initial' : 'training'),
        )
    )
        throw Error('出战阵容或解锁配置错误');
    validateTuning(raw);
    const c = {
        ...raw,
        maps: [],
        advisers: resolve(raw.advisers, raw.adviserPool, (a) => a.id),
        stages: resolve(raw.stages, raw.campaign, (s) => s.levelId),
        heroes: resolve(raw.heroes, [...raw.recruitPool, ...raw.reservePool], (h) => h.heroId),
        enemies: resolve(raw.enemies, raw.waveColumns, (e) => e.enemyId),
        buffs: resolve(raw.buffs, raw.buffPool, (b) => b.id),
    };
    validateGrowth(c);
    validateTraining(c);
    validateQuests(c);
    // Archived balance replays before config 68 use partial bond catalogs.
    validateBonds(c.bonds, [...c.recruitPool, ...c.reservePool], !(c.version < 68));
    if (
        c.advisers.some(
            (a) =>
                !positive(a.value) ||
                (a.effect === 'shield' || a.effect === 'pierce'
                    ? !natural(a.value)
                    : !['gold', 'damage', 'attackSpeed'].includes(a.effect)),
        ) ||
        c.stages.some(
            (s, i) => s.requires !== (i ? c.campaign[i - 1] : null) || !natural(s.chapter) || !s.chapter,
        )
    )
        throw Error('军师、羁绊或关卡引用错误');
    if (
        !natural(c.gate) ||
        !c.gate ||
        !natural(c.reserve) ||
        !c.reserve ||
        !natural(c.cap) ||
        !c.cap ||
        !positive(c.growth) ||
        !positive(c.breakTime) ||
        ![c.initial, c.refund, c.price].every(natural)
    )
        throw Error('战场或经济参数错误');
    if (
        c.waveColumns.length < baseColumns.length ||
        c.waveColumns.some((id, i) => id !== columns[i]) ||
        c.enemies.some(
            (e) =>
                !e.sprite ||
                !positive(e.size) ||
                !natural(e.armor) ||
                !natural(e.reward) ||
                !positive(e.speed) ||
                !positive(e.hp) ||
                !natural(e.hit) ||
                e.ability !==
                    (e.enemyId === 'boss'
                        ? 'breakGate'
                        : e.enemyId === 'archer'
                          ? 'shootGate'
                          : e.enemyId === 'blade'
                            ? 'sprint'
                            : 'leak') ||
                (e.ability === 'sprint' && (!positive(e.sprintMultiplier!) || e.sprintMultiplier! <= 1)) ||
                (e.ability === 'shootGate' &&
                    (!natural(e.attack) || !e.attack || !positive(e.shotRange!) || !positive(e.windup!))),
        ) ||
        c.heroes.some(
            (h) =>
                !h.sprite ||
                !h.portrait ||
                !h.description ||
                !validAttack(h) ||
                h.melee !== (h.attack !== 'arrow' && h.attack !== 'pierce') ||
                ![h.interval, h.damage, h.reach].every(positive) ||
                !['shock', 'pierce', 'strike', 'arrow', 'axes', 'rapid', 'heavy'].includes(h.attack) ||
                (h.attack === 'shock' &&
                    (h.shape !== 'area' ||
                        h.center !== 'target' ||
                        !positive(h.duration!) ||
                        !positive(h.slow!) ||
                        h.slow! >= 1)) ||
                (h.attack === 'axes' && (h.shape !== 'area' || h.center !== 'self')) ||
                (h.attack === 'pierce' && h.shape !== 'strip') ||
                ((h.attack === 'rapid' || h.attack === 'heavy') &&
                    (h.priority !== 'nearest' || h.bonus !== undefined || h.shape !== 'single')) ||
                ((h.attack === 'strike' || h.attack === 'arrow') && h.shape !== 'single') ||
                (h.attack === 'strike' && !positive(h.bonus!)),
        )
    )
        throw Error('角色数值、能力或资源错误');
    if (
        c.choiceAfter.some((w, i) => !natural(w) || !w || (i > 0 && w <= c.choiceAfter[i - 1])) ||
        c.buffs.length < 2 + c.choiceAfter.length ||
        c.buffs.some(
            (b) =>
                !positive(b.value) ||
                ![
                    'shield',
                    'gold',
                    'melee',
                    'slow',
                    'rangedSpeed',
                    'freeRecruit',
                    'mergeBurst',
                    'specialDamage',
                ].includes(b.effect) ||
                (b.effect === 'mergeBurst' &&
                    (!positive(b.radius) || !natural(b.value) || b.stackable !== false)) ||
                (b.effect === 'freeRecruit' && (b.value !== 1 || b.stackable !== false)) ||
                (b.effect === 'specialDamage' && b.stackable !== false) ||
                (b.effect === 'slow' && b.value >= 1) ||
                b.excludes.some((id) => !c.buffPool.includes(id)),
        )
    )
        throw Error('强化配置错误');
    // For two draws, even the most restrictive first pick must leave three choices.
    if (
        c.choiceAfter.length === 2 &&
        c.buffs.some((first) => c.buffs.filter((b) => eligible(b, first)).length < 3)
    )
        throw Error('强化互斥导致候选不足');
    for (const group of [c.heroes, c.enemies, c.stages, c.advisers, c.buffs]) {
        if (!group.length || new Set(group.map((g) => g.name)).size !== group.length)
            throw Error('配置名称重复或为空');
    }
    if (
        c.advisers.length < 2 ||
        c.advisers.length > 5 ||
        !(c.price > c.refund && c.initial >= c.price) ||
        c.enemies.some((e) => !(e.hp > 0 && e.speed > 0 && e.reward >= 0 && e.hit > 0))
    )
        throw Error('战斗数值错误');
    return c;
}

// Both a real battle and the offline validator use exactly the same stage checks.
export function validateStage(c: Rules, stage: Rules['stages'][number]) {
    const fail = (field: string) => {
        throw Error('关卡 ' + stage.levelId + ' 地图 ' + stage.mapId + ' · ' + field + ' 配置错误');
    };
    if (stage.bossId !== 'boss') fail('bossId');
    if (!positive(stage.span)) fail('span');
    if (stage.marchSpeed !== undefined && !positive(stage.marchSpeed)) fail('marchSpeed');
    if (!positive(stage.hp)) fail('hp');
    if (stage.hpGrowth !== undefined && !positive(stage.hpGrowth)) fail('hpGrowth');
    if (stage.bossScale !== undefined && !positive(stage.bossScale)) fail('bossScale');
    if (
        !Array.isArray(stage.waves) ||
        !stage.waves.length ||
        c.choiceAfter.some((n) => n >= stage.waves.length)
    )
        fail('waves');
    stage.waves.forEach((counts, i) => {
        if (
            !Array.isArray(counts) ||
            counts.length < baseColumns.length ||
            counts.length > c.waveColumns.length ||
            !counts.every(natural) ||
            !counts.some((n) => n > 0) ||
            counts[4] !== Number(i === stage.waves.length - 1)
        )
            fail('waves[' + i + '] 人数和首领');
    });
}
function prepareStage(c: Rules, stage: Rules['stages'][number]) {
    validateStage(c, stage);
    return resolveMap(c, stage);
}

export function validate(raw: Rules) {
    const c = validateCatalog(raw);
    c.maps = raw.maps;
    for (const stage of c.stages) prepareStage(c, stage);
    return c;
}
export function randomStream(seed: number) {
    let n = seed >>> 0;
    return () => {
        n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
        return n / 4294967296;
    };
}
// Spread each type across the wave, sharing the same entrance.
function schedule(counts: Wave, span: number, field: ReturnType<typeof resolveMap>, wave: number): Spawn[] {
    const { entrances, roads } = field;
    const arr: Spawn[] = [];
    counts.forEach((count, kind) => {
        for (let i = 0; i < count; i++) arr.push({ at: (i + 0.5) / count, kind });
    });
    arr.sort((a, b) => a.at - b.at || a.kind - b.kind);
    // One wave budget shared across simultaneous batches. Rotate the lead entrance.
    const batches = Math.ceil(arr.length / entrances);
    arr.forEach((s, i) => {
        if (roads.length > 1) s.route = (i + wave) % roads.length;
        s.at = (span * Math.floor(i / entrances)) / Math.max(1, batches - 1);
    });
    return arr;
}
// One full cycle covers every enemy type for map validation and scene preloading.
function endlessWave(n: number): BaseWave {
    return [
        Math.min(18, 9 + Math.floor(n / 2)),
        Math.min(8, Math.floor(n / 2)),
        Math.min(8, Math.floor(n / 3)),
        Number(n % 5 === 0),
        Number(n % 10 === 0),
    ];
}
export const endlessLevel: Rules['stages'][number] = {
    levelId: 'endless',
    name: '无限试炼',
    mapId: 's-pass',
    chapter: 1,
    requires: null,
    bossId: 'boss',
    recommendedPower: null,
    firstRewards: [],
    repeatRewards: [],
    hp: 1,
    span: 22,
    waves: Array.from({ length: 10 }, (_, i) => endlessWave(i + 1)),
};
export class Battle {
    battleId?: string;
    mode: Mode = 'ready';
    hidden = false;
    paused = false;
    confirmingAbandon = false;
    reinforceGuide: 'pending' | 'showing' | 'done' = 'pending';
    wave = 0;
    elapsed = 0;
    defendedSeconds = 0;
    time = 0;
    countdown = 0;
    cursor = 0;
    coins: number;
    gate: number;
    shield: number;
    kills = 0;
    earned = 0;
    highest = 1;
    recruits = 0;
    freeRecruits = 0;
    bursts = 0;
    burstHits = 0;
    burstKills = 0;
    leaks = [0];
    arrowHits = 0;
    firstPair = -1;
    firstMerge = -1;
    buffs: number[] = [];
    options: number[] = [];
    slots: (Unit | null)[];
    mobs: Mob[] = [];
    plan: Spawn[] = [];
    private serial = 0;
    private pool: Mob[] = [];
    readonly fieldMap: ReturnType<typeof resolveMap>;
    private targeting: Targeting;
    bossReached = false;
    private bossDead = false;
    private carry = 0;
    onAttack?: (slot: number, target: Mob, kind: number) => void;
    onHit?: (mob: Mob, grouped?: boolean) => void;
    onLeak?: (mob: Mob) => void;
    onArrow?: (mob: Mob, damage: number) => void;
    onKill?: (mob: Mob, gold: number) => void;
    onBoss?: () => void;
    constructor(
        public c: Rules,
        public stage = 0,
        // null denotes the standalone M1 rules without adviser or bond bonuses.
        public adviser: number | null = 0,
        private rng = Math.random,
        readonly endless = false,
    ) {
        this.gate = c.gate;
        this.shield = (c.openingShield ?? 0) + this.adviserBonus('shield');
        this.coins = c.initial;
        this.fieldMap = endless ? resolveMap(c, endlessLevel) : prepareStage(c, this.level);
        this.targeting = new Targeting(this.fieldMap.roads);
        this.slots = Array(this.field + c.reserve).fill(null);
        if (c.tuning) {
            this.c = {
                ...c,
                enemies: c.enemies.map((e) => ({
                    ...e,
                    speed: e.speed * this.scale('speed'),
                    armor: Math.round(e.armor * this.scale('armor')),
                    reward: Math.round(e.reward * this.scale('reward')),
                })),
            };
        }
        this.plan = this.scheduleWave();
    }
    private scale(stat: string) {
        const t = this.c.tuning;
        if (!t) return 1;
        const chapter = 'chapter' + Math.ceil(this.level.chapter / 6);
        return (
            (t['global.' + stat] ?? 1) *
            (this.endless ? 1 : (t[chapter + '.' + stat] ?? 1)) *
            (t[this.level.levelId + '.' + stat] ?? 1)
        );
    }
    minimumDefendedMs(count: number) {
        // Endless populations saturate by wave 24 and then repeat every ten waves.
        const limit = this.endless ? Math.min(count, 34) : count;
        let seconds = (count - 1) * this.c.breakTime;
        for (let i = 0; i < limit; i++) {
            const plan = this.scheduleWave(i);
            const repeats = this.endless && i >= 24 ? 1 + Math.floor((count - 1 - i) / 10) : 1;
            seconds += repeats * Math.max(1 / 30, plan[plan.length - 1].at);
        }
        return Math.floor(seconds * 1000);
    }
    private scheduleWave(index = this.wave) {
        const plan = schedule(this.counts(index), this.level.span, this.fieldMap, index);
        const t = this.c.tuning,
            key = this.level.levelId + '.';
        const interval = t?.[key + 'interval'],
            bossAt = t?.[key + 'bossAt'];
        if (interval || bossAt !== undefined) {
            plan.forEach((s, i) => {
                if (interval) s.at = interval * Math.floor(i / this.fieldMap.entrances);
                if (s.kind === 4 && bossAt !== undefined) s.at = bossAt;
            });
            plan.sort((a, b) => a.at - b.at);
        }
        return plan;
    }
    private drawBuff(ids: number[]) {
        const weights = ids.map((i) => this.c.tuning?.['weight.' + this.c.buffs[i].id] ?? 1);
        let draw = this.rng() * weights.reduce((a, b) => a + b, 0);
        for (let i = 0; i < ids.length; i++) if ((draw -= weights[i]) < 0) return i;
        return ids.length - 1;
    }
    get field() {
        return this.fieldMap.slots.length;
    }
    get road() {
        return this.fieldMap.road;
    }
    stand(slot: number) {
        return this.fieldMap.slots[slot];
    }
    range(slot: number, kind: number) {
        const origin = this.stand(slot),
            attack = this.c.heroes[kind];
        const target = this.targeting.selectTarget(origin, attack, this.mobs);
        return { origin, attack, target, reach: effectiveReach(attack) };
    }
    get level() {
        return this.endless ? endlessLevel : this.c.stages[this.stage];
    }
    private counts(index: number): Wave {
        return this.endless ? endlessWave(index + 1) : this.level.waves[index];
    }
    sprinting(e: Mob) {
        return this.c.enemies[e.kind].ability === 'sprint' && e.hp * 2 <= e.max;
    }
    get forecast() {
        const index = this.mode === 'choice' ? this.wave + 1 : this.wave;
        const counts = this.counts(index);
        const siege = counts[5] ? this.c.enemies[5] : undefined;
        const archer = counts[6] ? this.c.enemies[6] : undefined;
        const blade = counts[7] ? this.c.enemies[7] : undefined;
        const boss = counts[4] > 0;
        const warning = [
            blade ? blade.name + '半血后移速 ×' + blade.sprintMultiplier + ' · 抵门伤害 ' + blade.hit : '',
            boss ? '首领抵达寨门直接失败' : '',
            siege ? siege.name + '每人对寨门造成 ' + siege.hit + ' 点伤害' : '',
            archer ? '弓箭手蓄力 ' + archer.windup + ' 秒射门 · ' + archer.attack + ' 伤害' : '',
        ]
            .filter(Boolean)
            .join(' · ');
        // The scroll already carries the boss warning. Keep mixed threats on one HUD line.
        const hudWarning =
            warning.length <= 32
                ? warning
                : [
                      blade
                          ? blade.name + '半血移速×' + blade.sprintMultiplier + '，抵门伤害' + blade.hit
                          : '',
                      siege ? siege.name + '抵门伤害' + siege.hit : '',
                      archer ? archer.name + '蓄力' + archer.windup + '秒，射门伤害' + archer.attack : '',
                  ]
                      .filter(Boolean)
                      .join(' · ');
        return {
            hudWarning,
            enemies: counts
                .map((n, i) => (n && i !== 4 ? this.c.enemies[i].name : ''))
                .filter(Boolean)
                .join('、'),
            boss,
            archer: !!archer,
            blade: !!blade,
            warning,
        };
    }
    get over() {
        return this.mode === 'win' || this.mode === 'loss';
    }
    get active() {
        return !this.hidden && !this.paused && !this.over && this.mode !== 'choice';
    }
    private bondActive(bond: Bond) {
        return this.adviser !== null && activeBond(bond, this.slots, this.field, this.c.heroes);
    }
    // Distinct active pairs add percentage points before damage rounding.
    private bondBonus(target: Bond['target'], heroId: string) {
        let total = 0;
        for (const bond of this.c.bonds) {
            if (bond.target !== target || (bond.scope === 'members' && !bond.members.includes(heroId)))
                continue;
            if (this.bondActive(bond)) total += bond.bonus;
        }
        return total;
    }
    hasBond(id: string) {
        const bond = this.c.bonds.find((b) => b.id === id);
        return !!bond && this.bondActive(bond);
    }
    private effectiveArmor(armor: number) {
        return Math.max(0, armor - this.adviserBonus('pierce'));
    }
    private adviserBonus(effect: AdviserEffect) {
        if (this.adviser === null) return 0;
        const adviser = this.c.advisers[this.adviser];
        return adviser.effect === effect ? adviser.value : 0;
    }
    get recruitPrice() {
        return this.freeRecruits < this.power('freeRecruit') ? 0 : this.c.price;
    }
    get blocked() {
        if (this.slots.indexOf(null, this.field) < 0) return '储备已满';
        return this.coins < this.recruitPrice ? '铜钱不足' : '';
    }
    hide() {
        this.hidden = true;
        if (this.mode === 'fight' || this.mode === 'break') this.paused = true;
    }
    show() {
        this.hidden = false;
        this.carry = 0;
    }
    recruit() {
        if (!this.active || this.blocked) return false;
        // One independent draw per successful purchase. The catalog can contain more than five heroes.
        const size = this.c.recruitPool.length;
        const kind = Math.floor(this.rng() * size);
        if (!(kind >= 0 && kind < size)) return false;
        if (this.firstPair < 0 && this.slots.some((u) => u?.kind === kind && u.level === 1))
            this.firstPair = this.elapsed;
        this.slots[this.slots.indexOf(null, this.field)] = { id: ++this.serial, kind, level: 1, cd: 0 };
        const price = this.recruitPrice;
        this.coins -= price;
        if (price === 0) this.freeRecruits++;
        this.recruits++;
        return true;
    }
    result(a: number, b: number) {
        const src = this.slots[a],
            to = this.slots[b];
        if (!this.active || !src || a === b || !Number.isInteger(b) || b < 0 || b >= this.slots.length)
            return 'cancel';
        if (!to) return 'move';
        if (src.kind !== to.kind || src.level !== to.level) return 'swap';
        return this.endless || src.level < this.c.cap ? 'merge' : 'cancel';
    }
    burstAt(slot: number) {
        if (!this.active || this.mode !== 'fight' || slot < 0 || slot >= this.field) return;
        for (const i of this.buffs) {
            const buff = this.c.buffs[i];
            if (buff.effect === 'mergeBurst' && buff.value > 0) return buff;
        }
    }
    private burst(slot: number) {
        const buff = this.burstAt(slot);
        if (!buff) return;
        this.bursts++;
        const hero = this.c.heroes[this.slots[slot]!.kind];
        const bonus = this.adviserBonus('damage') + this.bondBonus('area', hero.heroId);
        const base = buff.value + Math.floor(buff.value * bonus);
        const hits = this.targeting.inCircle(this.stand(slot), buff.radius, this.mobs);
        this.burstHits += hits.length;
        for (const e of hits) {
            e.hp -= Math.max(1, base - this.effectiveArmor(this.c.enemies[e.kind].armor));
            this.onHit?.(e);
            if (e.hp <= 0) this.burstKills++;
        }
        if (hits.length) {
            this.collectKills();
            if (!this.mobs.length && this.cursor === this.plan.length) this.finishWave();
        }
    }
    move(a: number, b: number) {
        const action = this.result(a, b);
        if (action === 'cancel') return action;
        const src = this.slots[a]!,
            to = this.slots[b];
        if (action === 'merge' && to) {
            this.slots[a] = null;
            this.mergeAt(b, to, src.cd);
        } else {
            this.slots[b] = src;
            this.slots[a] = to;
        }
        return action;
    }
    get canReinforce() {
        return this.endless && this.wave >= 10;
    }
    // A guaranteed matching recruit costs twice its equivalent in level-one draws.
    reinforcementPrice(unit: Unit) {
        return this.c.price * 2 ** unit.level;
    }
    reinforce(slot: number, id: number) {
        const unit = this.slots[slot];
        if (!this.active || !this.canReinforce || !unit || unit.id !== id) return false;
        const price = this.reinforcementPrice(unit);
        if (!Number.isSafeInteger(price) || this.coins < price) return false;
        this.coins -= price;
        this.recruits++;
        this.reinforceGuide = 'done';
        this.mergeAt(slot, unit, 0);
        return true;
    }
    private mergeAt(slot: number, target: Unit, sourceCooldown: number) {
        const level = target.level + 1;
        this.slots[slot] = {
            id: ++this.serial,
            kind: target.kind,
            level,
            cd: Math.max(sourceCooldown, target.cd),
        };
        this.highest = Math.max(this.highest, level);
        if (this.firstMerge < 0) this.firstMerge = this.elapsed;
        this.burst(slot);
    }
    dismiss(i: number) {
        if (!this.active || i < this.field || !this.slots[i]) return false;
        if (
            this.mode === 'ready' &&
            this.coins + this.c.refund < this.c.price &&
            this.slots.filter(Boolean).length === 1
        )
            return false;
        this.slots[i] = null;
        this.coins += this.c.refund;
        return true;
    }
    start() {
        if (!this.active || this.mode !== 'ready' || !this.slots.slice(0, this.field).some(Boolean))
            return false;
        this.mode = 'fight';
        return true;
    }
    private nextWave() {
        this.wave++;
        this.leaks.push(0);
        this.plan = this.scheduleWave();
        this.cursor = this.time = 0;
        this.mode = 'break';
        this.countdown = this.c.breakTime;
    }
    choose(i: number) {
        if (this.hidden || this.mode !== 'choice' || !this.options.includes(i)) return false;
        const buff = this.c.buffs[i];
        if (buff.effect === 'shield') this.shield += buff.value;
        if (buff.effect === 'rangedSpeed') {
            // Preserve cooldown progress, including units temporarily in reserve.
            const rate = this.attackRate(false);
            for (const u of this.slots)
                if (u && !this.c.heroes[u.kind].melee) u.cd *= rate / (rate + buff.value);
        }
        this.buffs.push(i);
        this.options = [];
        this.nextWave();
        return true;
    }
    private finishWave() {
        this.defendedSeconds = this.elapsed;
        if (!this.endless && this.wave === this.level.waves.length - 1) {
            this.mode = this.bossDead ? 'win' : 'loss';
        } else if (this.c.choiceAfter.includes(this.wave + 1)) {
            const ids = this.c.buffs
                .map((_, i) => i)
                .filter((i) => this.buffs.every((j) => eligible(this.c.buffs[i], this.c.buffs[j])));
            while (ids.length && this.options.length < 3)
                this.options.push(ids.splice(this.drawBuff(ids), 1)[0]);
            this.mode = 'choice';
        } else this.nextWave();
    }
    tick(dt: number) {
        if (!this.active || this.mode === 'ready') return;
        this.carry += Math.min(0.25, Math.max(0, dt));
        const step = 1 / 30;
        while (this.carry >= step && this.active) {
            this.carry -= step;
            this.elapsed += step;
            if (this.mode === 'break') {
                this.countdown -= step;
                if (this.countdown <= 0) this.mode = 'fight';
            } else this.fight(step);
        }
    }
    private campaignScale(kind: number) {
        const { hp, hpGrowth = 0, bossScale = 1, waves } = this.level;
        if (kind === 4) return hp * bossScale;
        // Preserve the opening and reach the configured increase on the final wave.
        return hp * (1 + hpGrowth * (this.wave / Math.max(1, waves.length - 1)));
    }
    private spawn(s: Spawn) {
        const scale = this.endless
            ? 1 +
              (this.c.tuning?.['endless.linear'] ?? 0.055) * this.wave +
              (s.kind === 4
                  ? (this.c.tuning?.['endless.bossQuadratic'] ?? 0.025)
                  : (this.c.tuning?.['endless.quadratic'] ?? 0.1)) *
                  Math.max(0, this.wave - (this.c.tuning?.['endless.threshold'] ?? 19)) ** 2
            : this.campaignScale(s.kind);
        const hp = Math.max(
            1,
            Math.round(
                this.c.enemies[s.kind].hp *
                    scale *
                    this.scale(s.kind === 4 ? 'boss.hp' : s.kind === 3 ? 'elite.hp' : 'normal.hp'),
            ),
        );
        const mob = this.pool.pop() || ({} as Mob);
        Object.assign(mob, {
            id: ++this.serial,
            kind: s.kind,
            route: s.route,
            s: 0,
            hp,
            max: hp,
            slow: 0,
            left: 0,
            windupLeft: undefined,
        });
        this.targeting.roadFor(mob).sample(0, mob);
        this.mobs.push(mob);
        if (s.kind === 4) this.onBoss?.();
    }
    private power(effect: BuffEffect) {
        let sum = 0;
        for (const i of this.buffs) if (this.c.buffs[i].effect === effect) sum += this.c.buffs[i].value;
        return sum;
    }
    private attackRate(melee: boolean) {
        return 1 + this.adviserBonus('attackSpeed') + (melee ? 0 : this.power('rangedSpeed'));
    }
    private fight(dt: number) {
        this.time += dt;
        while (this.cursor < this.plan.length && this.plan[this.cursor].at <= this.time)
            this.spawn(this.plan[this.cursor++]);
        const melee = this.power('melee');
        for (let i = 0; i < this.field; i++) {
            const u = this.slots[i];
            if (!u) continue;
            // Exact multiples such as 0.4 s can leave a sub-nanosecond residue after 12 steps.
            u.cd = u.cd <= dt + 1e-9 ? 0 : u.cd - dt;
            if (!u.cd) {
                const h = this.c.heroes[u.kind];
                const bonus =
                    (h.melee ? melee : 0) +
                    this.bondBonus(h.melee ? 'melee' : 'ranged', h.heroId) +
                    (h.shape === 'area' || h.shape === 'single' ? this.bondBonus(h.shape, h.heroId) : 0);
                this.attack(i, u, bonus);
            }
        }
        // Complete all rewards before movement and gate events, even if a leak is lethal.
        this.collectKills();
        const slow = this.power('slow');
        for (const e of this.mobs) {
            const data = this.c.enemies[e.kind];
            const speed =
                data.speed *
                (this.level.marchSpeed ?? 1) *
                (this.sprinting(e) ? data.sprintMultiplier! : 1) *
                (1 - Math.max(slow, e.left > 0 ? e.slow : 0));
            e.left -= dt;
            if (data.ability === 'shootGate' && this.aimAtGate(e, data, dt)) continue;
            const road = this.targeting.roadFor(e);
            const next = road.travel(e.s, dt * speed);
            e.s =
                data.ability === 'shootGate' && e.windupLeft === undefined
                    ? Math.min(next, Math.max(e.s, road.length - data.shotRange!))
                    : next;
            road.sample(e.s, e);
        }
        let keep = 0;
        for (const e of this.mobs) {
            if (this.targeting.roadFor(e).remainingDistance(e.s) > 0) {
                this.mobs[keep++] = e;
                continue;
            }
            const data = this.c.enemies[e.kind];
            if (data.ability === 'breakGate') {
                this.bossReached = true;
                this.gate = 0;
            } else this.damageGate(data.hit);
            this.leaks[this.wave]++;
            this.onLeak?.(e);
            this.pool.push(e);
        }
        this.mobs.length = keep;
        if (!this.gate) this.mode = 'loss';
        else if (!keep && this.cursor === this.plan.length) this.finishWave();
    }
    private damageGate(damage: number) {
        const absorbed = Math.min(this.shield, damage);
        this.shield -= absorbed;
        this.gate = Math.max(0, this.gate - (damage - absorbed));
    }
    private aimAtGate(e: Mob, data: Rules['enemies'][number], dt: number) {
        if (e.windupLeft === undefined) {
            if (this.targeting.roadFor(e).remainingDistance(e.s) > data.shotRange! + 1e-9) return false;
            e.windupLeft = data.windup!;
        } else {
            if (e.windupLeft === 0) return false;
            e.windupLeft = e.windupLeft <= dt + 1e-9 ? 0 : e.windupLeft - dt;
            if (e.windupLeft === 0) {
                this.damageGate(data.attack);
                this.arrowHits++;
                this.onArrow?.(e, data.attack);
            }
        }
        return true;
    }
    private collectKills() {
        const bonus = this.power('gold') + this.adviserBonus('gold');
        let alive = 0;
        for (const e of this.mobs) {
            if (e.hp > 0) {
                this.mobs[alive++] = e;
                continue;
            }
            if (e.kind === 4) this.bossDead = true;
            this.kills++;
            const gold = Math.floor(this.c.enemies[e.kind].reward * (1 + bonus));
            this.coins += gold;
            this.earned += gold;
            this.onKill?.(e, gold);
            this.pool.push(e);
        }
        this.mobs.length = alive;
    }
    private attack(slot: number, u: Unit, damageBonus: number) {
        const c = this.c,
            h = c.heroes[u.kind],
            origin = this.stand(slot);
        const target = this.targeting.selectTarget(origin, h, this.mobs);
        if (!target) return;
        const hits = this.targeting.resolveHits(origin, h, target, this.mobs);
        u.cd = h.interval / (this.attackRate(h.melee) + this.bondBonus('attackSpeed', h.heroId));
        const base = Math.round(h.damage * this.scale(h.heroId + '.damage')) * c.growth ** (u.level - 1);
        const factor = 1 + damageBonus + this.adviserBonus('damage');
        for (const e of hits) {
            const enemy = c.enemies[e.kind];
            const special = enemy.enemyId === 'elite' || enemy.enemyId === 'boss';
            const multiplier = special ? (h.bonus || 1) * (1 + this.power('specialDamage')) : 1;
            e.hp -= Math.max(
                1,
                Math.floor(
                    base *
                        (factor + (enemy.enemyId === 'boss' ? this.bondBonus('bossDamage', h.heroId) : 0)) *
                        multiplier,
                ) - this.effectiveArmor(enemy.armor),
            );
            this.onHit?.(e, h.heroId === 'lu');
            if (h.slow) {
                e.slow = h.slow;
                e.left = h.duration!;
            }
        }
        this.onAttack?.(slot, target, u.kind);
    }
}
