const test = require('node:test'),
    assert = require('node:assert/strict');
const { ProfileService } = require('../server/dist/profile/profile.service');
test('PROFILE-01 confirmed home editor scrolls, previews, cancels, retries and saves both fields', async (t) => {
    const { app, tap, touch, labels } = require('./scene.cjs').scene({ silver: 123 });
    const info = { id: 100001, nickname: '梁山踏浪客18', avatar: 'wu-song', confirmed: 1 };
    app.network.account = { profile: { ...info } };
    let offline = false,
        finish;
    global.wx = {
        onKeyboardInput() {},
        offKeyboardInput() {},
        offKeyboardComplete() {},
        onKeyboardComplete(fn) {
            finish = fn;
        },
        showKeyboard({ defaultValue }) {
            assert.equal(defaultValue, '水泊逐风侠22');
            finish({ value: '寨主小七' });
        },
        request({ data, success, fail }) {
            if (offline) return fail();
            if (data.edit) Object.assign(info, { nickname: data.confirm, avatar: data.avatar });
            success({
                statusCode: 200,
                data: { ...info, nickname: data.preview ? '水泊逐风侠22' : info.nickname },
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
    assert.match(labels(), /寨主资料.*选择头像.*设置昵称.*梁山踏浪客18.*确定.*玩家ID：100001/);
    assert.doesNotMatch(labels(), /免费换个昵称|招募好汉后解锁/);
    assert.deepEqual(
        app.hits.filter((h) => h.horizontal).map((h) => h.w),
        [120, 120, 120, 120, 60],
    );
    await click(541, 758);
    assert.match(labels(), /水泊逐风侠22/);
    await click(150, 423);
    assert.match(labels(), /×.*随机.*玩家 ID.*复制/);
    await click(646, 423);
    assert.equal(app.identity.offset, 300);
    await click(74, 423);
    assert.equal(app.identity.offset, 0);
    await click(667, 205);
    assert.doesNotMatch(labels(), /寨主资料/);
    assert.equal(info.nickname, '梁山踏浪客18');
    assert.deepEqual(app.playerInfo, info);
    assert.equal(info.avatar, 'wu-song');
    await click(64, 74);
    assert.equal(app.identity.nickname, '梁山踏浪客18');
    assert.equal(app.identity.avatar, 'wu-song');
    touch('down', [550, 423]);
    touch('up', [250, 423]);
    await click(450, 423);
    assert.equal(app.identity.avatar, 'wu-song');
    app.profile.training['shi-jin'] = 1;
    app.render();
    await click(450, 423);
    await click(541, 758);
    await click(310, 758);
    offline = true;
    await click(360, 1044);
    assert.match(labels(), /寨主小七.*连接失败/);
    assert.equal(info.nickname, '梁山踏浪客18');
    offline = false;
    await click(360, 1044);
    assert.equal(app.playerInfo.avatar, 'shi-jin');
    assert.equal(app.playerInfo.nickname, '寨主小七');
    assert.equal(app.profile.silver, 123);
    assert.doesNotMatch(labels(), /寨主资料/);
    await click(64, 74);
    assert.match(labels(), /寨主小七/);
    assert.equal(app.identity.offset, 300);
});
test(
    'PROFILE-01/02 MySQL and HTTP: legacy, concurrent login, duplicate names, devices and ownership',
    { skip: process.env.NET_MYSQL !== '1' },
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
        const code = require('node:crypto').randomUUID();
        const legacy = await sessions.login(code);
        const save = { version: 5, silver: 123, cleared: 0, training: {}, unlocked: [], quests: {} };
        await post('save', { revision: 0, body: JSON.stringify(save) }, legacy);
        const first = await post('profile', {}, legacy);
        const login = () => post('login', { code: code + 'b' });
        const accounts = await Promise.all(Array.from({ length: 16 }, login));
        const b = accounts[0];
        for (const a of accounts) assert.deepEqual(a.profile, b.profile);
        assert.notEqual(first.id, b.profile.id);
        assert.equal(first.avatar, 'lu');
        let count = 0;
        const changed = await server
            .get(ProfileService)
            .getOrUpdate(legacy.player, { rename: true }, () =>
                ++count === 1 ? b.profile.nickname : '梁山' + code.slice(0, 12),
            );
        assert.equal(count, 2);
        assert.equal(changed.id, first.id);
        await post('profile', { nickname: 'test' }, legacy, 400);
        await post('profile', { avatar: 'shi-jin' }, legacy, 400);
        await post('profile', {}, null, 401);
        const renamed = await post('profile', { rename: true }, legacy);
        assert.notEqual(renamed.nickname, changed.nickname);
        assert.equal(renamed.id, first.id);
        assert.deepEqual(JSON.parse((await post('save', {}, legacy)).body), save);
        save.training['shi-jin'] = 1;
        await post('save', { revision: 1, body: JSON.stringify(save) }, legacy);
        const updated = await post('profile', { avatar: 'shi-jin' }, legacy);
        assert.equal(updated.avatar, 'shi-jin');
        assert.deepEqual((await post('login', { code })).profile, updated);
        assert.deepEqual(await post('profile', {}, b), b.profile);
        assert.equal(updated.confirmed, 0);
        let tries = 0;
        const draft = await server
            .get(ProfileService)
            .getOrUpdate(legacy.player, { preview: true }, () =>
                ++tries === 1 ? b.profile.nickname : '水泊' + code.slice(0, 8),
            );
        assert.equal(tries, 2);
        assert.deepEqual((await post('login', { code })).profile, updated);
        const confirm = { avatar: 'lin', confirm: draft.nickname };
        await post('profile', { ...confirm, avatar: 'qin-ming' }, legacy, 400);
        await post('profile', { ...confirm, confirm: '不合法!' }, legacy, 400);
        await server.get(ProfileService).getOrUpdate(b.player, { rename: true }, () => draft.nickname);
        await post('profile', confirm, legacy, 409);
        assert.deepEqual(await post('profile', {}, legacy), updated);
        confirm.confirm = '寨主' + code.slice(0, 8);
        const saved = { ...updated, avatar: 'lin', nickname: confirm.confirm, confirmed: 1 };
        for (const result of await Promise.all([1, 2].map(() => post('profile', confirm, legacy))))
            assert.deepEqual(result, saved);
        assert.deepEqual((await post('login', { code })).profile, saved);
        assert.deepEqual(JSON.parse((await post('save', {}, legacy)).body), save);
        assert.equal((await post('profile', {}, b)).confirmed, 0);
        await server.close();
        server = await require('../server/dist/main').createApp(
            undefined,
            require('../server/dist/auth/sessions').sessions(async (code) => code),
        );
        await server.listen(0, '127.0.0.1');
        await post('profile', {}, legacy, 401);
        assert.deepEqual((await post('login', { code })).profile, saved);
        const logged = await post('login', { code });
        const preview = await post('profile', { preview: true }, logged);
        assert.notEqual(preview.nickname, saved.nickname);
        assert.deepEqual(await post('profile', {}, logged), saved);
        const edit = { edit: true, confirm: preview.nickname, avatar: 'wu-song' };
        await post('profile', { ...edit, confirm: '!' }, logged, 400);
        await post('profile', { ...edit, confirm: draft.nickname }, logged, 409);
        await post('profile', { ...edit, avatar: 'qin-ming' }, logged, 400);
        const edited = { ...saved, nickname: edit.confirm, avatar: edit.avatar };
        assert.deepEqual(await post('profile', edit, logged), edited);
        assert.deepEqual(await post('profile', confirm, logged), edited);
        assert.deepEqual((await post('login', { code })).profile, edited);
    },
);

test('PROFILE-02 first return, reentry, preview, offline retry, double tap and account switch', async (t) => {
    const { app, tap, labels, touch } = require('./scene.cjs').scene({ silver: 123 });
    const info = { id: 123456, nickname: '梁山踏浪客18', avatar: 'lu', confirmed: 0 };
    const account = { profile: { ...info } };
    app.network.account = account;
    let attempts = 0,
        rolls = 0;
    global.wx = {
        request({ data, success, fail }) {
            if (data.preview)
                return success({ statusCode: 200, data: { ...info, nickname: '水泊逐风侠' + ++rolls } });
            if (++attempts === 1) return fail();
            assert.deepEqual(data, { confirm: '水泊逐风侠2', avatar: 'lin' });
            success({
                statusCode: 200,
                data: { ...info, nickname: data.confirm, avatar: data.avatar, confirmed: 1 },
            });
        },
    };
    t.after(() => delete global.wx);
    const home = () => {
        app.home();
        app.render();
    };
    home();
    assert.equal(app.profile.cleared, 0);
    assert.match(labels(), /初入梁山.*梁山踏浪客18/);
    const click = async (x, y) => {
        tap([x, y]);
        await new Promise(setImmediate);
    };
    assert.doesNotMatch(labels(), /左右滑动|掷骰随机/);
    assert.match(labels(), /玩家ID：123456/);
    assert.deepEqual(
        app.p.textPositions.filter((t) => t.s === '确定').map((t) => t.x),
        [360, 360],
    );
    assert.deepEqual(
        app.hits.filter((h) => h.horizontal).map((h) => h.w),
        [120, 120, 120, 120, 60],
    );
    const copies = [];
    global.wx.setClipboardData = ({ data, success }) => {
        copies.push(data);
        success();
    };
    await click(337, 899);
    await click(461, 899);
    assert.deepEqual(copies, ['123456', '123456']);
    assert.match(labels(), /玩家ID已复制/);
    global.wx.setClipboardData = ({ fail }) => fail();
    await click(461, 899);
    assert.match(labels(), /复制失败/);
    touch('down', [420, 423]);
    touch('move', [382, 423]);
    assert.equal(app.p.scroll, 38);
    touch('move', [355, 423]);
    assert.equal(app.p.scroll, 65);
    touch('up', [150, 423]);
    assert.equal(app.identity.offset, 270);
    touch('down', [150, 423]);
    touch('up', [420, 423]);
    assert.equal(app.identity.offset, 0);
    let finish;
    Object.assign(global.wx, {
        onKeyboardInput() {},
        offKeyboardInput() {},
        offKeyboardComplete() {},
        onKeyboardComplete(fn) {
            finish = fn;
        },
        showKeyboard({ defaultValue }) {
            assert.equal(defaultValue, info.nickname);
            finish({ value: '山寨客7' });
        },
    });
    await click(310, 758);
    assert.match(labels(), /山寨客7/);
    assert.equal(app.identity.avatar, 'lu');
    const i = app.c.heroes.findIndex((h) => h.heroId === 'lin');
    await click(162 + i * 132, 423);
    assert.equal(app.identity.avatar, 'lin');
    await click(541, 758);
    await click(541, 758);
    assert.deepEqual(account.profile, info);
    await click(360, 1044);
    assert.match(labels(), /连接失败/);
    tap([360, 1044]);
    await click(360, 1044);
    assert.equal(attempts, 2);
    home();
    assert.doesNotMatch(labels(), /初入梁山/);
    assert.equal(app.profile.silver, 123);
    app.network.account = { profile: { ...info, id: 123457 } };
    home();
    assert.match(labels(), /初入梁山.*123457/);
    app.network.account = account;
    home();
    assert.doesNotMatch(labels(), /初入梁山/);
});
