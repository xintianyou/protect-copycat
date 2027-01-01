const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, createHash } = require('node:crypto');
const { createApp } = require('../server/dist/main');
const { pool } = require('../server/dist/database/pool');
test(
    'ADMIN-01 independent permissions, immutable audit filters and session revocation',
    { skip: process.env.MYSQL_DATABASE !== 'admin01_test' || !process.env.ADMIN01_TEST },
    async (t) => {
        const roles = ['view', 'edit', 'publish', 'rollback'];
        const keys = roles.map(() => randomBytes(32).toString('hex'));
        process.env.ADMIN_ACCOUNTS = JSON.stringify(
            roles.map((name, i) => ({
                name,
                digest: createHash('sha256').update(keys[i]).digest('hex'),
                permissions: [name],
            })),
        );
        const db = pool();
        const app = await createApp(db, { owner: () => 'a'.repeat(64) });
        t.after(() => app.close());
        await app.listen(0, '127.0.0.1');
        const url = (await app.getUrl()) + '/v1/';
        async function call(action, key, data = {}, status = 200) {
            const res = await fetch(url + 'admin/' + action, {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + key },
                body: JSON.stringify(data),
            });
            assert.equal(res.status, status, action);
            return res.json();
        }
        await call('login', randomBytes(32).toString('hex'), {}, 401);
        await call('history', keys[0], {}, 401);
        const tokens = await Promise.all(keys.map(async (k) => (await call('login', k)).token));
        for (const [action, role] of Object.entries({
            history: 'view',
            diff: 'view',
            draft: 'edit',
            validate: 'edit',
            simulation: 'edit',
            publish: 'publish',
            rollback: 'rollback',
        }))
            for (const [i, key] of tokens.entries()) if (roles[i] !== role) await call(action, key, {}, 403);
        const [view, edit, publish, rollback] = tokens;
        const rules = (await (await fetch(url + 'config/current')).json()).rules;
        assert.equal(rules.version, 69);
        const gate = rules.gate;
        rules.gate++;
        rules.version++;
        const { id } = await call('draft', edit, { rules, actor: 'fake' });
        assert.equal((await call('diff', view, { id })).length, 2);
        assert.ok((await call('validate', edit, { id })).valid);
        const pair = await call('simulation', edit, { id });
        assert.deepEqual(pair.draft, rules);
        assert.equal(pair.live.gate, gate);
        assert.equal(pair.id, id);
        assert.ok(pair.maps.length > 0);
        await call('publish', publish, { id });
        await call('simulation', edit, { id }, 409);
        await call('rollback', rollback, { version: 69 });
        const rows = await call('history', view);
        assert.deepEqual(
            rows.map((r) => r.actor),
            ['admin/rollback', 'admin/publish', 'admin/edit'],
        );
        assert.deepEqual(
            rows.map((r) => r.changes.find((c) => c.path === 'rules.gate')).map((c) => [c.before, c.after]),
            [
                [gate + 1, gate],
                [gate, gate + 1],
                [gate, gate + 1],
            ],
        );
        assert.equal((await call('history', view, { version: 70 })).length, 2);
        const time = rows[1].time;
        assert.deepEqual(
            await call('history', view, { actor: 'admin/publish', version: 70, from: time, until: time + 1 }),
            [rows[1]],
        );
        assert.deepEqual(await call('history', view, { until: rows[2].time }), []);
        await call('logout', view);
        await call('history', view, {}, 401);
    },
);

test('ADMIN-07 malformed account settings disable all admins without breaking startup', async (t) => {
    const { AdminController } = require('../server/dist/admin');
    const previous = process.env.ADMIN_ACCOUNTS;
    t.after(() => {
        if (previous === undefined) delete process.env.ADMIN_ACCOUNTS;
        else process.env.ADMIN_ACCOUNTS = previous;
    });
    const log = t.mock.method(console, 'error', () => {});
    for (const value of ['[bad', '[{}]', 'null']) {
        process.env.ADMIN_ACCOUNTS = value;
        const controller = new AdminController({});
        assert.deepEqual(controller.users, []);
        assert.match(controller.page(), /管理员登录/);
        assert.equal(log.mock.calls.at(-1).arguments.length, 1);
        assert.equal(
            log.mock.calls.at(-1).arguments[0],
            '[admin] Invalid ADMIN_ACCOUNTS. Administrator login disabled.',
        );
    }
});
