const test = require('node:test'),
    assert = require('node:assert/strict');
const { createApp } = require('../server/dist/main');
const { pool } = require('../server/dist/database/pool');
const { rewardFor } = require('../temp/test/Growth');
const { trainingInfo } = require('../temp/test/Training');

const crypto = require('node:crypto');
test(
    'ADMIN-03 ECO-07 ADMIN-04 preview, publish, settle, purchase and inspect ledger',
    { skip: !/^admin03_test[0-9]*$/.test(process.env.MYSQL_DATABASE) || !process.env.ADMIN03_TEST },
    async (t) => {
        const key = crypto.randomBytes(32).toString('hex');
        process.env.ADMIN_ACCOUNTS = JSON.stringify([
            {
                name: 'tester',
                salt: '1'.repeat(32),
                hash: crypto
                    .scryptSync(key, '1'.repeat(32), 64, { N: 131072, maxmem: 192 * 1024 * 1024 })
                    .toString('hex'),
                permissions: ['view', 'edit', 'publish', 'rollback'],
            },
        ]);
        const player = 'a'.repeat(64);
        const profiles = pool();
        await profiles.execute('INSERT INTO player_profiles(player,nickname) VALUES(?,?)', [
            player,
            '云中客',
        ]);
        const app = await createApp(profiles, { owner: () => player });
        t.after(() => app.close());
        await app.listen(0, '127.0.0.1');
        const url = await app.getUrl();
        const browser = await require('playwright-core').chromium.launch({ channel: 'chrome' });
        t.after(() => browser.close());
        const p = await browser.newPage();
        p.setDefaultTimeout(4000);
        p.on('dialog', (d) => d.accept());
        p.on('pageerror', (e) => console.error(e));
        await p.goto(url + '/v1/admin');
        await p.fill('#account', 'tester');
        await p.fill('#key', 'wrong');
        await p.click('#enter');
        await p.waitForSelector('#msg:has-text("账号或密码错误")');
        await p.fill('#key', key);
        await p.click('#enter');
        await p.click('[data-tab=config]');
        const groups = p.locator('#economy details');
        for (let i = 0; i < 4; i++) await groups.nth(i).locator('summary').click();
        await groups.nth(0).locator('input').first().fill('160');
        await groups.nth(1).locator('input').first().fill('65');
        await groups.nth(2).locator('input').first().fill('12');
        await groups.nth(3).locator('[name=end]').fill('2027-01-05T00:00:00+08:00');
        await groups.nth(3).locator('[name=waves]').fill('7');
        await groups.nth(3).locator('[name=silver]').fill('45');
        assert.match(await p.textContent('#budget'), /收入.*\(\+75\)\n支出.*\(\+105\)\n结余.*\(-30\)/);
        await p.click('#save');
        await p.waitForSelector('#msg:has-text("已保存草稿")');
        await p.click('#validate');
        await p.waitForSelector('#result:has-text("valid")');
        await p.click('#publish');
        await p.waitForSelector('#version:has-text("已切换至 v70")');
        const { rules: r } = await (await fetch(url + '/v1/config/current')).json();
        assert.deepEqual(
            [r.quests[0].target, r.challenge.end, r.challenge.waves, r.challenge.silver],
            [12, '2027-01-05T00:00:00+08:00', 7, 45],
        );
        const reward = rewardFor(r, { cleared: 0, silver: 0, treasury: 0 }, 0).amount;
        const cost = trainingInfo(r.heroes[0], {}, r.trainingCosts).cost;
        assert.deepEqual([reward, cost], [160, 65]);
        async function post(route, data, status = 200) {
            const res = await fetch(url + '/v1/' + route, {
                method: 'POST',
                headers: { Authorization: 'Bearer one' },
                body: JSON.stringify(data),
            });
            const body = await res.json();
            assert.equal(res.status, status, JSON.stringify(body));
            return body;
        }
        const level = r.campaign[0],
            version = r.version;
        const lock = await post('config/start', { level, version });
        const receipt = await post('settlements', { ...lock, level, result: 'win', durationMs: 600000 });
        assert.equal(receipt.amount, reward);
        const offer = { id: 'purchase-admin03', version, kind: 'hero', target: 'lu', level: 0, cost };
        await post('purchases', { ...offer, cost: 50 }, 409);
        assert.equal((await post('purchases', offer)).balance, reward - cost);
        await p.click('[data-tab=people]');
        await p.fill('#player', '云中');
        await p.click('#lookup');
        await p.waitForSelector('#ledger:has-text("云中客")');
        await p.fill('#player', '100001');
        await p.click('#lookup');
        await p.waitForSelector('#ledger:has-text("余额 95")');
        assert.match(await p.textContent('#ledger'), /v70.*-65.*160 → 95.*\n.*v70.*0 → 160/);
        // ADMIN-04: real postings and an unfinished second stage.
        await post('config/start', { level: r.campaign[1], version });
        await p.click('[data-tab=daily]');
        const total = () => p.locator('#stats tr').first().locator('td').allTextContents();
        await p.click('#report');
        await p.waitForSelector('#stats tr');
        assert.deepEqual(await total(), ['合计', '1', '2', '1', '1', '100.0%', '0', '1', '160', '65']);
        await p.selectOption('#scope', level);
        await p.check('#single');
        await p.fill('#revision', '70');
        await p.click('#report');
        await p.waitForSelector('#summary:has-text("v70")');
        assert.deepEqual(await total(), ['合计', '1', '1', '1', '1', '100.0%', '0', '0', '160', '0']);
        await p.fill('#revision', '69');
        await p.click('#report');
        await p.waitForSelector('#summary:has-text("无记录")');
        await p.click('[data-tab=people]');
        await p.fill('#player', 'b'.repeat(64));
        await p.click('#lookup');
        await p.waitForSelector('#ledger:has-text("未找到账户")');
    },
);

test(
    'ADMIN-04 Beijing boundaries, last start per player and campaign denominator',
    { skip: !/^admin03_test[0-9]*$/.test(process.env.MYSQL_DATABASE) || !process.env.ADMIN03_TEST },
    async (t) => {
        const { metrics } = require('../server/dist/metrics');
        const db = pool();
        t.after(() => db.end());
        const date = '2020-01-01';
        const midnight = Date.parse(date + 'T00:00:00+08:00') / 1000;
        for (const [offset, user, level, result] of [
            [-1, 'c', 'one', 'loss'],
            [0, 'a', 'one', 'loss'],
            [1, 'a', 'one', 'win'],
            [2, 'b', 'two', 'loss'],
            [3, 'a', 'endless', 'loss'],
            [86400, 'b', 'one', 'win'],
        ]) {
            const player = user.repeat(64),
                id = 'b-' + crypto.randomBytes(16).toString('hex');
            await db.query(
                'INSERT INTO battle_versions(id,player,level,version,created_at) VALUES(?,?,?,69,FROM_UNIXTIME(?))',
                [id, player, level, midnight + offset],
            );
            await db.query('INSERT INTO player_receipts(player,id,body) VALUES(?,?,?)', [
                player,
                id,
                JSON.stringify({ result }),
            ]);
        }
        const [all] = await metrics(db, { date });
        assert.deepEqual(
            [all.active, all.games, all.attempts, all.wins, all.lost, all.pending].map(Number),
            [2, 4, 3, 1, 1, 0],
        );
        const [one] = await metrics(db, { date, level: 'one' });
        assert.equal(Number(one.lost), 0);
        await assert.rejects(metrics(db, { date: '2027-02-29' }), { status: 400 });
    },
);
