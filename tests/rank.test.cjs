const test = require('node:test'),
    assert = require('node:assert/strict');
test('RANK-01 offline and refresh from home', async (t) => {
    const { app, tap, labels } = require('./scene.cjs').scene({ silver: 123 });
    const profile = { id: 100005, nickname: '梁山踏浪客18', avatar: 'lu', confirmed: 1 };
    app.network.account = { profile };
    let offline = true;
    const self = { ...profile, score: 3, place: 1, mine: 1 };
    global.wx = {
        request({ url, success, fail }) {
            if (url.endsWith('/rank') && offline) return fail();
            success({ statusCode: 200, data: url.endsWith('/rank') ? { top: [self], self } : profile });
        },
    };
    t.after(() => delete global.wx);
    const click = async (x, y) => {
        tap([x, y]);
        await new Promise(setImmediate);
    };
    app.home();
    app.render();
    await click(64, 74);
    assert.doesNotMatch(labels().split('寨主资料').at(-1), /排行榜/);
    await click(360, 1044);
    assert.match(labels(), /排行榜/);
    await click(618, 74);
    assert.match(labels(), /连接失败/);
    offline = false;
    await click(235, 1044);
    assert.match(labels(), /梁山踏浪客18.*我的排名.*3 分/);
    await click(477, 1044);
    assert.doesNotMatch(labels(), /寨主资料/);
});
test(
    'RANK-01 isolated empty MySQL, authenticated ranking, deduplication, ties and privacy',
    { skip: process.env.RANK_TEST_DB !== '1' },
    async (t) => {
        const db = require('../server/dist/database/pool').pool();
        const sessions = require('../server/dist/auth/sessions').sessions(async (code) => code);
        let server = await require('../server/dist/main').createApp(db, sessions);
        await server.listen(0, '127.0.0.1');
        t.after(() => server.close());
        async function post(path, data, account, status = 200) {
            const r = await fetch(
                'http://127.0.0.1:' + server.getHttpServer().address().port + '/v1/' + path,
                {
                    method: 'POST',
                    headers: { authorization: 'Bearer ' + account?.token },
                    body: JSON.stringify(data),
                },
            );
            assert.equal(r.status, status);
            return r.json();
        }
        const accounts = [];
        await post('rank', {}, undefined, 401);
        for (let i = 0; i < 10; i++) {
            const a = await post('login', { code: 'rank-' + i });
            accounts.push(a);
            await post('profile', { confirm: a.profile.nickname, avatar: 'lu' }, a);
        }
        const a = accounts[0],
            b = accounts[1];
        assert.deepEqual(await post('rank', {}, a), { top: [], self: null });
        const row = {
            id: 'rank-test-001',
            level: 'liangshan',
            amount: 100,
            balance: 100,
            result: 'win',
            cleared: 1,
        };
        for (const change of [{ level: 'fake' }, { cleared: 31 }, { cleared: 0 }])
            await post('settlements', { ...row, ...change }, a, 400);
        await post('rank', { score: 30 }, a, 400);
        for (const user of accounts) await post('settlements', row, user);
        assert.equal((await post('settlements', row, a)).duplicate, true);
        await post('settlements', { ...row, id: 'rank-test-002' }, a);
        await post('settlements', { ...row, id: 'rank-test-002', level: 'birthday-gifts', cleared: 2 }, b);
        const { top, self } = await post('rank', {}, accounts[9]);
        assert.equal(top.length, 8);
        assert.equal(self.place, 10);
        assert.equal(self.mine, 1);
        assert.deepEqual(top[0], { place: 1, score: 2, avatar: 'lu', nickname: b.profile.nickname, mine: 0 });
        assert.equal(top[1].nickname, a.profile.nickname);
        assert.equal(top[1].score, 1);
        assert.deepEqual((await post('rank', {}, b)).top[0].mine, 1);
    },
);
test('RANK-01 reopening ignores an older response', async (t) => {
    const { app } = require('./scene.cjs').scene({ silver: 123 });
    app.network.account = { token: 'local' };
    const requests = [];
    global.wx = { request: ({ success }) => requests.push(success) };
    t.after(() => delete global.wx);
    const old = app.refreshRank();
    app.rank = undefined;
    const current = app.refreshRank();
    const data = { top: [], self: null };
    requests[1]({ statusCode: 200, data });
    await current;
    requests[0]({ statusCode: 200, data: { top: [], self: { place: 9 } } });
    await old;
    assert.deepEqual(app.rank, data);
});
