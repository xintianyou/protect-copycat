import { Battle, Mob, Rules, randomStream } from './Battle';
import type { Point } from './BattleMap';
import { Trial } from './Trial';
import { battleRules, settleBattle } from './Progress';
import { phase, finishChallenge } from './Quests';
import type { Entry } from './Entry';

export const duration = {
    swing: 0.4,
    heavy: 0.36,
    sweep: 0.145,
    attack: 0.17,
    merge: 0.48,
    hit: 0.13,
    exit: 0.24,
};
type Effect = Point & { t: number } & (
        | { kind: 'merge'; slot: number; unit: number; radius?: number }
        | { kind: 'attack'; slot: number; unit: number; hero: number }
        | { kind: 'arrow' }
    );

export class BattleFlow {
    constructor(private readonly scene: Entry) {}
    session?: { battle: Battle; trial: Trial };
    readonly fx: Effect[] = [];
    readonly impacts = new Map<number, number>();
    readonly exits: (Point & {
        kind: number;
        t: number;
        killed: boolean;
        fast: boolean;
        s: number;
        route?: number;
    })[] = [];
    private exit(e: Mob, killed: boolean) {
        // The simulation can reuse this mob before the next render.
        this.impacts.delete(e.id);
        if (this.exits.length < 8)
            this.exits.push({
                fast: this.scene.b.sprinting(e),
                s: e.s,
                route: e.route,
                x: e.x,
                y: e.y,
                kind: e.kind,
                t: duration.exit,
                killed,
            });
    }
    readonly rewards: { x: number; y: number; gold: number; t: number }[] = [];

