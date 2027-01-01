import {
    BadRequestException,
    Body,
    ConflictException,
    Controller,
    HttpCode,
    Post,
    Req,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import type { PlayerRequest } from './auth/request.guard';
import { DatabaseService } from './database/database.module';
import { maps, released } from './config';
import { postLocked, withAccount } from './silver';
import { Battle, Rules } from '../compiled-rules/Battle';
import { phase } from '../compiled-rules/Quests';
import { maxSilver } from '../compiled-rules/Growth';

// Optional fixed-step input log. No client totals are accepted.
export function replay(
    rules: Rules,
    stage: number,
    id: string,
    actions: unknown,
    result: string,
    waves: unknown,
    duration: unknown,
) {
    if (!Array.isArray(actions) || actions.length > 1500) throw new BadRequestException();
    let seed = parseInt(id.slice(-8), 16);
    const b = new Battle(
        { ...rules, maps },
        Math.max(0, stage),
        0,
        () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
        stage < 0,
    );
    let ticks = 0;
    for (const row of actions) {
        if (!Array.isArray(row) || row.length > 3 || !row.every(Number.isSafeInteger))
            throw new BadRequestException();
        const [op, a, c] = row;
        if (op === 0 && a > 0 && (ticks += a) <= 54000) {
            for (let i = 0; i < a; i++) b.tick(1 / 30);
        } else if (op === 1 && b.recruit()) continue;
        else if (
            op === 2 &&
            a >= 0 &&
            a < b.slots.length &&
            c >= 0 &&
            c < b.slots.length &&
            b.move(a, c) !== 'cancel'
        )
            continue;
        else if (op === 3 && b.start()) continue;
        else if (op === 4 && a >= 0 && a < rules.buffs.length && b.choose(a)) continue;
        else if (op === 5 && b.dismiss(a)) continue;
        else throw new BadRequestException();
    }
    if (
        b.mode !== result ||
        (stage < 0 && b.wave !== waves) ||
        (duration !== undefined && Math.round(b.defendedSeconds * 1000) !== duration)
    )
        throw new BadRequestException();
    return b;
}
async function read(tx: PoolConnection, player: string) {
    const [[row]] = await tx.execute<RowDataPacket[]>(
        'SELECT counters,challenges FROM reward_progress WHERE player=?',
        [player],
    );
    return {
        counters: (row?.counters ?? {}) as Record<string, number>,
        challenges: (row?.challenges ?? {}) as Record<string, number>,
    };
}
export async function recordRewards(
    tx: PoolConnection,
    player: string,
    rules: Rules,
    rematch: boolean,
    waves: number,
    b?: Battle,
) {
    const { counters, challenges } = await read(tx, player);
    const increments = {
        replays: +rematch,
        recruits: b?.recruits ?? 0,
        kills: b?.kills ?? 0,
        mergeRuns: b && b.firstMerge >= 0 ? 1 : 0,
        perfect: b?.mode === 'win' && b.leaks.every((n) => !n) ? 1 : 0,
    };
    for (const [k, v] of Object.entries(increments)) counters[k] = (counters[k] ?? 0) + v;
    const event = rules.challenge,
        now = Date.now();
    if (event && waves >= event.waves && phase(event, now) === '进行中') challenges[event.id] = now;
    await tx.execute('REPLACE INTO reward_progress(player,counters,challenges) VALUES (?,?,?)', [
        player,
        JSON.stringify(counters),
        JSON.stringify(challenges),
    ]);
}

export function claimKey(kind: string, target: string) {
    return kind + ':' + createHash('sha256').update(JSON.stringify(target)).digest('hex');
}
@Controller()
export class RewardsController {
    constructor(private readonly database: DatabaseService) {}
    @Post('v1/claims')
    @HttpCode(200)
    claim(@Req() req: PlayerRequest, @Body() input: Record<string, unknown>) {
        const { kind, target, version } = input ?? {};
        if (
            (kind !== 'quest' && kind !== 'challenge') ||
            typeof target !== 'string' ||
            !target ||
            typeof version !== 'number' ||
            !Number.isSafeInteger(version) ||
            Object.keys(input).length !== 3
        )
            throw new BadRequestException();
        const player = req.player;
        const businessId = claimKey(kind, target);
        return withAccount(this.database.pool, player, async (tx, balance) => {
            const [[receipt]] = await tx.execute<RowDataPacket[]>(
                'SELECT body FROM player_receipts WHERE player=? AND id=?',
                [player, businessId],
            );
            if (receipt) return { ...JSON.parse(receipt.body), duplicate: true };
            const [[head]] = await tx.query<RowDataPacket[]>(
                'SELECT version FROM config_head WHERE singleton=1 FOR SHARE',
            );
            if (head.version !== version) throw new ConflictException();
            const rules: Rules = (await released(tx, version)).rules;
            const { counters, challenges } = await read(tx, player);
            let amount: number;
            if (kind === 'challenge') {
                const event = rules.challenge;
                if (
                    !event ||
                    event.id !== target ||
                    !challenges[target] ||
                    phase(event, challenges[target]) !== '进行中' ||
                    phase(event) !== '进行中'
                )
                    throw new ConflictException();
                amount = event.silver;
            } else {
                const q = rules.quests.find((q) => q.questId === target);
                if (!q) throw new BadRequestException();
                const [[p]] = await tx.execute<RowDataPacket[]>(
                    'SELECT cleared,treasury FROM battle_progress WHERE player=?',
                    [player],
                );
                const [[g]] = await tx.execute<RowDataPacket[]>(
                    'SELECT hall,armory,training FROM player_growth WHERE player=?',
                    [player],
                );
                counters.cleared = p?.cleared ?? 0;
                counters.buildings = [p?.treasury, g?.hall, g?.armory].filter((n) => n > 0).length;
                counters.biographies = Object.keys(g?.training ?? {}).length;
                if ((counters[q.metric] ?? 0) < q.target) throw new ConflictException();
                amount = q.silver;
            }
            if (balance + amount > maxSilver) throw new ConflictException();
            const posted = await postLocked(tx, balance, {
                player,
                businessId,
                version,
                delta: amount,
                reason: kind === 'quest' ? '任务奖励' : '活动奖励',
            });
            if (posted.duplicate) throw new ConflictException();
            const row = { kind, target, version, amount, balance: balance + amount };
            await tx.execute('INSERT INTO player_receipts(player,id,body) VALUES (?,?,?)', [
                player,
                businessId,
                JSON.stringify(row),
            ]);
            return { ...row, duplicate: false };
        });
    }
}
