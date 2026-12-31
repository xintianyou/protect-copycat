import { Injectable, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import { campaign } from '../campaign';
import type { RowDataPacket } from 'mysql2/promise';
import { nicknameAt, nicknameCount } from '../profile/nickname';
type Standing = {
    durationMs?: number | null;
    place: number;
    nickname: string;
    avatar: string;
    score: number;
    mine: number;
};
// Stable nickname index, campaign wins and endless waves. Never insert these rows.
const fillers: number[][] = [
    [238076, 7, 19],
    [48312, 16, 31],
    [11747, 3, 8],
    [225735, 12, 25],
    [131369, 24, 48],
    [158521, 5, 12],
    [309503, 19, 37],
    [348398, 9, 23],
    [784, 2, 5],
    [243582, 14, 29],
    [52343, 4, 10],
    [207077, 1, 3],
];
const avatars = ['lu', 'lin', 'wu-song', 'hua', 'li', 'shi-jin', 'qin-ming'];
function standings(rows: Standing[], endless: boolean) {
    if (rows.length >= fillers.length)
        return { top: rows.slice(0, 100), self: rows.find((r) => r.mine) ?? null };
    const names = new Set(rows.map((row) => row.nickname));
    const top = rows.map((row) => ({ ...row }));
    for (let i = 0; top.length < fillers.length; i++) {
        const [seed, wins, waves] = fillers[i];
        let index = seed;
        while (names.has(nicknameAt(index))) index = (index + 1) % nicknameCount;
        const nickname = nicknameAt(index);
        names.add(nickname);
        top.push({
            place: top.length + 1,
            nickname,
            avatar: avatars[i % avatars.length],
            score: endless ? waves : wins,
            durationMs: endless ? waves * (12000 + (seed % 7000)) : wins * (85000 + (seed % 45000)),
            mine: 0,
        });
    }
    top.sort(
        (a, b) =>
            b.score - a.score || (a.durationMs ?? Infinity) - (b.durationMs ?? Infinity) || a.place - b.place,
    );
    top.forEach((row, i) => {
        const prev = top[i - 1];
        row.place =
            i > 0 && prev.score === row.score && prev.durationMs === row.durationMs ? prev.place : i + 1;
    });
    return { top, self: top.find((row) => row.mine) ?? null };
}

@Injectable()
export class RankService {
    constructor(private readonly database: DatabaseService) {}
    async leaderboard(player: string, input: Record<string, unknown>) {
        const db = this.database.pool;
        const endless = input?.mode === 'endless';
        const weekly = input?.weekly === true;
        if (!input || Object.keys(input).length !== Number(endless) + Number(weekly))
            throw new BadRequestException();
        // Monday 00:00 UTC+8, independent of the database session time zone.
        const period = weekly
            ? 'AND FLOOR((UNIX_TIMESTAMP(r.created_at)+28800-345600)/604800)=FLOOR((UNIX_TIMESTAMP()+28800-345600)/604800)'
            : '';
        const duration = "CAST(JSON_UNQUOTE(JSON_EXTRACT(r.body,'$.durationMs')) AS UNSIGNED)";
        const scores = endless
            ? `
            SELECT player,score,durationMs FROM (
                SELECT player, waves AS score, ${duration} AS durationMs,
                    ROW_NUMBER() OVER(PARTITION BY player ORDER BY waves DESC,${duration} IS NULL,${duration}) AS best
                FROM player_receipts r
                JOIN JSON_TABLE(r.body,'$' COLUMNS(waves INT PATH '$.waves')) w ON w.waves > 0
                WHERE JSON_UNQUOTE(JSON_EXTRACT(body,'$.level'))='endless'
                  AND JSON_UNQUOTE(JSON_EXTRACT(body,'$.result'))='loss' ${period}
            ) runs WHERE best=1`
            : `
            SELECT player, COUNT(*) AS score, IF(COUNT(ms)=COUNT(*),CAST(SUM(ms) AS UNSIGNED),NULL) AS durationMs FROM (
                SELECT r.player,c.stage,MIN(${duration}) AS ms
                FROM player_receipts r
                JOIN JSON_TABLE(?, '$[*]' COLUMNS(stage FOR ORDINALITY, lvl VARCHAR(80) PATH '$')) c
                  ON BINARY JSON_UNQUOTE(JSON_EXTRACT(r.body,'$.level')) = BINARY c.lvl
                WHERE JSON_UNQUOTE(JSON_EXTRACT(r.body,'$.result')) = 'win'
                  AND JSON_EXTRACT(r.body,'$.cleared') BETWEEN c.stage AND ? ${period}
                GROUP BY r.player,c.stage
            ) wins GROUP BY player`;
        const [rows] = await db.execute<(RowDataPacket & Standing)[]>(
            `WITH scores AS (${scores}), ordered AS (
        SELECT RANK() OVER (ORDER BY score DESC,durationMs IS NULL,durationMs) AS place,
            p.id, durationMs,
            nickname, avatar, score, p.player = ? AS mine
        FROM scores JOIN player_profiles p USING(player) WHERE p.confirmed = 1
    ) SELECT place,nickname,avatar,score,mine,durationMs FROM ordered WHERE place <= 100 OR mine = 1 ORDER BY place,id`,
            endless ? [player] : [JSON.stringify(campaign), campaign.length, player],
        );
        return standings(rows, endless);
    }
}