    speed = 1;
    guiding = false;
    replayGuide = false;
    guideTime = 0;
    flash = 0;
    leakTime = 0;
    dispose() {
        this.clearBattleEffects();
        this.session = undefined;
    }
    clearBattleEffects() {
        this.fx.length = this.exits.length = 0;
        this.impacts.clear();
        this.leakTime = 0;
        this.rewards.length = 0;
        const b = this.session?.battle;
        if (b) {
            b.onAttack = undefined;
            b.onHit = undefined;
            b.onLeak = undefined;
            b.onArrow = undefined;
            b.onKill = undefined;
            b.onBoss = undefined;
        }
    }
    createBattle(config: Rules, seed: number) {
        return new Battle(
            battleRules(config, this.scene.profile),
            this.scene.endless ? 0 : this.scene.stage,
            this.scene.battleAdviser,
            randomStream(seed),
            this.scene.endless,
        );
    }
    newGame(seed = Date.now() >>> 0, b = this.createBattle(this.scene.c, seed)) {
        this.scene.cancel();
        this.speed = 1;
        this.replayGuide = false;
        this.guideTime = 0;
        this.scene.confirm = undefined;
        this.guiding =
            !this.scene.endless &&
            this.scene.stage === 0 &&
            !this.scene.profile.cleared &&
            !this.scene.profile.guided;
        const first = this.guiding && !this.scene.profile.mergeGuide;
        if (first) {
            this.scene.profile.mergeGuide = 'pending';
            this.scene.saveProgress();
        }
        this.clearBattleEffects();
        this.scene.ttl = this.flash = 0;
        // The parent scales the entire safe area. Fit the map between the two HUD strips.
        const { width, height } = b.fieldMap.map.size;
        this.scene.mapScale = Math.min(720 / width, 704 / height);
        this.scene.mapOffset = {
            x: 360 - (width * this.scene.mapScale) / 2,
            y: 536 - (height * this.scene.mapScale) / 2,
        };
        const guideRun = first ? 'first' : this.learningMerge ? 'retry' : null;
        this.session = { battle: b, trial: new Trial(b, seed, guideRun) };
        if (this.scene.hidden) b.hide();
        b.onHit = (e, grouped) => {
            this.impacts.set(e.id, duration.hit);
            if (!grouped) this.scene.sound('strike');
        };
        b.onAttack = (slot, e, kind) => {
            const id = b.c.heroes[kind].heroId;
            if (id === 'lu') this.scene.sound('strike');
            const t =
                id === 'lu'
                    ? duration.swing
                    : id === 'li'
                      ? duration.sweep
                      : id === 'qin-ming'
                        ? duration.heavy
                        : duration.attack;
            this.fx.push({ slot, unit: b.slots[slot]!.id, hero: kind, x: e.x, y: e.y, kind: 'attack', t });
        };
        b.onKill = (e, gold) => {
            this.exit(e, true);
            if (gold && this.rewards.length < 8)
                this.rewards.push({ ...this.scene.screen(e), gold, t: 0.55 });
        };
        b.onBoss = () => this.scene.notify('首领入场 · 到门即败');
        b.onLeak = (e) => {
            this.exit(e, false);
            this.leakTime = 0.72;
            this.flash = 0.35;
            this.scene.sound('hit');
        };
        b.onArrow = (e, damage) => {
            this.fx.push({ x: e.x, y: e.y, kind: 'arrow', t: 0.3 });
            this.flash = 0.35;
            this.scene.notify('箭击寨门 · ' + damage + ' 伤害');
            this.scene.sound('hit');
        };
        this.scene.page = 'battle';
    }
    tick(dt: number) {
        const b = this.session?.battle;
        if (this.scene.confirm || !b?.active) return;
        if (
            b.reinforceGuide === 'pending' &&
            b.canReinforce &&
            !this.scene.touch.target &&
            !b.slots.includes(null) &&
            !b.slots.some((_, i) => b.slots.some((_, j) => j < i && b.result(j, i) === 'merge'))
        ) {
            this.scene.cancel();
            b.paused = true;
            b.reinforceGuide = 'showing';
            this.scene.render();
            return;
        }
        const prev = b.mode;
        if (prev === 'ready' && !this.fx.length) {
            if (
                !this.scene.drag &&
                (this.guiding ||
                    this.replayGuide ||
                    (this.learningMerge && this.scene.profile.mergeGuide === 'shown'))
            ) {
                const frame = Math.floor(this.guideTime * 15);
                this.guideTime += dt;
                if (frame !== Math.floor(this.guideTime * 15)) this.scene.render();
            }
            return;
        }
        for (const [id, t] of this.impacts) {
            if (t <= dt) this.impacts.delete(id);
            else this.impacts.set(id, t - dt);
        }
        for (let i = this.exits.length - 1; i >= 0; i--)
            if ((this.exits[i].t -= dt) <= 0) this.exits.splice(i, 1);
        for (let i = this.fx.length - 1; i >= 0; i--) {
            const f = this.fx[i];
            const hero = f.kind === 'attack' ? b.c.heroes[f.hero].heroId : undefined;
            // Leave recovery time between rapid staff hits, even at triple speed.
            if (hero === 'qin-ming') f.t -= dt * Math.min(1.6, this.speed);
            else if (hero === 'shi-jin') f.t -= dt * Math.min(1.8, this.speed);
            else f.t -= hero === 'lu' ? Math.min(dt, 0.25) * this.speed : dt;
            if (f.t <= 1e-9) this.fx.splice(i, 1);
        }
        for (let i = this.rewards.length - 1; i >= 0; i--)
            if ((this.rewards[i].t -= dt) <= 0) this.rewards.splice(i, 1);
        this.flash -= dt;
        this.leakTime = Math.max(0, this.leakTime - dt);
        // Repeat the capped frame delta so slow frames still get the full multiplier.
        for (let i = 0; i < this.speed && b.active; i++) b.tick(dt);
        if (prev !== b.mode) this.modeChanged();
        this.scene.render();
    }
    // A merge can end the wave during touch handling, between simulation steps.
    private modeChanged() {
        const { battle: b, trial } = this.session!;
        // Both combat and the countdown allow deployment. Only a modal takes over input.
        if (!b.active) this.scene.cancel();
        this.scene.ttl = 0;
        const event = this.scene.c.challenge;
        if (event && this.scene.eventId === event.id && finishChallenge(this.scene.profile, event, b)) {
            this.scene.saveProgress();
            this.scene.notify('挑战达成，回主页领取 ' + event.silver + ' 两银子');
        }
        if (b.over) {
            this.scene.sound(b.mode);
            settleBattle(this.scene.profile, b);
            this.scene.saveProgress();
            trial.write(this.scene.store);
        }
    }
    moveHero(from: number, target: number) {
        this.applyAction(target, () => this.session!.battle.move(from, target));
    }
    reinforce(target: number, id: number) {
        this.applyAction(target, () => (this.session!.battle.reinforce(target, id) ? 'merge' : 'cancel'));
    }
    private applyAction(target: number, perform: () => ReturnType<Battle['move']>) {
        const { battle: b, trial } = this.session!;
        const prev = b.mode;
        const burst = b.burstAt(target);
        const before = b.burstHits;
        const inactive = b.c.bonds.filter((g) => !b.hasBond(g.id));
        const action = perform();
        if (action !== 'cancel') trial.action();
        this.scene.touch.selected = -1;
        if (action === 'merge') {
            if (this.learningMerge) this.rememberGuide('merged');
            const u = b.slots[target]!;
            const pos = this.scene.slot(target);
            this.fx.push({
                slot: target,
                unit: u.id,
                ...pos,
                kind: 'merge',
                radius: burst?.radius,
                t: duration.merge,
            });
            this.scene.sound('merge');
            this.scene.notify(
                b.c.heroes[u.kind].name +
                    '  升至 ' +
                    u.level +
                    ' 级' +
                    (burst ? '  ·  爆发命中 ' + (b.burstHits - before) + ' 人' : ''),
            );
            if (prev !== b.mode) this.modeChanged();
        } else if (action !== 'cancel') {
            this.scene.sound('deploy');
            if (this.scene.message.startsWith('羁绊激活')) this.scene.ttl = 0;
            const activated = inactive.filter((g) => b.hasBond(g.id));
            if (activated.length) this.scene.notify('羁绊激活 · ' + activated.map((g) => g.name).join('、'));
        }
    }
    get learningMerge() {
        const { cleared, mergeGuide } = this.scene.profile;
        return (
            !this.scene.endless &&
            this.scene.stage === 0 &&
            !cleared &&
            (mergeGuide === 'pending' || mergeGuide === 'shown')
        );
    }
    rememberGuide(outcome?: 'merged' | 'skipped') {
        if (outcome && this.learningMerge) this.scene.profile.mergeGuide = outcome;
        else if (this.scene.profile.guided) return;
        this.scene.profile.guided = true;
        this.scene.saveProgress();
    }

    start() {
        const scene = this.scene;
        if (scene.eventId && scene.c.challenge && phase(scene.c.challenge) !== '进行中') {
            scene.home();
            return;
        }
        if (scene.b.start()) {
            this.replayGuide = false;
            scene.cancel();
            if (this.guiding) this.rememberGuide();
            scene.sound('drum');
        } else scene.notify('先将好汉放到防御格上');
    }
}
