const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { postSilver } = require('../server/dist/silver');
const entry = {
    player: randomBytes(32).toString('hex'),
    businessId: 'reward:1',
    reason: '首胜',
    version: 69,
    delta: 100,
};

test('ECO-02 invalid postings never open a transaction', async () => {
    for (const patch of [
        { delta: 0 },
        { delta: 0.1 },
        { delta: 2 ** 53 },
        { version: -1 },
        { reason: ' ' },
        { businessId: 'bad id' },
    ])
        await assert.rejects(postSilver(null, { ...entry, ...patch }), RangeError);
});

test(
    'ECO-02 concurrent retries, overdraft, rollback and ledger reconciliation',
    {
        skip: process.env.MYSQL_DATABASE !== 'eco02_test' || !process.env.ECO02_TEST,
    },
    async (t) => {
        const db = require('../server/dist/database/pool').pool();
        t.after(() => db.end());
        const post = (patch = {}, effect) => postSilver(db, { ...entry, ...patch }, effect);
        const batch = (fn) => Array.from({ length: 24 }, (_, i) => fn(i));
        let effects = 0;
        const rewards = await Promise.all(
            batch(() =>
                post({}, async () => {
                    effects++;
                }),
            ),
        );
        assert.equal(effects, 1);
        assert.equal(rewards.filter((r) => !r.duplicate).length, 1);
        for (const patch of [{ reason: '重玩' }, { delta: 1 }, { version: 70 }])
            await assert.rejects(post(patch), /mismatch/);
        const spends = await Promise.allSettled(
            batch((i) => post({ businessId: 'buy:' + i, reason: '培养', delta: -9 })),
        );
        assert.equal(spends.filter((r) => r.status === 'fulfilled').length, 11);
        for (const r of spends) if (r.status === 'rejected') assert.match(r.reason.message, /Insufficient/);
        assert.deepEqual(await post(), { duplicate: true, before: 0, after: 100 });
        const retry = { businessId: 'reward:2', delta: 20 };
        await assert.rejects(
            post(retry, async () => {
                throw Error('forced failure');
            }),
            /forced failure/,
        );
        assert.deepEqual(await post(retry), { duplicate: false, before: 1, after: 21 });
        const other = randomBytes(32).toString('hex');
        assert.equal((await post({ player: other })).before, 0);
        const [rows] = await db.execute('SELECT * FROM silver_ledger WHERE player=? ORDER BY seq', [
            entry.player,
        ]);
        assert.equal(rows.length, 13);
        let sum = 0;
        for (const row of rows) {
            assert.ok(row.created_at instanceof Date);
            assert.equal(row.version, 69);
            assert.equal(row.balance_before, sum);
            sum += row.delta;
            assert.equal(row.balance_after, sum);
        }
        const [[account]] = await db.execute('SELECT balance FROM silver_accounts WHERE player=?', [
            entry.player,
        ]);
        assert.equal(account.balance, sum);
    },
);
