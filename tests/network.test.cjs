const test = require('node:test'),
    assert = require('node:assert/strict');
const { Network } = require('../temp/test/Network.js');
const { settleBattle, save, read } = require('../temp/test/Progress.js');
const { scene } = require('./scene.cjs');
const { rules } = require('./fixtures.cjs');
const service = require('../server/dist/main').createApp;
test('NET-01 offline start, battle disconnect, restart, lost acknowledgement and replay', async (t) => {
    const records = new Map();
    let now = 0;
    const sessions = require('../server/dist/auth/sessions').sessions(
        async (code) => ({ first: 'a', again: 'a', other: 'b' })[code],
        () => now,
    );
    const server = await service(
        process.env.NET_MYSQL === '1'
            ? undefined
            : {
                  async query() {},
                  end() {},
                  async execute(sql, [player, id, body]) {
                      if (sql.includes('player_profiles')) {
                          if (sql.startsWith('SELECT')) return [[records.get(player)]];
                          records.set(player, { id: 1, nickname: id, avatar: 'lu' });
                          return;
                      }
                      id = player + id;
                      if (sql.startsWith('SELECT')) return [[{ body: records.get(id) }]];
                      if (records.has(id)) throw Object.assign(Error(), { code: 'ER_DUP_ENTRY' });
                      records.set(id, body);
                  },
              },
        sessions,
    );
    const http = process.env.NET_HTTP === '1';
    if (http) await server.listen(0, '127.0.0.1');
    else await server.init();
    t.after(() => server.close());
    const base = http ? await server.getUrl() : 'mock';
    // Exercise the Nest router without binding a port in the default suite.
    const transport = http
        ? fetch
        : (url, { method = 'GET', body, headers = {} }) =>
              new Promise((resolve) => {
                  const { IncomingMessage, ServerResponse } = require('node:http');
                  const req = new IncomingMessage(new (require('node:net').Socket)());
                  Object.assign(req, { url: url.slice(base.length), method, headers });
                  if (body) req.push(Buffer.from(body));
                  req.push(null);
                  const res = new ServerResponse(req);
                  res.end = (data) => resolve(new Response(data, { status: res.statusCode }));
                  server.getHttpServer().emit('request', req, res);
              });
    async function sign(code, status = 200) {
        const r = await transport(base + '/v1/login', { method: 'POST', body: JSON.stringify({ code }) });
        assert.equal(r.status, status);
        return r.json();
    }
    await sign('bad', 401);
    const a = await sign('first'),
        second = await sign('again'),
        bUser = await sign('other');
    assert.deepEqual(Object.keys(a).sort(), ['player', 'profile', 'token']);
    assert.equal(a.player, second.player);
    assert.notEqual(a.token, second.token);
    assert.notEqual(a.player, bUser.player);
    const headers = { authorization: 'Bearer ' + a.token };
    const replies = [];
    async function send(url, row) {
        const r = await transport(
            url + (row ? '/v1/settlements' : '/health'),
            row ? { method: 'POST', headers, body: JSON.stringify(row) } : {},
        );
        if (row && r.ok) {
            replies.push(await r.json());
            if (replies.length === 1) return 0;
        }
        return r.status;
    }
    const net = new Network(base, send);
    const { app, b, data } = scene({ guided: true });
    const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
    const p = app.profile;
    net.connect(false);
    await net.tick(p);
    assert.match(net.label, /断开/);
    net.connect(true);
    await net.tick(p);
    net.connect(false);
    b.mode = 'win';
    settleBattle(p, b, true);
    settleBattle(p, b, true);
    assert.equal(p.pending.length, 1);
    assert.equal(p.cleared, 1);
    assert.ok(p.silver > 0);
    assert.ok(save(store, p, rules, rules.quests));
    const restored = read(store, rules.campaign, rules, rules.quests);
    const row = restored.pending[0];
    net.connect(true);
    const persist = () => assert.ok(save(store, restored, rules, rules.quests));
    await net.tick(restored, persist, 0);
    assert.equal(restored.pending.length, 1);
    await net.tick(restored, persist, 2000);
    assert.deepEqual(
        replies.map((r) => r.duplicate),
        [false, true],
    );
    assert.equal(await send(base, { ...row, amount: 0 }), 409);
    const concurrent = { ...row, id: row.id + '-race' };
    const results = await Promise.all(
        Array.from({ length: 16 }, async () => {
            const r = await transport(base + '/v1/settlements', {
                method: 'POST',
                headers,
                body: JSON.stringify(concurrent),
            });
            assert.equal(r.status, 200);
            return (await r.json()).duplicate;
        }),
    );
    assert.equal(results.filter(Boolean).length, 15);
    console.log('NET-01 concurrent 16, inserted 1, duplicates 15');
    const final = read(store, rules.campaign, rules, rules.quests);
    assert.deepEqual([final.cleared, final.silver, final.pending.length], [1, row.amount, 0]);
    const submit = (authorization) =>
        transport(base + '/v1/settlements', {
            method: 'POST',
            headers: authorization ? { authorization } : {},
            body: JSON.stringify({ ...row, player: a.player }),
        });
    assert.equal((await submit()).status, 401);
    assert.equal((await (await submit('Bearer ' + second.token)).json()).duplicate, true);
    assert.equal((await (await submit('Bearer ' + bUser.token)).json()).duplicate, false);
    now = 7200000;
    assert.equal((await submit(headers.authorization)).status, 401);
    assert.equal((await (await submit('Bearer ' + (await sign('again')).token)).json()).duplicate, true);
    console.log(
        'AUTH-01 rejected invalid login, anonymous and expired requests, two devices share identity, two accounts insert independently',
    );
    console.log('NET-01', row.level, row.amount, final.silver);
});
test('NET-01 503 backoff, probe then drain', async () => {
    let calls = [];
    const net = new Network('local', async (_, row) => {
        calls.push(!!row);
        return calls.length <= 3 ? 503 : 200;
    });
    const p = { pending: [{}] };
    for (const now of [0, 1000, 2000, 6000, 35000, 36000, 36001]) await net.tick(p, () => {}, now);
    assert.deepEqual(calls, [true, true, true, false, true]);
    assert.equal(p.pending.length, 0);
    assert.equal(net.label, '');
});
test('NET-01 wx startup, reconnect, timeout and mismatched acknowledgement', async (t) => {
    const { request } = require('../temp/test/Network.js');
    let change;
    global.wx = {
        getNetworkType: ({ success }) => success({ networkType: 'none' }),
        onNetworkStatusChange(fn) {
            change = fn;
        },
        offNetworkStatusChange(fn) {
            assert.equal(change, fn);
            change = null;
        },
        request(options) {
            assert.equal(options.timeout, 5000);
            options.fail({ errMsg: 'timeout' });
        },
    };
    t.after(() => delete global.wx);
    const n = new Network('local');
    const stop = n.watch();
    assert.match(n.label, /断开/);
    change({ isConnected: true });
    const p = { pending: [{ id: 'test-receipt' }] };
    await n.tick(p, () => {}, 0);
    assert.match(n.label, /超时/);
    global.wx.request = ({ success }) => success({ statusCode: 200, data: { id: 'wrong' } });
    assert.equal(await request('local', p.pending[0]), 502);
    assert.equal(p.pending.length, 1);
    stop();
    assert.equal(change, null);
});

