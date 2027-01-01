import {
    Injectable,
    BadRequestException,
    ConflictException,
    ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { createHash } from 'node:crypto';
const digest = (body: string) => createHash('sha256').update(body).digest('hex');
@Injectable()
export class SaveService {
    constructor(private readonly database: DatabaseService) {}
    async sync(player: string, input: Record<string, unknown>) {
        const db = this.database.pool;
        const { revision, body } = input || {};
        if (body !== undefined) {
            if (
                typeof revision !== 'number' ||
                !Number.isSafeInteger(revision) ||
                revision < 0 ||
                typeof body !== 'string'
            )
                throw new BadRequestException();
            let p;
            try {
                p = JSON.parse(body);
            } catch {
                throw new BadRequestException();
            }
            if (
                p?.version !== 5 ||
                !Number.isInteger(p.cleared) ||
                p.cleared < 0 ||
                p.cleared > 30 ||
                !Number.isSafeInteger(p.silver) ||
                p.silver < 0 ||
                !Array.isArray(p.unlocked) ||
                !p.quests ||
                !p.training ||
                p.pending !== undefined
            )
                throw new BadRequestException();
            const values = [body, body, digest(body), player];
            try {
                const [r] =
                    revision === 0
                        ? await db.execute<ResultSetHeader>(
                              'INSERT INTO player_saves(body,mirror,digest,player,revision) VALUES(?,?,?,?,1)',
                              values,
                          )
                        : await db.execute<ResultSetHeader>(
                              'UPDATE player_saves s LEFT JOIN legacy_imports i ON i.player=s.player AND i.restored=0 SET s.body=?,s.mirror=?,s.digest=?,s.revision=s.revision+1 WHERE s.player=? AND s.revision=? AND i.player IS NULL',
                              [...values, revision],
                          );
                if (r.affectedRows) return { revision: revision + 1, body };
            } catch (e) {
                if ((e as NodeJS.ErrnoException).code !== 'ER_DUP_ENTRY') throw e;
            }
        }
        const [rows] = await db.execute<RowDataPacket[]>('SELECT * FROM player_saves WHERE player=?', [
            player,
        ]);
        const row = rows[0];
        if (!row) {
            const empty = { revision: 0, body: null };
            if (body !== undefined) throw new ConflictException(empty);
            return empty;
        }
        const valid = [row.body, row.mirror].find((s) => digest(s) === row.digest);
        if (!valid) throw new ServiceUnavailableException();
        if (valid !== row.body || valid !== row.mirror)
            await db.execute<ResultSetHeader>(
                'UPDATE player_saves SET body=?,mirror=? WHERE player=? AND revision=?',
                [valid, valid, player, row.revision],
            );
        const current = { revision: Number(row.revision), body: String(valid) };
        if (body !== undefined && body !== valid) throw new ConflictException(current);
        return current;
    }
}
