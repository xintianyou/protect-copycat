const mysql = require('mysql2/promise');
function pool(env = process.env) {
    if (!env.MYSQL_DATABASE || !env.MYSQL_USER) throw Error('Set MYSQL_DATABASE and MYSQL_USER');
    return mysql.createPool({
        host: env.MYSQL_HOST || '127.0.0.1',
        port: Number(env.MYSQL_PORT || 3306),
        socketPath: env.MYSQL_SOCKET,
        user: env.MYSQL_USER,
        password: env.MYSQL_PASSWORD,
        database: env.MYSQL_DATABASE,
        connectionLimit: 8,
        queueLimit: 64,
        connectTimeout: 3000,
    });
}
module.exports = pool;
if (require.main === module) {
    const db = pool();
    require('node:fs')
        .readFileSync(__dirname + '/schema.sql', 'utf8')
        .split(';')
        .filter((s) => s.trim())
        .reduce((prev, sql) => prev.then(() => db.query(sql)), Promise.resolve())
        .then(async () => {
            // Upgrade PROFILE-01 installations. Existing accounts start unconfirmed.
            for (const column of ['confirmed BOOLEAN NOT NULL DEFAULT FALSE', 'candidate VARCHAR(32)']) {
                try {
                    await db.query('ALTER TABLE player_profiles ADD COLUMN ' + column);
                } catch (e) {
                    if (e.code !== 'ER_DUP_FIELDNAME') throw e;
                }
            }
        })
        .catch((e) => {
            console.error('schema', e.code);
            process.exitCode = 1;
        })
        .finally(() => db.end());
}
