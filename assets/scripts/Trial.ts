import type { Battle } from './Battle';
import { Store, endlessReceipt, questGains, victoryReceipt } from './Progress';

const key = 'ls.trials.1';
const seconds = (n: number) => Math.round(n * 1000) / 1000;
type Moment = { action: number; seconds: number };

// Only finished or explicitly abandoned runs enter the local history.
export class Trial {
    private total = 0;
    private preparation = 0;
    private actions = 0;
    private pair?: Moment;
    private merge?: Moment;
    private hint?: Moment;
    private skip?: Moment;
    private saved?: string;

    constructor(
        private b: Battle,
        private seed: number,
        readonly guideRun: 'first' | 'retry' | null = null,
    ) {}

    tick(dt: number) {
        if (this.b.hidden || this.b.over) return;
        this.total += dt;
        if (this.b.mode === 'ready' && !this.b.paused) this.preparation += dt;
    }
    private moment() {
        return { action: this.actions, seconds: seconds(this.total) };
    }
    showMergeHint() {
        this.hint ??= this.moment();
    }
    skipGuide() {
        this.skip ??= this.moment();
    }
    action() {
        this.actions++;
        if (!this.pair && this.b.firstPair >= 0) this.pair = this.moment();
        if (!this.merge && this.b.firstMerge >= 0) this.merge = this.moment();
    }
    summary(retry = false) {
        const b = this.b;
        const shockLevel = b.c.heroes.find((h) => h.heroId === 'lu')?.shockLevel;
        return {
            version: b.c.version,
            stage: b.endless ? null : b.stage + 1,
            levelId: b.level.levelId,
            mapId: b.level.mapId,
            adviserId: b.adviser === null ? null : b.c.advisers[b.adviser].id,
            recruitPool: [...b.c.recruitPool],
            buffIds: b.buffs.map((i) => b.c.buffs[i].id),
            ...(shockLevel ? { shockLevel } : {}),
            training: Object.fromEntries(
                b.c.heroes.filter((h) => h.trainingLevel).map((h) => [h.heroId, h.trainingLevel]),
            ),
            seed: this.seed,
            result: b.over ? b.mode : 'abandon',
            reward: endlessReceipt(b) ?? victoryReceipt(b) ?? null,
            questGains: questGains(b),
            elapsed: seconds(b.elapsed),
            preparation: seconds(this.preparation),
            total: seconds(this.total),
            kills: b.kills,
            leaks: [...b.leaks],
            arrowHits: b.arrowHits,
            recruits: b.recruits,
            freeRecruits: b.freeRecruits,
            bursts: b.bursts,
            burstHits: b.burstHits,
            burstKills: b.burstKills,
            coins: b.coins,
            gate: b.gate,
            pair: b.firstPair,
            merge: b.firstMerge,
            pairAt: this.pair ?? null,
            guideRun: this.guideRun,
            mergeHintAt: this.hint ?? null,
            guideSkipAt: this.skip ?? null,
            mergeAt: this.merge ?? null,
            highest: b.highest,
            adviser: b.adviser === null ? null : b.c.advisers[b.adviser].name,
            buffs: [...b.buffs],
            retryReason: retry
                ? b.mode === 'win'
                    ? '通关重玩'
                    : b.bossReached
                      ? '首领到门'
                      : '寨门耐久耗尽'
                : null,
        };
    }
    write(storage: Store, retry = false) {
        const result = this.summary(retry);
        console.info(retry ? '重新挑战' : '本局统计', JSON.stringify(result));
        try {
            const raw = storage.getItem(key);
            let history: unknown[] = [];
            if (raw) {
                try {
                    const previous = JSON.parse(raw);
                    if (Array.isArray(previous)) history = previous.slice(-10);
                } catch {
                    // A damaged trial history must never reset game progress.
                }
            }
            if (retry && this.saved && JSON.stringify(history[history.length - 1]) === this.saved)
                history.pop();
            storage.setItem(key, JSON.stringify([...history.slice(-9), result]));
            this.saved = JSON.stringify(result);
        } catch {
            console.warn('试玩记录未保存');
        }
    }
}
