const test = require('node:test');
const assert = require('node:assert/strict');
test(
    'ECO-04 authenticated purchases, stale offers, retry, rollback and concurrent devices',
    { skip: !/^eco04_test[0-9]*$/.test(process.env.MYSQL_DATABASE) || !process.env.ECO04_TEST },
    async (t) => {
        const db = require('../server/dist/database/pool').pool();
        const player = 'a'.repeat(64);
        const app = await require('../server/dist/main').createApp(db, {
            owner: (token) => (token === 'Bearer other' ? 'b'.repeat(64) : player),
        });
        t.after(() => app.close());
        await app.listen(0, '127.0.0.1');
        const url = (await app.getUrl()) + '/v1/purchases';
        let n = 0;
        const offer = (kind, target, level, cost) => ({
            id: 'purchase-test-' + ++n,
            version: 69,
            kind,
            target,
            level,
            cost,
        });
        async function buy(data, status = 200, token = 'one') {
            const response = await fetch(url, {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + token },
                body: JSON.stringify(data),
            });
            const body = await response.json();
            if (status) assert.equal(response.status, status, JSON.stringify({ data, body }));
            return { ...body, status: response.status };
        }
        const recruit = offer('hero', 'shi-jin', 0, 50);
        await buy(recruit, 409);
        await require('../server/dist/silver').postSilver(db, {
            player,
            businessId: 'seed',
            reason: 'test',
            version: 69,
            delta: 3000,
        });
        await buy({ ...recruit, player }, 400);
        await buy({ ...recruit, version: 68 }, 409);
        await buy({ ...recruit, cost: 1 }, 409);
        await buy(offer('building', 'armory', 0, 100), 409);
        await buy(offer('shock', 'lu', 0, 500), 409);
        const retries = await Promise.all(Array.from({ length: 8 }, () => buy(recruit)));
        assert.equal(retries.filter((r) => !r.duplicate).length, 1);
        assert.ok(retries.every((r) => r.balance === 2950));
        await buy(recruit, 409, 'other');
        await buy({ ...recruit, target: 'lu' }, 409);
        const race = await Promise.all(
            ['one', 'two'].map((token) => buy(offer('hero', 'shi-jin', 1, 200), 0, token)),
        );
        assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
        for (const [level, cost] of [50, 200, 500].entries()) await buy(offer('hero', 'lu', level, cost));
        await buy(offer('hero', 'lu', 3, 500), 409);
        await buy(offer('shock', 'lu', 0, 500));
        await buy(offer('building', 'treasury', 0, 1), 409);
        await buy(offer('building', 'treasury', 0, 100));
        await db.execute('UPDATE battle_progress SET cleared=2 WHERE player=?', [player]);
        await buy(offer('building', 'armory', 0, 100));
        const hall = offer('building', 'hall', 0, 100);
        await db.query(
            "CREATE TRIGGER fail_buy BEFORE INSERT ON player_receipts FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test rollback'",
        );
        try {
            await buy(hall, 503);
        } finally {
            await db.query('DROP TRIGGER fail_buy');
        }
        assert.equal((await buy(hall)).balance, 1200);
        const [[row]] = await db.query(
            'SELECT training,shock,hall,armory,treasury,balance FROM player_growth JOIN battle_progress USING(player) JOIN silver_accounts USING(player)',
        );
        assert.deepEqual(
            { ...row },
            { training: { 'shi-jin': 2, lu: 3 }, shock: 1, hall: 1, armory: 1, treasury: 1, balance: 1200 },
        );
        const [[ledger]] = await db.query(
            'SELECT COUNT(*) AS entries,SUM(delta) AS total FROM silver_ledger',
        );
        assert.equal(ledger.entries, 10);
        assert.equal(Number(ledger.total), 1200);
    },
);