test('AUTH-01 wx failure, renewal, switch without replay and isolated saves', async (t) => {
    const { login, playerStore } = require('../temp/test/Network.js');
    const a = { player: 'a'.repeat(64), token: '1'.repeat(64) },
        b = { player: 'b'.repeat(64), token: '2'.repeat(64) };
    let current = a,
        attempts = 0;
    global.wx = {
        login({ success, fail }) {
            if (!attempts++) fail({});
            else success({ code: 'one-use' });
        },
        request({ data, success }) {
            assert.equal(data.code, 'one-use');
            success({ statusCode: 200, data: current });
        },
    };
    t.after(() => delete global.wx);
    assert.equal(await login('local'), undefined);
    const account = await login('local');
    assert.deepEqual(account, a);
    const data = new Map();
    const raw = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
    const load = (user) => read(playerStore(raw, user), rules.campaign, rules, rules.quests);
    const p = load(a);
    const { b: battle } = scene({ guided: true });
    battle.mode = 'win';
    settleBattle(p, battle, true);
    assert.ok(save(playerStore(raw, a), p, rules, rules.quests));
    for (const user of [b, undefined]) {
        const other = load(user);
        assert.equal(other.silver, 0);
        assert.equal(other.pending?.length ?? 0, 0);
        assert.ok(save(playerStore(raw, user), other, rules, rules.quests));
    }
    assert.equal(load(a).silver, 100);
    const sent = [];
    const net = new Network('local', async (_, row, timeout, token) => {
        sent.push(token);
        return token === '3'.repeat(64) ? 200 : 401;
    });
    net.account = account;
    let changed = false;
    net.changed = () => (changed = true);
    current = b;
    await net.tick(p, () => assert.fail(), 0);
    assert.equal(changed, true);
    assert.deepEqual(sent, [a.token]);
    assert.equal(load(a).pending.length, 1);
    current = { ...a, token: '3'.repeat(64) };
    await net.tick(p, () => save(playerStore(raw, a), p, rules, rules.quests), 1);
    assert.deepEqual(sent, [a.token, a.token, current.token]);
    assert.equal(load(a).pending.length, 0);
});

