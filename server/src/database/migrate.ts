import { pool } from './pool';
import { readFileSync } from 'node:fs';
const db = pool();
async function migrate() {
    for (const sql of readFileSync(__dirname + '/../../schema.sql', 'utf8').split(';')) {
        if (sql.trim()) await db.query(sql);
    }
    // Upgrade PROFILE-01 installations. Existing accounts start unconfirmed.
    for (const column of ['confirmed BOOLEAN NOT NULL DEFAULT FALSE', 'candidate VARCHAR(32)']) {
        try {
            await db.query('ALTER TABLE player_profiles ADD COLUMN ' + column);
        } catch (e) {
            if ((e as NodeJS.ErrnoException).code !== 'ER_DUP_FIELDNAME') throw e;
        }
    }
}
migrate()
    .catch((e) => {
        console.error('schema', e.code);
        process.exitCode = 1;
    })
    .finally(() => db.end());
