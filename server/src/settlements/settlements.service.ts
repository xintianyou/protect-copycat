import { recordRewards, replay } from '../rewards';
import { createHash } from 'node:crypto';
import {
    Injectable,
    BadRequestException,
    ConflictException,
    ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { validWin } from '../campaign';
import { maps, released } from '../config';
import { postLocked, withAccount } from '../silver';
import { maxSilver, rewardFor, endlessGain } from '../../compiled-rules/Growth';
import { Battle, Rules } from '../../compiled-rules/Battle';
import { chapterSize } from '../../compiled-rules/Progress';
@Injectable()
export class SettlementsService {
    constructor(private readonly database: DatabaseService) {}
    async record(player: string, input: Record<string, unknown>) {
        const db = this.database.pool;
        const { id, level, result, amount, cleared, balance, waves, durationMs } = input || {};
        const version = input?.version;
        const locked = version !== undefined || (typeof id === 'string' && id.startsWith('b-'));
        if (
            (durationMs !== undefined &&
                (typeof durationMs !== 'number' ||
                    !Number.isSafeInteger(durationMs) ||
                    durationMs < 1 ||
                    durationMs > 2147483647 ||
                    (level === 'endless' ? !waves : result !== 'win'))) ||
            (waves !== undefined &&
                (level !== 'endless' ||
                    result !== 'loss' ||
                    typeof waves !== 'number' ||
                    !Number.isSafeInteger(waves) ||
                    waves < 0 ||
                    waves > 1000000)) ||
            typeof id !== 'string' ||
            !/^[a-z0-9-]{12,80}$/.test(id) ||
            typeof level !== 'string' ||
            !/^[a-z0-9-]{1,80}$/.test(level) ||
            (result !== 'win' && result !== 'loss') ||
            (!locked && result === 'win' && (typeof cleared !== 'number' || !validWin(level, cleared))) ||
            (!locked &&
                ![amount, cleared, balance].every(
                    (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0,
                ))
        )
            throw new BadRequestException();

        if (locked) {
            const endless = level === 'endless';
            const scored = endless ? !!waves : result === 'win';
            if (
                typeof version !== 'number' ||
                !Number.isSafeInteger(version) ||
                !/^b-[0-9a-f]{32}$/.test(id) ||
                Object.keys(input).some(
                    (k) =>
                        !['id', 'version', 'level', 'result', 'waves', 'durationMs', 'actions'].includes(k),
                ) ||
                (endless && waves === undefined) ||
                scored !== (durationMs !== undefined)
            )
                throw new BadRequestException();
            const score = {
                replayHash:
                    input.actions === undefined
                        ? undefined
                        : createHash('sha256').update(JSON.stringify(input.actions)).digest('hex'),
                id,
                version,
                level,
                result,
                waves,
                durationMs,
            };
            return withAccount(db, player, async (tx, balance) => {
                const [[lock]] = await tx.execute<RowDataPacket[]>(
                    'SELECT version,level FROM battle_versions WHERE player=? AND id=?',
                    [player, id],
                );
                if (!lock || lock.version !== version || lock.level !== level)
                    throw new ConflictException({ code: 'START_MISMATCH' });
                const [[receipt]] = await tx.execute<RowDataPacket[]>(
                    'SELECT body FROM player_receipts WHERE player=? AND id=?',
                    [player, id],
                );
                if (receipt) {
                    const prior = JSON.parse(receipt.body);
                    if (Object.entries(score).some(([k, v]) => prior[k] !== v))
                        throw new ConflictException({ code: 'RECEIPT_MISMATCH' });
                    return { ...prior, duplicate: true };
                }
                const rules: Rules = (await released(tx, version)).rules;
                const stage = rules.campaign.indexOf(level);
                await tx.execute('INSERT IGNORE INTO battle_progress(player) VALUES (?)', [player]);
                const [[progress]] = await tx.execute<RowDataPacket[]>(
                    'SELECT cleared,treasury,best FROM battle_progress WHERE player=? FOR UPDATE',
                    [player],
                );
                let { cleared, best } = progress;
                if (!endless && stage < 0) throw new ConflictException({ code: 'UNKNOWN_LEVEL' });
                if (endless ? cleared < chapterSize : stage > cleared)
                    throw new ConflictException({
                        code: 'LEVEL_LOCKED',
                        nextLevel: rules.campaign[cleared],
                        stage: cleared + 1,
                    });
                const rematch = !endless && scored && stage < cleared;
                let amount = 0,
                    reason = '试炼纪录';
                if (scored) {
                    const count = endless ? Number(waves) : rules.stages[stage].waves.length;
                    const battle = new Battle(
                        { ...rules, maps },
                        endless ? 0 : stage,
                        null,
                        Math.random,
                        endless,
                    );
                    if (Number(durationMs) < battle.minimumDefendedMs(count)) throw new BadRequestException();
                    if (endless) {
                        amount = Math.min(maxSilver - balance, endlessGain(best, count, rules.tuning));
                        best = Math.max(best, count);
                    } else {
                        const reward = rewardFor(
                            rules,
                            { silver: balance, hall: 0, treasury: progress.treasury, cleared },
                            stage,
                        );
                        amount = reward.amount;
                        reason = reward.first ? '首胜' : '重玩';
                        if (reward.first) cleared++;
                    }
                    await tx.execute('UPDATE battle_progress SET cleared=?,best=? WHERE player=?', [
                        cleared,
                        best,
                        player,
                    ]);
                }
                if (amount < 0) throw new ConflictException({});
                if (amount > 0) {
                    const posted = await postLocked(tx, balance, {
                        player,
                        businessId: 'battle:' + id,
                        version,
                        reason,
                        delta: amount,
                    });
                    if (posted.duplicate) throw new ConflictException({});
                }
                const verified =
                    input.actions === undefined
                        ? undefined
                        : replay(rules, endless ? -1 : stage, id, input.actions, result, waves, durationMs);
                await recordRewards(tx, player, rules, rematch, endless ? Number(waves) : 0, verified);
                const row = { ...score, amount, balance: balance + amount, cleared, best };
                await tx.execute('INSERT INTO player_receipts(player,id,body) VALUES (?,?,?)', [
                    player,
                    id,
                    JSON.stringify(row),
                ]);
                return { ...row, duplicate: false };
            });
        }
        // Historical unversioned clients only record receipts, never post silver.
        const row = { id, level, result, amount, cleared, balance, waves, durationMs };
        const body = JSON.stringify(row);
        try {
            await db.execute<ResultSetHeader>('INSERT INTO player_receipts (player,id,body) VALUES (?,?,?)', [
                player,
                row.id,
                body,
            ]);
            return { id, duplicate: false };
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ER_DUP_ENTRY') throw error;
        }
        const [rows] = await db.execute<RowDataPacket[]>(
            'SELECT body FROM player_receipts WHERE player=? AND id=?',
            [player, row.id],
        );
        if (!rows.length) throw new ServiceUnavailableException();
        if (rows[0].body !== body) throw new ConflictException({});
        return { id, duplicate: true };
    }
}
