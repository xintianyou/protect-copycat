import * as mysql from 'mysql2/promise';
export function pool(env = process.env) {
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
