import { BadRequestException } from '@nestjs/common';
import type { Pool, RowDataPacket } from 'mysql2/promise';

export async function metrics(db: Pool, { date, version, level, player }: Record<string, unknown>) {
    if (
        typeof date !== 'string' ||
        !/^20\d\d-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date ||
        (version != null && (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1)) ||
        (level != null && (typeof level !== 'string' || !/^[\w-]{1,80}$/.test(level))) ||
        (player != null && (typeof player !== 'string' || !/^[a-f0-9]{64}$/.test(player)))
    )
        throw new BadRequestException();
    const start = Date.parse(date + 'T00:00:00+08:00') / 1000;
    const filters = ['created_at >= FROM_UNIXTIME(?)', 'created_at < FROM_UNIXTIME(?)'];
    const args: (string | number)[] = [start, start + 86400];
    for (const [column, value] of Object.entries({ version, player })) {
        if (typeof value === 'string' || typeof value === 'number') {
            filters.push(column + '=?');
            args.push(value);
        }
    }
    const where = filters.join(' AND ');
    // Rank before selecting a level so drilling down cannot move a player's exit.
    const [rows] = await db.query<RowDataPacket[]>(
        `
        WITH starts AS (
            SELECT *, ROW_NUMBER() OVER(PARTITION BY player ORDER BY created_at DESC,id DESC) AS pos
            FROM battle_versions WHERE ${where}
        ), postings AS (
            SELECT player,business_id,delta FROM silver_ledger WHERE ${where}
            AND business_id NOT LIKE 'legacy:%' AND business_id NOT LIKE 'restore:%'
        ), events AS (
            SELECT s.level,s.player,1 AS started,r.id IS NOT NULL AS settled,
                COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.body,'$.result'))='win',0) AS won,
                s.pos=1 AS last_game,0 AS delta
            FROM starts s LEFT JOIN player_receipts r ON r.player=s.player AND r.id=s.id
            UNION ALL
            SELECT b.level,p.player,0,0,0,0,p.delta FROM postings p
            LEFT JOIN battle_versions b ON b.id=SUBSTRING(p.business_id,8)
                AND p.business_id LIKE 'battle:%' AND p.player=b.player
        )
        SELECT IF(summary, '合计', COALESCE(level,'非关卡')) AS label,
            COUNT(DISTINCT IF(started,player,NULL)) AS active,
            SUM(started) AS games,SUM(settled) AS finished,SUM(IF(level='endless',0,settled)) AS attempts,
            SUM(IF(level='endless',0,won)) AS wins,
            SUM(IF(level='endless',0,last_game*(settled-won))) AS lost,SUM(last_game*(1-settled)) AS pending,
            SUM(GREATEST(delta,0)) AS income,-SUM(LEAST(delta,0)) AS spent
        FROM events CROSS JOIN (SELECT 1 AS summary UNION ALL SELECT 0) flags
        WHERE (? IS NULL OR level=?)
        GROUP BY summary, IF(summary, '合计', COALESCE(level,'非关卡'))
        ORDER BY summary DESC,label`,
        [...args, ...args, level ?? null, level ?? null],
    );
    return rows;
}
