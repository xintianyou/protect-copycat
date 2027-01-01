import { pool } from './database/pool';
import { importConfig, maps, released } from './config';
import type { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { readFileSync } from 'node:fs';
import { userInfo } from 'node:os';

export function diff(before: any, after: any, path = 'rules', changes: unknown[] = []) {
    if (before === after) return changes;
    if (before && after && typeof before === 'object' && typeof after === 'object') {
        for (const key of new Set([...Object.keys(before), ...Object.keys(after)]))
            diff(before[key], after[key], path + '.' + key, changes);
    } else changes.push({ path, before, after });
    return changes;
}

export async function operate(db: Pool, action: string, arg: unknown, actor = userInfo().username) {
    if (action === 'history')
        return (
            await db.query(
                'SELECT id,action,actor,version,source_id,created_at FROM config_events ORDER BY id DESC',
            )
        )[0];
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const [heads] = await conn.query<RowDataPacket[]>(
            'SELECT version,highest FROM config_head WHERE singleton=1 FOR UPDATE',
        );
        const { version: current, highest } = heads[0];
        let version = current,
            source = null,
            payload = null;
        if (action === 'draft') {
            payload = JSON.stringify(arg);
        } else if (action === 'rollback') {
            version = Number(arg);
            await released(conn, version);
        } else if (['diff', 'validate', 'simulation', 'publish'].includes(action)) {
            source = Number(arg);
            const [rows] = await conn.execute<RowDataPacket[]>(
                "SELECT payload,version FROM config_events WHERE id=? AND action='draft'",
                [source],
            );
            if (!rows.length) throw Error('Unknown draft');
            const rules = JSON.parse(rows[0].payload);
            if (action === 'diff') {
                const changes = diff((await released(conn, current)).rules, rules);
                await conn.commit();
                return changes;
            }
            version = rules.version;
            if (rows[0].version !== current || version !== highest + 1 || version > 999999999)
                throw Error('Stale draft or invalid next version');
            importConfig(rules, version);
            if (action === 'simulation') {
                const live = (await released(conn, current)).rules;
                await conn.commit();
                return { id: source, live, draft: rules, maps };
            }
            if (action === 'validate') {
                await conn.commit();
                return { version, valid: true };
            }
            payload = rows[0].payload;
        } else
            throw Error('Expected draft FILE, diff ID, validate ID, publish ID, history or rollback VERSION');
        const [event] = await conn.execute<ResultSetHeader>(
            'INSERT INTO config_events(action,actor,version,source_id,payload) VALUES(?,?,?,?,?)',
            [action, actor, version, source, payload],
        );
        if (action !== 'draft')
            await conn.execute(
                'UPDATE config_head SET version=?,highest=GREATEST(highest,?) WHERE singleton=1',
                [version, version],
            );
        await conn.commit();
        return { id: event.insertId, version };
    } catch (e) {
        await conn.rollback();
        throw e;
    } finally {
        conn.release();
    }
}
if (require.main === module) {
    const [, , action, arg] = process.argv;
    const db = pool();
    operate(db, action, action === 'draft' ? JSON.parse(readFileSync(arg, 'utf8')) : arg)
        .then((result) => console.log(JSON.stringify(result, null, 2)))
        .catch((e) => {
            console.error(e.message);
            process.exitCode = 1;
        })
        .finally(() => db.end());
}
