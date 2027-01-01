const test = require('node:test'),
    assert = require('node:assert/strict');
function rankService(rows) {
    const { RankService } = require('../server/dist/rank/rank.service');
    return new RankService({ pool: { execute: async () => [rows] } });
}
test('RANK-01 offline and refresh from home', async (t) => {
    const { app, tap, labels } = require('./scene.cjs').scene({ silver: 123 });
    const profile = { id: 100005, nickname: '梁山踏浪客18', avatar: 'lu', confirmed: 1 };
    app.network.account = { profile };
    let offline = true;
    const self = { ...profile, score: 3, durationMs: 180123, place: 1, mine: 1 };
    global.wx = {
        async request({ url, data, success, fail }) {
            if (url.endsWith('/rank') && offline) return fail();
            success({
                statusCode: 200,
                data: url.endsWith('/rank') ? await rankService([self]).leaderboard('user', data) : profile,
            });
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
    assert.match(labels(), /景阳冈镇山虎69 24 关.*我的排名  第 10 名   3 关/);
    assert.doesNotMatch(labels(), /模拟|未计时|不同胜关数|上下滑动|重打可刷新/);
    app.hits.find((h) => h.swipe).swipe(900);
    assert.equal(app.rankOffset, 4);
    assert.match(labels(), /梁山踏浪客18 3 关.*梁山追风侠57 3 关.*我的排名/);
    assert.doesNotMatch(labels(), /每周一0点重置/);
    await click(360, 136);
    assert.match(labels(), /每周一0点重置.*我的排名/);
    assert.equal(app.rankWeekly, true);
    assert.doesNotMatch(labels(), /不同胜关数|周一零点|上下滑动/);
    await click(455, 205);
    assert.doesNotMatch(labels(), /最高守住波数|周一零点|未计时/);
    assert.equal(app.rankOffset, 0);
    assert.match(labels(), /景阳冈镇山虎69 48 波.*我的排名  第 12 名   3 波/);
    await click(477, 1044);
    await click(618, 74);
    assert.equal(app.rankEndless, false);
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
        const empty = await post('rank', {}, a);
        assert.equal(empty.top.length, 12);
        assert.equal(empty.self, null);
        assert.deepEqual(await post('rank', {}, b), empty);
        assert.equal((await db.query('SELECT COUNT(*) AS n FROM player_profiles'))[0][0].n, 10);
        assert.equal((await db.query('SELECT COUNT(*) AS n FROM player_receipts'))[0][0].n, 0);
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
        const run = { ...row, level: 'endless', result: 'loss', id: 'endless-test-001' };
        await post('settlements', run, a);
        const board = () => post('rank', { mode: 'endless' }, a);
        assert.equal((await board()).self, null);
        assert.equal((await board()).top[0].score, 48);
        for (const waves of [-1, 1.5, '4', 1000001]) await post('settlements', { ...run, waves }, b, 400);
        await post('settlements', { ...run, waves: 15 }, b);
        await new Promise((resolve) => setTimeout(resolve, 10));
        await post('settlements', { ...run, id: 'endless-test-002', waves: 15 }, a);
        await post('settlements', { ...run, id: 'endless-test-003', waves: 5 }, a);
        assert.equal((await board()).self.place, 8);
        assert.equal((await board()).self.score, 15);
        for (const durationMs of [0, -1, 2.5, '500'])
            await post('settlements', { ...row, durationMs }, a, 400);
        const timed = { ...run, id: 'timed-run-001', waves: 15, durationMs: 50000 };
        await post('settlements', timed, b);
        await post('settlements', { ...timed, durationMs: 49000 }, a);
        assert.equal((await board()).self.place, 8);
        assert.equal((await post('rank', { mode: 'endless' }, b)).self.place, 9);
        await post('settlements', { ...timed, id: 'timed-run-002', durationMs: 49000 }, b);
        assert.equal((await post('rank', { mode: 'endless' }, b)).self.place, 8);
        await db.query(
            "UPDATE player_receipts SET created_at=NOW()-INTERVAL 8 DAY WHERE id LIKE 'rank-test-%'",
        );
        const week = () => post('rank', { weekly: true }, a);
        assert.equal((await week()).self, null);
        for (const [id, durationMs] of [
            ['timed-win-001', 60000],
            ['timed-win-002', 50000],
        ])
            await post('settlements', { ...row, id, durationMs }, a);
        await post(
            'settlements',
            { ...row, id: 'timed-win-003', level: 'birthday-gifts', cleared: 2, durationMs: 40000 },
            a,
        );
        assert.equal((await week()).self.durationMs, 90000);
        assert.equal((await week()).self.score, 2);
        assert.equal((await post('rank', {}, b)).self.score, 2);
        for (let i = 10; i < 110; i++) {
            const user = await post('login', { code: 'rank-' + i });
            await post('profile', { confirm: user.profile.nickname, avatar: 'lu' }, user);
            await post('settlements', { ...run, waves: i + 10 }, user);
        }
        const full = await board();
        assert.equal(full.top.length, 100);
        assert.equal(full.top[99].score, 20);
        assert.equal(full.self.place, 101);
        assert.equal(top.length, 12);
        assert.equal(self.place, 4);
        assert.equal(self.mine, 1);
        assert.deepEqual(top[2], {
            place: 3,
            durationMs: null,
            score: 2,
            avatar: 'lu',
            nickname: b.profile.nickname,
            mine: 0,
        });
        assert.equal(top[3].nickname, a.profile.nickname);
        assert.equal(top[3].score, 1);
        assert.equal((await post('rank', {}, b)).top[3].mine, 1);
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
test('RANK-01 mixed standings avoid nickname collisions and preserve full boards', async () => {
    const { app, labels } = require('./scene.cjs').scene({ silver: 123 });
    const me = { nickname: '清风寨逐月鹰36', place: 1, avatar: 'lu', mine: 1, score: 30 };
    app.network.account = { profile: { ...me, confirmed: 1, id: 100004 } };
    app.home();
    app.rank = { top: [me], self: me };
    app.render();
    assert.doesNotMatch(labels(), /景阳冈镇山虎69/);
    app.rank = await rankService([me]).leaderboard('user', {});
    app.render();
    assert.match(labels(), /清风寨逐月鹰36 30 关.*景阳冈镇山虎69 24 关.*我的排名  第 1 名/);
    app.hits.find((h) => h.swipe).swipe(900);
    assert.match(labels(), /清风寨逐月鹰37 7 关/);
    assert.equal(app.rank.top.length, 12);
    app.rankOffset = 0;
    app.rank = {
        top: Array.from({ length: 100 }, (_, i) => ({
            ...me,
            nickname: '玩家' + i,
            place: i + 1,
            mine: 0,
            score: 1,
        })),
        self: { ...me, place: 101, score: 1 },
    };
    app.render();
    app.hits.find((h) => h.swipe).swipe(10000);
    assert.match(labels(), /玩家99 1 关.*我的排名  第 101 名/);
    assert.doesNotMatch(labels(), /逐月鹰|模拟/);
});

test('RANK-01 stable timed fillers share ranks and leave legacy records untimed', async () => {
    for (const mode of ['campaign', 'endless']) {
        const board = (rows) => rankService(rows).leaderboard('user', mode === 'endless' ? { mode } : {});
        const { top } = await board([]);
        assert.ok(top.every((r) => Number.isSafeInteger(r.durationMs) && r.durationMs > 0));
        assert.deepEqual((await board([])).top, top);
        const real = { ...top[0], nickname: '我', mine: 1 };
        assert.equal((await board([real])).top[1].place, 1);
        const legacy = await board([{ ...real, durationMs: null }]);
        assert.equal(legacy.self.place, 2);
        assert.equal(legacy.self.durationMs, null);
    }
});
