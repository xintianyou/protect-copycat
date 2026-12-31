const test = require('node:test'),
    assert = require('node:assert/strict');
const { Cloud } = require('../temp/test/Cloud.js');
const { initialProgress, settleBattle } = require('../temp/test/Progress.js');
const { upgrade, rewardFor } = require('../temp/test/Growth.js');
const { rules: c } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const store = () => ({
    m: new Map(),
    getItem(k) {
        return this.m.get(k);
    },
    setItem(k, v) {
        this.m.set(k, v);
    },
});
const a = { player: 'a'.repeat(64) };
test('SAVE-01 legacy import, settlement, offline spending, lost response, cross-device recovery and conflict', async (t) => {
    const device = store(),
        s = store(),
        other = store();
    device.setItem('ls.progress.1', JSON.stringify({ version: 1, cleared: 0, sound: false }));
    global.wx = {
        showModal({ success }) {
            success({ confirm: true });
        },
    };
    t.after(() => delete global.wx);
    let current = { revision: 0, body: null },
        fail = false,
        lost = false;
    const send = async (_, req) => {
        if (fail) throw 0;
        if (req.revision === current.revision) current = { revision: req.revision + 1, body: req.body };
        if (lost) throw 0;
        return current;
    };
    const cloud = new Cloud(s, send);
    const p = await cloud.open(a, device, c);
    assert.equal(p.sound, false);
    assert.equal(device.getItem('offline.ls.owner'), a.player);
    const { b } = scene();
    b.mode = 'win';
    settleBattle(p, b, true);
    settleBattle(p, b, true);
    cloud.queue(p);
    lost = true;
    await cloud.tick(a);
    assert.equal(JSON.parse(current.body).silver, 100);
    assert.equal(JSON.parse(current.body).pending, undefined);
    lost = false;
    fail = true;
    Object.assign(p, {
        cleared: 30,
        unlocked: c.campaign,
        silver: 1000,
        training: { lu: 1 },
        lineup: c.recruitPool.slice(0, 5),
        endlessBest: 10,
    });
    const { claimQuest, claimChallenge } = require('../temp/test/Quests.js');
    const quests = [c.quests[0], c.quests[4]];
    for (const task of quests) {
        p.quests[task.questId] = { progress: task.target, claimed: false };
        assert.ok(claimQuest(p, c.quests, task.questId));
    }
    p.challenges = { [c.challenge.id]: 'ready' };
    assert.ok(claimChallenge(p, c.challenge, Date.parse(c.challenge.start)));
    assert.ok(upgrade(p, c.village, 'hall'));
    cloud.queue(p);
    cloud.due = 0;
    await cloud.tick(a);
    assert.match(cloud.label, /重试/);
    fail = false;
    const restarted = new Cloud(s, send);
    const resumed = await restarted.open(a, device, c);
    await restarted.tick(a);
    const second = new Cloud(other, send);
    const q = await second.open(a, device, c);
    for (const k of ['cleared', 'unlocked', 'training', 'lineup', 'silver', 'hall', 'endlessBest'])
        assert.deepEqual(q[k], p[k], k);
    assert.equal(rewardFor(c, q, 29).first, false);
    assert.equal(q.pending, undefined);
    for (const task of quests) assert.equal(claimQuest(q, c.quests, task.questId), false);
    assert.equal(claimChallenge(q, c.challenge, Date.parse(c.challenge.start)), false);
    assert.equal(q.silver, p.silver);
    resumed.silver++;
    q.silver--;
    restarted.queue(resumed);
    second.queue(q);
    await Promise.all([restarted.tick(a), second.tick(a)]);
    assert.match(second.label, /冲突/);
    const restored = await new Cloud(other, send).open(a, device, c);
    assert.equal(restored.silver, resumed.silver);
    assert.ok([...other.m.keys()].some((k) => k.startsWith('ls.conflict.')));
});
test(
    'SAVE-01 authenticated HTTP MySQL CAS, replay, mirror repair and double corruption',
    { skip: process.env.NET_MYSQL !== '1' || process.env.NET_HTTP !== '1' },
    async (t) => {
        const db = require('../server/dist/database/pool').pool();
        const player = require('node:crypto').randomBytes(32).toString('hex');
        const server = await require('../server/dist/main').createApp(db, {
            owner: (h) => (h === 'Bearer test' ? player : null),
        });
        await server.listen(0, '127.0.0.1');
        t.after(() => server.close());
        const post = (data, token = 'test') =>
            fetch('http://127.0.0.1:' + server.getHttpServer().address().port + '/v1/save', {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + token },
                body: JSON.stringify(data),
            });
        assert.equal((await post({}, 'bad')).status, 401);
        assert.equal((await (await post({})).json()).revision, 0);
        const write = (revision, silver) => ({
            revision,
            body: JSON.stringify({ ...initialProgress(c.campaign), silver }),
        });
        assert.equal((await post(write(0, 100))).status, 200);
        const rs = await Promise.all(Array.from({ length: 16 }, (_, i) => post(write(1, i))));
        assert.equal(rs.filter((r) => r.status === 409).length, 15);
        const win = rs.findIndex((r) => r.status === 200);
        assert.equal((await (await post(write(1, win))).json()).revision, 2);
        await db.execute("UPDATE player_saves SET body='bad' WHERE player=?", [player]);
        assert.equal((await (await post({})).json()).body, write(1, win).body);
        await db.execute("UPDATE player_saves SET mirror='bad' WHERE player=?", [player]);
        assert.equal((await post({})).status, 200);
        await db.execute("UPDATE player_saves SET body='bad',mirror='bad' WHERE player=?", [player]);
        assert.equal((await post({})).status, 503);
    },
);