test('AUTH-01 server exchanges the temporary code and keeps WeChat secrets out of the reply', async (t) => {
    const env = { WX_APPID: process.env.WX_APPID, WX_SECRET: process.env.WX_SECRET };
    t.after(() => {
        for (const [key, value] of Object.entries(env))
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
    });
    process.env.WX_APPID = 'test-app';
    process.env.WX_SECRET = 'test-secret';
    t.mock.method(global, 'fetch', async (url) => {
        const u = new URL(url);
        assert.equal(u.origin + u.pathname, 'https://api.weixin.qq.com/sns/jscode2session');
        assert.equal(u.searchParams.get('secret'), 'test-secret');
        return {
            ok: true,
            json: async () =>
                u.searchParams.get('js_code') === 'good'
                    ? { openid: 'private-id', session_key: 'private-key' }
                    : { errcode: 40029 },
        };
    });
    const sessions = require('../server/dist/auth/sessions').sessions();
    assert.equal(await sessions.login('bad'), undefined);
    const account = await sessions.login('good');
    assert.equal(sessions.owner('Bearer ' + account.token), account.player);
    assert.doesNotMatch(JSON.stringify(account), /private|test-secret/);
});

test('ECO-03 distinguish version 69 conflicts and sync prerequisites before retry', async () => {
    const { SettlementsService } = require('../server/dist/settlements/settlements.service');
    const { campaign } = require('../server/dist/config');
    const win = (i) => ({
        id: 'b-' + String(i).padStart(32, '0'),
        version: 69,
        level: campaign[i],
        result: 'win',
        durationMs: 252133,
    });
    const third = win(2);
    assert.equal(third.level, 'zhu-manor');
    let lock = third,
        prior;
    const tx = {
        async beginTransaction() {},
        async rollback() {},
        release() {},
        async execute(sql) {
            if (sql.includes('FROM silver_accounts')) return [[{ balance: 0 }]];
            if (sql.includes('FROM battle_versions')) return [[lock]];
            if (sql.includes('FROM player_receipts')) return [[prior]];
            if (sql.includes('FROM battle_progress')) return [[{ cleared: 0, treasury: 0, best: 0 }]];
            if (!sql.startsWith('INSERT')) assert.fail(sql);
        },
    };
    const service = new SettlementsService({ pool: { getConnection: async () => tx } });
    const reject = async (expected) =>
        assert.rejects(service.record('a'.repeat(64), third), (e) => {
            assert.equal(e.getStatus(), 409);
            assert.deepEqual(e.getResponse(), expected);
            return true;
        });
    const missing = { code: 'LEVEL_LOCKED', stage: 1, nextLevel: campaign[0] };
    await reject(missing);
    lock = undefined;
    await reject({ code: 'START_MISMATCH' });
    lock = third;
    prior = { body: JSON.stringify({ ...third, durationMs: 1 }) };
    await reject({ code: 'RECEIPT_MISMATCH' });
    const p = { pending: [third] },
        calls = [];
    let cleared = 0;
    const net = new Network('mock', async (_, row, timeout, token, conflict) => {
        calls.push(row.level);
        if (row.level !== campaign[cleared]) {
            conflict({ ...missing, nextLevel: campaign[cleared], stage: cleared + 1 });
            return 409;
        }
        cleared++;
        return 200;
    });
    const tick = () => net.tick(p, () => net.wake(), 100);
    await tick();
    assert.match(net.label, /第1关/);
    await tick();
    assert.equal(calls.length, 1);
    for (const i of [0, 1]) {
        p.pending.push(win(i));
        net.wake();
        await tick();
        await tick();
    }
    assert.deepEqual(
        calls,
        [2, 0, 2, 1, 2].map((i) => campaign[i]),
    );
    assert.deepEqual(p.pending, []);
    assert.equal(net.label, '');
});
