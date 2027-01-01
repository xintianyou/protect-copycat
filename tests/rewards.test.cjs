const test = require('node:test');
const assert = require('node:assert/strict');
test('ECO-05 replay derives summon and kill counts and rejects incomplete logs', () => {
    const { replay } = require('../server/dist/rewards');
    const rules = require('../server/src/config-69.json');
    const actions = [[1], [2, 15, 0], [3]];
    const run = () => replay(rules, 0, 'b-' + '0'.repeat(32), actions, 'loss');
    assert.throws(run);
    actions.push([0, 6000], [4, 2], [0, 6000]);
    const b = run();
    assert.equal(b.recruits, 1);
    assert.equal(b.kills, 53);
});
test(
    'ECO-05 server time, account isolation, settlement and multi-device claim retries',
    { skip: !/^eco05_test[0-9]*$/.test(process.env.MYSQL_DATABASE) || !process.env.ECO05_TEST },
    async (t) => {
        const db = require('../server/dist/database/pool').pool();
        const player = 'a'.repeat(64);
        const app = await require('../server/dist/main').createApp(db, {
            owner: (token) => (token === 'Bearer other' ? 'b'.repeat(64) : player),
        });
        t.after(() => app.close());
        await app.listen(0, '127.0.0.1');
        const url = (await app.getUrl()) + '/v1/';
        async function post(route, data, status = 200, token = 'one') {
            const r = await fetch(url + route, {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + token },
                body: JSON.stringify(data),
            });
            const body = await r.json();
            assert.equal(r.status, status, JSON.stringify({ route, data, body }));
            return body;
        }
        const { challenge, campaign } = require('../server/src/config-69.json');
        const start = Date.parse(challenge.start),
            end = Date.parse(challenge.end);
        let now = start - 1;
        t.mock.method(Date, 'now', () => now);
        const event = { kind: 'challenge', target: challenge.id, version: 69 };
        const quest = { kind: 'quest', target: 'rematch', version: 69 };
        const claim = (data, status, token) => post('claims', data, status, token);
        async function settle(waves, token = 'one') {
            const level = waves === undefined ? campaign[0] : 'endless';
            const lock = await post('config/start', { level, version: 69 }, 200, token);
            const row = {
                ...lock,
                level,
                waves,
                result: waves === undefined ? 'win' : 'loss',
                durationMs: 600000,
            };
            await post('settlements', row, 200, token);
            assert.ok((await post('settlements', row, 200, token)).duplicate);
        }
        await claim({ ...quest, amount: 100 }, 400);
        await settle();
        await claim(quest, 409);
        await settle();
        await claim({ ...quest, version: 68 }, 409);
        assert.equal((await claim(quest)).amount, 40);
        await claim(quest, 409, 'other');
        await db.execute('UPDATE battle_progress SET cleared=6');
        await db.execute('INSERT INTO battle_progress(player,cleared) VALUES (?,6)', ['b'.repeat(64)]);
        await settle(5);
        now = start;
        await claim(event, 409);
        await settle(4);
        await claim(event, 409);
        await settle(5);
        const rows = await Promise.all(
            Array.from({ length: 8 }, (_, i) => claim(event, 200, i % 2 ? 'one' : 'two')),
        );
        assert.equal(rows.filter((r) => !r.duplicate).length, 1);
        assert.ok(rows.every((r) => r.amount === 30));
        now = end - 1;
        await settle(5, 'other');
        now = end;
        await claim(event, 409, 'other');
        assert.ok((await claim(event, 200, 'two')).duplicate);
        const [[r]] = await db.query(
            "SELECT COUNT(*) n,SUM(delta) total FROM silver_ledger WHERE business_id LIKE 'quest:%' OR business_id LIKE 'challenge:%'",
        );
        assert.equal(r.n, 2);
        assert.equal(+r.total, 70);
    },
);
