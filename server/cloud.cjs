const { createHash } = require('node:crypto');
const digest = (body) => createHash('sha256').update(body).digest('hex');
module.exports = async function cloud(db, player, input, reply) {
    const { revision, body } = input || {};
    if (body !== undefined) {
        if (!Number.isSafeInteger(revision) || revision < 0 || typeof body !== 'string') return reply(400);
        let p;
        try {
            p = JSON.parse(body);
        } catch {
            return reply(400);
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
            return reply(400);
        const values = [body, body, digest(body), player];
        try {
            const [r] =
                revision === 0
                    ? await db.execute(
                          'INSERT INTO player_saves(body,mirror,digest,player,revision) VALUES(?,?,?,?,1)',
                          values,
                      )
                    : await db.execute(
                          'UPDATE player_saves SET body=?,mirror=?,digest=?,revision=revision+1 WHERE player=? AND revision=?',
                          [...values, revision],
                      );
            if (r.affectedRows) return reply(200, { revision: revision + 1, body });
        } catch (e) {
            if (e.code !== 'ER_DUP_ENTRY') throw e;
        }
    }
    const [rows] = await db.execute('SELECT * FROM player_saves WHERE player=?', [player]);
    const row = rows[0];
    if (!row) return reply(body === undefined ? 200 : 409, { revision: 0, body: null });
    const valid = [row.body, row.mirror].find((s) => digest(s) === row.digest);
    if (!valid) return reply(503);
    if (valid !== row.body || valid !== row.mirror)
        await db.execute('UPDATE player_saves SET body=?,mirror=? WHERE player=? AND revision=?', [
            valid,
            valid,
            player,
            row.revision,
        ]);
    return reply(body === undefined || body === valid ? 200 : 409, { revision: row.revision, body: valid });
};
