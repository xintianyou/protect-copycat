const test = require('node:test');
const assert = require('node:assert/strict');
const { rules, beforeTwin, beforeAscent, adviserPoint, levelPoint } = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const { Battle, validate } = require('../temp/test/Battle.js');
const { read, settleBattle, victoryReceipt, save } = require('../temp/test/Progress.js');
const { claimQuest } = require('../temp/test/Quests.js');

test('M4-02 fifth stage restores two manor posts and closes three other posts on the original pass', () => {
    assert.deepEqual(rules.campaign.slice(0, 5), [
        'liangshan',
        'birthday-gifts',
        'zhu-manor',
        'chained-cavalry',
        'heroes-assembly',
    ]);
    const b = new Battle(beforeTwin, 4);
    assert.equal(b.level.requires, 'chained-cavalry');
    assert.equal(b.level.mapId, 's-pass');
    assert.equal(b.level.waves.length, 14);
    assert.deepEqual(
        b.level.waves.reduce((a, w) => w.map((v, i) => a[i] + v)),
        [86, 117, 52, 18, 1],
    );
    assert.deepEqual(
        b.fieldMap.slots,
        new Battle(beforeAscent, 0).fieldMap.slots.filter(
            (p) => !['post-5', 'post-7', 'post-14'].includes(p.slotId),
        ),
    );
    assert.equal(b.field, 12);
    assert.equal(b.slots.length, 17);
});

test('M4-02 a three-clear save cannot skip the cavalry, the 3/3 reward stays claimable just once', () => {
    const old = structuredClone(require('../docs/v13/m3-04/legacy.json').progress);
    old.quests.campaign.claimed = false;
    const data = new Map([['ls.progress.5', JSON.stringify(old)]]);
    const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
    const load = () => read(store, rules.campaign, rules, rules.quests);
    const p = load();
    assert.deepEqual(p.unlocked, rules.campaign.slice(0, 4));
    const win = (stage) => {
        const b = new Battle(rules, stage);
        b.mode = 'win';
        settleBattle(p, b);
        return victoryReceipt(b);
    };
    assert.equal(win(4), undefined);
    assert.deepEqual(p, load());
    assert.equal(win(3).amount, 250);
    assert.equal(win(4).amount, 300);
    assert.deepEqual(p.quests.campaign, { progress: 3, claimed: false });
    assert.ok(claimQuest(p, rules.quests, 'campaign'));
    assert.ok(save(store, p, rules, rules.quests));
    assert.equal(claimQuest(load(), rules.quests, 'campaign'), false);
    assert.equal(load().silver, old.silver + 250 + 300 + 80);
});

for (const count of [5, 6]) {
    test(
        'M4-02 ' +
            count +
            ' cards stay separate from reward, adviser and navigation on short and safe screens',
        () => {
            const config = structuredClone(rules);
            config.campaign.length = count;
            config.stages.length = count;
            const viewport = { width: 720, height: 1280 },
                insets = { top: 0, bottom: 0 };
            const { app, events, labels } = scene({ cleared: count - 1 }, validate(config), viewport, insets);
            app.home();
            app.render();
            const press = (type, x, y) =>
                events[type]({
                    getID: () => 1,
                    getUILocation: () => ({
                        x: app.offset.x + x * app.scale,
                        y: app.offset.y - y * app.scale,
                    }),
                });
            const tap = (x, y) => {
                press('down', x, y);
                press('up', x, y);
            };
            tap(360, 1082);
            for (const [width, height, top, bottom] of [
                [375, 667, 0, 0],
                [402, 874, 96, 38],
                [320, 640, 0, 0],
            ]) {
                Object.assign(viewport, { width, height });
                Object.assign(insets, { top, bottom });
                app.resize();
                assert.equal(app.hits.length, count + rules.advisers.length + 2);
                for (const [i, r] of app.hits.entries()) {
                    assert.ok(app.offset.y - (r.y + r.h / 2) * app.scale >= bottom);
                    assert.ok(app.offset.y - (r.y - r.h / 2) * app.scale <= height - top);
                    assert.ok(app.offset.x + (r.x - r.w / 2) * app.scale >= 0);
                    assert.ok(app.offset.x + (r.x + r.w / 2) * app.scale <= width);
                    for (const q of app.hits.slice(i + 1))
                        assert.ok(
                            Math.abs(q.x - r.x) > (q.w + r.w) / 2 || Math.abs(q.y - r.y) > (q.h + r.h) / 2,
                        );
                }
                tap(...adviserPoint(1));
                for (let i = 0; i < count; i++) {
                    tap(...levelPoint(i, count));
                    assert.deepEqual([app.page, app.stage, app.adviser], ['levels', i, 1]);
                }
                assert.match(labels(), count === 5 ? /首胜可得 300 两/ : /首胜可得 350 两/);
                tap(360, 690);
                press('down', ...levelPoint(0, count));
                press('up', ...levelPoint(1, count));
                assert.deepEqual([app.stage, app.adviser], [count - 1, 1]);
                tap(...adviserPoint(0));
                assert.equal(app.adviser, 0);
            }
            tap(360, 970);
            assert.equal(app.b.stage, count - 1);
        },
    );
}
