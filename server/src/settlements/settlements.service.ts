import {
    Injectable,
    BadRequestException,
    ConflictException,
    ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { validWin } from '../campaign';
@Injectable()
export class SettlementsService {
    constructor(private readonly database: DatabaseService) {}
    async record(player: string, input: Record<string, unknown>) {
        const db = this.database.pool;
        const { id, level, result, amount, cleared, balance, waves, durationMs } = input || {};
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
            (result === 'win' && (typeof cleared !== 'number' || !validWin(level, cleared))) ||
            ![amount, cleared, balance].every(
                (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0,
            )
        )
            throw new BadRequestException();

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
