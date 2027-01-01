const assert = require('node:assert/strict');
const { scene } = require('../tests/scene.cjs');
const { rules: r } = require('../tests/fixtures.cjs');
const { read, victoryReceipt } = require('../temp/test/Progress.js');

const { deploy, postOrder } = require('./compare-balance.cjs');
module.exports = async function checkChapter({
    restart,
    verifyNext,
    first,
    seed,
    retryStage,
    fillFrom = Infinity,
}) {
    const start = first - 1,
        end = start + 5;
    const reward = (i) => Math.min(100 + 50 * i, 300 + 10 * i);
    const replay = reward(end) * 0.3;
    const fresh = first === 1;
    const { app, tap, drag, data, labels } = fresh
        ? scene({}, r, undefined, undefined, undefined, 1)
        : scene({
              guided: true,
              cleared: start,
              training: { 'shi-jin': 1, 'qin-ming': 1 },
          });
    const restore = () => read({ getItem: (k) => data.get(k) }, r.campaign, r, r.quests);
    function fight(s, eager, amount) {
        const b = app.b,
            before = app.profile.silver,
            order = postOrder(b.fieldMap, false);
        let boss;
        const notify = b.onBoss;
        b.onBoss = (...args) => {
            notify?.(...args);
            boss = b.mobs.at(-1);
            if (restart && b.stage === end) {
                console.log('boss', b.wave + 1, boss.route, boss.max);
                assert.deepEqual([b.wave + 1, boss.route, boss.max], [25, 2, 9720]);
            }
        };
        assert.equal(b.c.recruitPool.length, fresh ? 5 : 7);
        if (fresh && !b.stage) {
            app.render();
            assert.match(labels(), /先召唤/);
            tap([196, 1214]);
            assert.match(labels(), /拖到圆台/);
            drag(15, 6);
            assert.match(labels(), /再召唤一次/);
            tap([196, 1214]);
            assert.match(labels(), /拖到一起或依次点选/);
            drag(15, 6);
            assert.doesNotMatch(labels(), /拖到一起或依次点选/);
            tap([544, 1214]);
            assert.equal(b.mode, 'fight');
            assert.ok(restore().guided);
            console.log('guide', labels());
        }
        function reinforce() {
            if (fresh && !amount) return;
            while (b.active && !b.blocked) {
                assert.ok(b.recruit());
                deploy(b, order, eager, b.c.cap);
            }
        }
        if (fresh && !amount) {
            assert.ok(b.recruit());
            deploy(b, order, eager, b.c.cap);
        }
        reinforce();
        if (b.mode !== 'fight') assert.ok(b.start());
        const render = app.render;
        app.render = () => {};
        while (!b.over) {
            assert.ok(b.elapsed < 1200);
            app.update(1 / 30);
            if (b.mode === 'choice') assert.ok(b.choose(b.options[0]));
            reinforce();
        }
        app.render = render;
        app.render();
        const p = restore();
        console.log(
            b.stage + 1,
            b.level.name,
            s,
            fresh && !amount ? 'single' : eager ? 'merge' : 'fill',
            b.mode,
            b.kills,
            b.recruits,
            b.bossReached,
            boss?.hp,
            p.cleared,
            p.silver,
        );
        assert.equal(p.silver, before + amount);
        assert.equal(p.cleared, b.stage + Number(amount > 0));
        assert.deepEqual(p.unlocked, r.campaign.slice(0, p.cleared + 1));
        if (amount) {
            assert.equal(b.mode, 'win');
            assert.ok(boss.hp <= 0);
            assert.equal(victoryReceipt(b).first, amount !== replay);
        } else {
            assert.equal(b.mode, 'loss');
            if (!fresh) assert.ok(b.bossReached && boss.hp > 0);
        }
    }
    function retry(s) {
        const old = app.b;
        // Pin the retry seed at creation so the trial log matches the simulated draws.
        const create = app.newGame;
        app.newGame = () => create.call(app, s);
        try {
            tap([360, 819]);
        } finally {
            app.newGame = create;
        }
        assert.notEqual(app.b, old);
    }
    if (!fresh) app.adviser = 2;
    app.stage = start;
    for (let i = start; i <= end; i++) {
        assert.equal(app.stage, i);
        const s = i === 0 ? 1 : i === end ? seed : 17;
        if (i) app.newGame(s);
        const mergeFirst = i + 1 < fillFrom;
        if (i + 1 === retryStage) {
            fight(s, !mergeFirst, 0);
            retry(s);
        }
        fight(s, mergeFirst, reward(i));
        if (restart && i === end) {
            assert.equal(r.campaign.length, 30);
            for (const [message, silver] of [
                ['首次', 3390],
                ['再次', 3567],
            ]) {
                if (message === '再次') {
                    retry(s);
                    assert.equal(app.b.stage, end);
                    fight(s, mergeFirst, replay);
                }
                console.log('settlement', labels());
                assert.ok(labels().includes(message + '通关，已守住全部关隘'));
                assert.match(labels(), /重新挑战/);
                assert.doesNotMatch(labels(), /下一关|第\s*31\s*关/);
                await restart(data, silver);
            }
            return;
        }
        tap([360, 780]);
        if (fresh && i === 0) {
            app.home();
            app.render();
            tap([496, 1155]);
            tap([360, 287]);
            tap([360, 975]);
            tap([485, 745]);
            console.log('training', labels());
            assert.equal(restore().training.lu, 1);
            assert.equal(restore().silver, 50);
            app.home();
        }
        assert.equal(app.stage, i + 1);
    }
    if (verifyNext) await verifyNext(data);
    const loaded = restore();
    if (fresh) assert.deepEqual([loaded.guided, loaded.training.lu, loaded.silver], [true, 1, 1300]);
    assert.equal(loaded.unlocked.at(-1), r.campaign[end + 1]);
    app.profile = loaded;
    app.stage = loaded.cleared;
    app.newGame(17);
    assert.equal(app.b.stage, end + 1);
    console.log('loaded', app.b.stage + 1, app.b.level.name, loaded.silver);
    app.stage = end;
    app.newGame(seed);
    fight(seed, end + 1 < fillFrom, replay);
};
