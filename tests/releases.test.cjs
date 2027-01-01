const { settlementPayload } = require('../temp/test/Network');
const test = require('node:test');
const assert = require('node:assert/strict');
const { operate } = require('../server/dist/releases');
const { createApp } = require('../server/dist/main');
const { Battle } = require('../temp/test/Battle');
const { rules } = require('./fixtures.cjs');
const { initialProgress, settleBattle } = require('../temp/test/Progress');

test(
    'CFG-04 ECO-03 publish and rollback preserve active battles, rewards and immutable history',
    {
        skip:
            !(process.env.MYSQL_DATABASE === 'cfg04_test' && process.env.CFG04_TEST) &&
            !(process.env.MYSQL_DATABASE === 'eco03_test' && process.env.ECO03_TEST),
    },
    async (t) => {
        const db = require('../server/dist/database/pool').pool();
        const app = await createApp(db, {
            owner: (token) => (token === 'Bearer test' ? 'a'.repeat(64) : 'b'.repeat(64)),
        });
        t.after(() => app.close());
        await app.listen(0, '127.0.0.1');
        const url = (await app.getUrl()) + '/v1/';
        const get = async (key = 'current') => (await fetch(url + 'config/' + key)).json();
        async function post(route, data, status = 200, token = 'test') {
            const response = await fetch(url + route, {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + token },
                body: JSON.stringify(data),
            });
            assert.equal(response.status, status, route);
            return response.json();
        }
        const level = rules.campaign[0];
        async function start() {
            const packet = await get();
            const b = new Battle({ ...packet.rules, maps: rules.maps });
            b.battleId = (await post('config/start', { version: packet.version, level })).id;
            return b;
        }
        const old = await start();
        assert.equal(old.c.version, 69);
        const draft = (await get()).rules;
        draft.version = 70;
        draft.gate = 0;
        const bad = await operate(db, 'draft', draft);
        await assert.rejects(operate(db, 'publish', bad.id));
        assert.equal((await get()).version, 69);
        draft.gate = 1555;
        draft.stages[0].firstRewards[0].amount = 150;
        const good = await operate(db, 'draft', draft);
        assert.deepEqual((await operate(db, 'diff', good.id)).map((d) => d.path).sort(), [
            'rules.gate',
            'rules.stages.0.firstRewards.0.amount',
            'rules.version',
        ]);
        await operate(db, 'validate', good.id);
        const attempts = await Promise.allSettled([
            operate(db, 'publish', good.id),
            operate(db, 'publish', good.id),
        ]);
        assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1);
        await post('config/start', { level, version: 69 }, 409);
        const newer = await start();
        await assert.rejects(operate(db, 'rollback', 71));
        await operate(db, 'rollback', 69);
        const restored = await start();
        assert.deepEqual((await get(70)).rules, draft);
        assert.deepEqual([old.c.gate, newer.c.gate, restored.c.gate], [rules.gate, 1555, rules.gate]);
        for (const [battle, amount] of [
            [newer, 150],
            [old, 100],
            [restored, 100],
        ]) {
            const profile = initialProgress(rules.campaign);
            battle.mode = 'win';
            battle.defendedSeconds = 300;
            settleBattle(profile, battle, true);
            const row = settlementPayload(profile.pending[0]);
            assert.equal(profile.pending[0].amount, amount);
            for (const field of ['amount', 'balance', 'cleared'])
                await post('settlements', { ...row, [field]: 0 }, 400);
            await post('settlements', { ...row, durationMs: 100000 }, 400);
            assert.equal(row.id, battle.battleId);
            await post('settlements', { ...row, version: 71 }, 409);
            await post('settlements', row, 409, 'other');
            const batch = await Promise.all(Array.from({ length: 8 }, () => post('settlements', row)));
            assert.equal(batch.filter((r) => !r.duplicate).length, 1);
            assert.ok(batch.every((r) => r.amount === (battle === newer ? 150 : 30)));
            await post('settlements', { ...row, durationMs: 301000 }, 409);
        }
        const run = async (level, waves, status = 200) => {
            const lock = await post('config/start', { level, version: 69 });
            return post(
                'settlements',
                { ...lock, level, result: waves === undefined ? 'win' : 'loss', waves, durationMs: 600000 },
                status,
            );
        };
        await run(rules.campaign[2], undefined, 409);
        await run('endless', 10, 409);
        const player = 'a'.repeat(64);
        await db.execute('UPDATE battle_progress SET treasury=2 WHERE player=?', [player]);
        assert.equal((await run(level)).amount, 50);
        for (const id of rules.campaign.slice(1, 6)) await run(id);
        for (const [waves, gain] of [
            [5, 5],
            [12, 10],
            [10, 0],
            [15, 5],
        ]) {
            const receipt = await run('endless', waves);
            assert.equal(receipt.amount, gain);
            assert.equal(receipt.best, Math.max(waves, waves === 10 ? 12 : 0));
        }
        const [[audit]] = await db.execute(
            'SELECT COUNT(*) n,SUM(delta) total,MAX(balance_after) balance FROM silver_ledger WHERE player=?',
            [player],
        );
        assert.equal(audit.n, 12);
        assert.equal(Number(audit.total), audit.balance);
        assert.deepEqual(
            (await operate(db, 'history')).map((e) => e.action),
            ['rollback', 'publish', 'draft', 'draft'],
        );
    },
);
