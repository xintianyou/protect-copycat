import { Injectable, BadRequestException, ConflictException } from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { SaveService } from '../save/save.service';
import { randomInt } from 'node:crypto';
const pick = (list: string | string[]) => list[randomInt(list.length)];
function generate() {
    return (
        pick(['梁山', '水泊', '景阳冈', '东溪村', '浔阳江', '清风寨', '祝家庄', '野猪林']) +
        pick('踏逐追凌破飞镇行') +
        pick('风云月浪雪雷山江') +
        pick(['客', '郎', '侠', '虎', '龙', '鹰', '豹', '蛟']) +
        randomInt(10, 100)
    );
}

@Injectable()
export class ProfileService {
    constructor(
        private readonly database: DatabaseService,
        private readonly saves: SaveService,
    ) {}
    async getOrUpdate(player: string, input: Record<string, unknown>, name = generate) {
        const db = this.database.pool;
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException();
        const keys = Object.keys(input);
        const rename = keys.length === 1 && input.rename === true;
        const preview = keys.length === 1 && input.preview === true;
        const edit = keys.length === 3 && input.edit === true;
        const confirm = (edit || keys.length === 2) && typeof input.confirm === 'string';
        if (confirm && !/^[一-龥A-Za-z0-9]{1,10}$/.test(String(input.confirm)))
            throw new BadRequestException();
        if (keys.length && !rename && !preview) {
            if ((!confirm && keys.length !== 1) || typeof input.avatar !== 'string')
                throw new BadRequestException();
            const hero = input.avatar;
            if (!['lu', 'lin', 'wu-song', 'hua', 'li'].includes(hero)) {
                if (!['shi-jin', 'qin-ming'].includes(hero)) throw new BadRequestException();
                const { body } = await this.saves.sync(player, {});
                const save = body && JSON.parse(body);
                if (![1, 2, 3].includes(save?.training?.[hero])) throw new BadRequestException();
            }
        }
        const read = async () =>
            (
                await db.execute<RowDataPacket[]>(
                    'SELECT id,nickname,avatar,confirmed FROM player_profiles WHERE player=?',
                    [player],
                )
            )[0][0];
        for (let i = 0; i < 16; i++) {
            const row = await read();
            try {
                if (!row) {
                    await db.execute<ResultSetHeader>(
                        'INSERT INTO player_profiles(player,nickname) VALUES(?,?)',
                        [player, name()],
                    );
                    continue;
                }
                if (confirm) {
                    if (edit && !row.confirmed) throw new BadRequestException();
                    if (!edit && row.confirmed) return row;
                    const [result] = await db.execute<ResultSetHeader>(
                        'UPDATE player_profiles SET nickname=?,avatar=?,confirmed=1,candidate=NULL WHERE player=? AND confirmed=?',
                        [String(input.confirm), String(input.avatar), player, edit ? 1 : 0],
                    );
                    const saved = await read();
                    if (result.affectedRows || saved.confirmed) return saved;
                    throw new ConflictException({});
                }
                if (preview) {
                    const next = name();
                    if (next === row.nickname) continue;
                    const [taken] = await db.execute<RowDataPacket[]>(
                        'SELECT id FROM player_profiles WHERE nickname=?',
                        [next],
                    );
                    if (taken.length) continue;
                    if (row.confirmed) return { ...row, nickname: next };
                    const [result] = await db.execute<ResultSetHeader>(
                        'UPDATE player_profiles SET candidate=? WHERE player=? AND confirmed=0 AND (candidate IS NULL OR candidate<>?)',
                        [next, player, next],
                    );
                    if (!result.affectedRows) continue;
                    return { ...row, nickname: next };
                }
                if (rename) {
                    const next = name();
                    if (next === row.nickname) continue;
                    const [result] = await db.execute<ResultSetHeader>(
                        'UPDATE player_profiles SET nickname=? WHERE player=? AND nickname=?',
                        [next, player, row.nickname],
                    );
                    if (!result.affectedRows) continue;
                } else if (typeof input.avatar === 'string' && input.avatar)
                    await db.execute<ResultSetHeader>('UPDATE player_profiles SET avatar=? WHERE player=?', [
                        input.avatar,
                        player,
                    ]);
                else return row;
                return await read();
            } catch (e) {
                if ((e as NodeJS.ErrnoException).code !== 'ER_DUP_ENTRY') throw e;
                if (confirm) throw new ConflictException({});
            }
        }
        throw Error('profile retries exhausted');
    }
}
