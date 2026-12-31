const { leaderboard, validWin } = require('./rank.cjs');
const { createServer } = require('node:http');
function service(db = require('./mysql.cjs')(), sessions = require('./session.cjs')()) {
    const server = createServer(async (req, res) => {
        function reply(status, data = {}) {
            res.writeHead(status, {
                'content-type': 'application/json',
                'cache-control': 'no-store',
                'access-control-allow-origin': '*',
                'access-control-allow-headers': 'content-type, authorization',
                'access-control-allow-methods': 'GET,POST,OPTIONS',
            });
            res.end(JSON.stringify(data));
        }
        if (req.method === 'OPTIONS') return reply(204);
        if (req.method === 'GET' && req.url === '/health') {
            try {
                await db.query('SELECT id FROM player_receipts LIMIT 0');
                return reply(200, { ok: true });
            } catch {
                return reply(503);
            }
        }
        if (
            req.method !== 'POST' ||
            !['/v1/rank', '/v1/profile', '/v1/save', '/v1/settlements', '/v1/login'].includes(req.url)
        )
            return reply(404);
        const player = sessions.owner(req.headers?.authorization);
        if (req.url !== '/v1/login' && !player) return reply(401);
        let row;
        try {
            let body = '';
            req.setEncoding?.('utf8');
            for await (const chunk of req) {
                body += chunk;
                if (body.length > (req.url === '/v1/save' ? 131072 : 2048)) return reply(413);
            }
            if (req.url === '/v1/login') {
                const code = JSON.parse(body)?.code;
                try {
                    const result = await sessions.login(code);
                    if (result) result.profile = await require('./profile.cjs')(db, result.player);
                    return result ? reply(200, result) : reply(401);
                } catch {
                    return reply(503);
                }
            }
            if (req.url === '/v1/rank') {
                if (Object.keys(JSON.parse(body)).length) return reply(400);
                try {
                    return reply(200, await leaderboard(db, player));
                } catch {
                    return reply(503);
                }
            }
            if (req.url === '/v1/profile') {
                const input = JSON.parse(body);
                try {
                    const profile = await require('./profile.cjs')(db, player, input);
                    if (profile?.conflict) return reply(409);
                    return profile ? reply(200, profile) : reply(400);
                } catch {
                    return reply(503);
                }
            }
            if (req.url === '/v1/save') {
                const input = JSON.parse(body);
                try {
                    return await require('./cloud.cjs')(db, player, input, reply);
                } catch {
                    return reply(503);
                }
            }
            const { id, level, result, amount, cleared, balance } = JSON.parse(body);
            if (
                typeof id !== 'string' ||
                !/^[a-z0-9-]{12,80}$/.test(id) ||
                typeof level !== 'string' ||
                !/^[a-z0-9-]{1,80}$/.test(level) ||
                !['win', 'loss'].includes(result) ||
                (result === 'win' && !validWin(level, cleared)) ||
                ![amount, cleared, balance].every((n) => Number.isSafeInteger(n) && n >= 0)
            )
                return reply(400);
            row = { id, level, result, amount, cleared, balance };
        } catch {
            return reply(400);
        }
        try {
            const body = JSON.stringify(row);
            try {
                await db.execute('INSERT INTO player_receipts (player,id,body) VALUES (?,?,?)', [
                    player,
                    row.id,
                    body,
                ]);
                return reply(200, { id: row.id, duplicate: false });
            } catch (error) {
                if (error.code !== 'ER_DUP_ENTRY') throw error;
            }
            const [rows] = await db.execute('SELECT body FROM player_receipts WHERE player=? AND id=?', [
                player,
                row.id,
            ]);
            if (!rows.length) return reply(503);
            if (rows[0].body !== body) return reply(409);
            reply(200, { id: row.id, duplicate: true });
        } catch {
            console.error('[NET-01] storage unavailable');
            reply(503);
        }
    });
    server.on('close', () => db.end());
    return server;
}
module.exports = service;
if (require.main === module) service().listen(8787, '127.0.0.1');
