const test = require('node:test');
const assert = require('node:assert/strict');
test(
    'ECO-06 cloud cutover, concurrent retries, legacy claims, rollback and reimport',
    { skip: process.env.MYSQL_DATABASE !== 'eco06_test' || process.env.ECO06_TEST !== '1' },
    async (t) => {
        const db = require('../server/dist/database/pool').pool();
        t.after(() => db.end());
        const { legacy } = require('../server/dist/legacy');
        const save = new (require('../server/dist/save/save.service').SaveService)({ pool: db });
        const rewards = new (require('../server/dist/rewards').RewardsController)({ pool: db });
        const player = require('node:crypto').randomBytes(32).toString('hex');
        const p = {
            version: 5,
            cleared: 6,
            unlocked: require('../server/src/config-69.json').campaign.slice(0, 7),
            silver: 321,
            hall: 1,
            treasury: 2,
            armory: 1,
            training: { lu: 3 },
            shockLevel: 1,
            endlessBest: 18,
            sound: true,
            quests: { muster: { progress: 10, claimed: true }, repel: { progress: 100, claimed: false } },
            challenges: { 'snow-2026': 'claimed' },
        };
        const body = JSON.stringify(p);
        const sync = (revision, body) => save.sync(player, { revision, body });
        const run = (rev = 1, action = 'import') => legacy(db, player, rev, action);
        const row = async (table) =>
            (await db.execute('SELECT * FROM ' + table + ' WHERE player=?', [player]))[0][0];
        await sync(0, body);
        await assert.rejects(run(2));
        const results = await Promise.all(Array.from({ length: 8 }, () => run()));
        assert.equal(results.filter((s) => s === 'imported').length, 1);
        assert.equal(results.filter((s) => s === 'duplicate').length, 7);
        assert.equal((await row('legacy_imports')).body, body);
        assert.deepEqual(await row('battle_progress'), { player, cleared: 6, treasury: 2, best: 18 });
        assert.deepEqual(await row('player_growth'), {
            player,
            training: p.training,
            shock: 1,
            hall: 1,
            armory: 1,
        });
        assert.equal((await row('silver_accounts')).balance, 321);
        for (const rev of [1, 2])
            await assert.rejects(
                sync(rev, JSON.stringify({ ...p, silver: 999, cleared: 0, training: {}, quests: {} })),
                (e) => e.status === 409,
            );
        assert.deepEqual(await sync(1, body), { revision: 2, body });
        const claim = (kind, target) => rewards.claim({ player }, { kind, target, version: 69 });
        for (const [k, id] of [
            ['quest', 'muster'],
            ['challenge', 'snow-2026'],
        ]) {
            const r = await claim(k, id);
            assert.ok(r.duplicate && r.legacy && r.amount === 0);
        }
        await db.execute("UPDATE player_saves SET body='bad',mirror='bad' WHERE player=?", [player]);
        assert.equal(await run(1, 'restore'), 'restored');
        assert.equal(await run(1, 'restore'), 'duplicate');
        assert.deepEqual(await sync(), { revision: 3, body });
        assert.equal((await row('silver_accounts')).balance, 0);
        for (const table of ['battle_progress', 'reward_progress', 'player_growth', 'player_receipts'])
            assert.equal(await row(table), undefined);
        await assert.rejects(run());
        await sync(3, body);
        await run(4);
        const reward = await claim('quest', 'repel');
        assert.ok(reward.amount > 0 && !reward.duplicate);
        await assert.rejects(run(4, 'restore'), /Unsafe restore/);
        assert.equal((await row('silver_accounts')).balance, 321 + reward.amount);
    },
);
