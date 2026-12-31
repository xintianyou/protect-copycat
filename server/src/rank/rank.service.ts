import { Injectable, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../database/database.module';
import { campaign } from '../campaign';
import type { RowDataPacket } from 'mysql2/promise';
import { nicknameAt, nicknameCount } from '../profile/nickname';
type Standing = { place: number; nickname: string; avatar: string; score: number; mine: number };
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
            mine: 0,
        });
    }
    top.sort((a, b) => b.score - a.score || a.place - b.place);
    top.forEach((row, i) => (row.place = i + 1));
    return { top, self: top.find((row) => row.mine) ?? null };
}

@Injectable()
export class RankService {
    constructor(private readonly database: DatabaseService) {}
    async leaderboard(player: string, input: Record<string, unknown>) {
        const db = this.database.pool;
        const endless = input?.mode === 'endless';
        if (!input || Object.keys(input).length !== (endless ? 1 : 0)) throw new BadRequestException();
        const scores = endless
            ? `
            SELECT player,score,created_at AS reached FROM (
                SELECT player, waves AS score, created_at,
                    ROW_NUMBER() OVER(PARTITION BY player ORDER BY waves DESC,created_at) AS best
                FROM player_receipts r
                JOIN JSON_TABLE(r.body,'$' COLUMNS(waves INT PATH '$.waves')) w ON w.waves > 0
                WHERE JSON_UNQUOTE(JSON_EXTRACT(body,'$.level'))='endless'
                  AND JSON_UNQUOTE(JSON_EXTRACT(body,'$.result'))='loss'
            ) runs WHERE best=1`
            : `
            SELECT player, COUNT(*) AS score, MAX(first_win) AS reached FROM (
                SELECT r.player,c.stage,MIN(r.created_at) AS first_win
                FROM player_receipts r
                JOIN JSON_TABLE(?, '$[*]' COLUMNS(stage FOR ORDINALITY, lvl VARCHAR(80) PATH '$')) c
                  ON BINARY JSON_UNQUOTE(JSON_EXTRACT(r.body,'$.level')) = BINARY c.lvl
                WHERE JSON_UNQUOTE(JSON_EXTRACT(r.body,'$.result')) = 'win'
                  AND JSON_EXTRACT(r.body,'$.cleared') BETWEEN c.stage AND ?
                GROUP BY r.player,c.stage
            ) wins GROUP BY player`;
        const [rows] = await db.execute<(RowDataPacket & Standing)[]>(
            `WITH scores AS (${scores}), ordered AS (
        SELECT ROW_NUMBER() OVER (ORDER BY score DESC,reached,p.id) AS place,
            nickname, avatar, score, p.player = ? AS mine
        FROM scores JOIN player_profiles p USING(player) WHERE p.confirmed = 1
    ) SELECT place,nickname,avatar,score,mine FROM ordered WHERE place <= 100 OR mine = 1 ORDER BY place`,
            endless ? [player] : [JSON.stringify(campaign), campaign.length, player],
        );
        return standings(rows, endless);
    }
}
