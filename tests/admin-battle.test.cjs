const test = require('node:test'),
    assert = require('node:assert/strict');
const { createApp } = require('../server/dist/main');
const { pool } = require('../server/dist/database/pool');
const { Battle, validate, randomStream } = require('../temp/test/Battle');
const { rules } = require('./fixtures.cjs');
const crypto = require('node:crypto');
test(
    'ADMIN-02 Chrome draft, preview, publish and rollback with pinned battles',
    { skip: process.env.MYSQL_DATABASE !== 'admin02_test' || !process.env.ADMIN02_TEST },
    async (t) => {
        const key = crypto.randomBytes(32).toString('hex');
        process.env.ADMIN_ACCOUNTS = JSON.stringify([
            {
                name: 'tester',
                digest: crypto.createHash('sha256').update(key).digest('hex'),
                permissions: ['view', 'edit', 'publish', 'rollback'],
            },
        ]);
        const app = await createApp(pool(), { owner: () => null });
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
        await p.fill('#key', key);
        await p.click('#enter');
        await p.click('[data-tab=config]');
        async function start() {
            const data = await (await fetch(url + '/v1/config/current')).json();
            return new Battle(validate({ ...data.rules, maps: rules.maps }), 0, null, randomStream(69));
        }
        function stats(b) {
            b.spawn({ kind: 0, at: 0, route: 0 });
            const m = b.mobs.at(-1);
            Object.assign(m, b.stand(0));
            b.attack(0, { kind: 0, level: 1, cd: 0 }, 0);
            return [b.c.version, m.max, m.max - m.hp];
        }
        const old = await start();
        await p.fill('#rows input[name=hp] >> nth=0', '120');
        await p.fill('#rows input[name=damage] >> nth=0', '60');
        await p.fill('#rows input[name="global.normal.hp"] >> nth=0', '1.5');
        assert.equal(await p.textContent('#rows tr:first-child td:last-child'), '180');
        for (const g of await p.locator('#group option').evaluateAll((os) => os.map((o) => o.value)))
            await p.selectOption('#group', g);
        await p.click('#save');
        await p.waitForSelector('#msg:has-text("已保存草稿")');
        await p.click('#validate');
        await p.waitForSelector('#result:has-text("valid")');
        await p.click('#publish');
        await p.waitForSelector('#version:has-text("已切换至 v70")');
        const live = await start();
        assert.deepEqual(stats(old), [69, 100, 48]);
        assert.deepEqual(stats(await start()), [70, 180, 60]);
        await p.fill('#target', '69');
        await p.click('#rollback');
        await p.waitForSelector('#version:has-text("已切换至 v69")');
        assert.deepEqual(stats(live), [70, 180, 60]);
        assert.deepEqual(stats(await start()), [69, 100, 48]);
        await p.click('[data-tab=config]');
        await p.click('#reload');
        await p.waitForSelector('#version:has-text("新草稿 v71")');
    },
);
