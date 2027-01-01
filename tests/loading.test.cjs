const test = require('node:test');
const assert = require('node:assert/strict');
const {
    rules,
    adviserPoint,
    levelPoint,
    campaignWins,
    lastStage,
    balances,
    campaignPlan,
    reinforceCampaign,
    campaignQuests,
} = require('./fixtures.cjs');
const { scene } = require('./scene.cjs');
const { validate } = require('../temp/test/Battle.js');

const flush = () => new Promise((resolve) => setImmediate(resolve));

// Only the Cocos boundary is simulated. Entry and SceneAssets run their real async paths.
async function setup({ campaignMaps = false, launch = false, online = false } = {}) {
    const { maps, ...catalog } = structuredClone(rules);
    const first = maps.find((m) => m.mapId === catalog.stages[0].mapId);
    const other = {
        ...structuredClone(first),
        mapId: 'test-bend',
        name: '测试弯道',
        backgroundRef: 'bend',
        artRefs: { gate: 'bend-gate', slot: 'bend-slot' },
    };
    const json = { levels: catalog };
    for (const map of maps) json['maps/' + map.mapId] = map;
    if (!campaignMaps) {
        catalog.stages[1].mapId = other.mapId;
        catalog.stages[1].slotOverrides = { 'post-1': false, 'post-3': false };
        json['maps/test-bend'] = other;
    }
    const cache = new Map(),
        requests = [],
        errors = [],
        deferred = new Map(),
        fail = new Set();
    const loader = {
        console: { error: (err) => errors.push(err.message) },
        scene: online ? 'Liangshan' : 'MainMenu',
        loadScene(name) {
            loader.scene = name;
            return true;
        },
        assetManager: {
            loadBundle(name, done) {
                assert.ok(['battlefields', 'battlefields2', 'battlefields3'].includes(name));
                if (fail.has(name)) return done(Error('missing ' + name));
                done(null, loader.resources);
            },
        },
        resources: {
            get: (path) => cache.get(path),
            load(path, type, done) {
                requests.push(path);
                const finish = () => {
                    if (fail.has(path) || (path.startsWith('maps/') && !json[path]))
                        return done(Error('missing ' + path));
                    const asset = { path, json: json[path] };
                    cache.set(path, asset);
                    done(null, asset);
                };
                if (deferred.has(path)) deferred.set(path, finish);
                else queueMicrotask(finish);
            },
        },
    };
    const { app, tap, touch, events, data } = scene({}, rules, undefined, undefined, loader);
    // Menu tests start with an existing wallet, then exercise a clean fixture.
    if (!launch && !online) {
        const fresh = require('../temp/test/Progress.js').initialProgress(catalog.campaign);
        data.set('ls.progress.5', JSON.stringify({ ...fresh, silver: 1 }));
        await flush();
        assert.equal(app.page, 'home');
        data.delete('ls.progress.5');
        app.profile = fresh;
    } else await flush();
    const profile = { ...app.profile, cleared: 1, unlocked: catalog.campaign.slice(0, 2) };
    const nav = (stage) => ({ page: 'battle', stage, adviser: 1, profile, unsaved: false });
    const transition = async (from, target) => {
        assert.equal(loader.scene, target);
        from.onDestroy();
        assert.equal(from.session, undefined);
        assert.deepEqual(from.p.frames, {});
        if (from.c) assert.deepEqual(from.c.maps, []);
        const to = new from.constructor();
        to.start();
        await flush();
        return to;
    };
    return {
        app,
        tap,
        touch,
        events,
        data,
        transition,
        loader,
        catalog,
        first,
        other,
        cache,
        requests,
        errors,
        fail,
        deferred,
        nav,
    };
}

test('M2-04 / M4-01 / M4-02 / M4-03 cached maps stay locked by stage and restore the original posts', async () => {
    const { app, nav, requests, errors, first } = await setup({ campaignMaps: true });
    const original = structuredClone(first);
    const visit = async (stage, name, background, count) => {
        await app.loadAll(nav(stage));
        assert.equal(app.page, 'battle');
        const { map, slots } = app.b.fieldMap;
        const template = rules.maps.find((m) => m.mapId === rules.stages[stage].mapId);
        assert.equal(map.name, name);
        assert.equal(map.backgroundRef, background);
        assert.equal(app.p.frames[background].path, background + '/spriteFrame');
        assert.equal(app.p.frames[background === 'ridge' ? 'field' : 'ridge'], undefined);
        assert.deepEqual(map.path, template.path);
        const removed = Object.keys(rules.stages[stage].slotOverrides ?? {});
        assert.deepEqual(
            slots,
            template.slots.filter((p) => !removed.includes(p.slotId)),
        );
        assert.equal(slots.length, count);
        assert.equal(app.b.slots.length, count + 5);
        assert.deepEqual(first, original);
    };
    await visit(0, '盘山古道', 'ancient', 15);
    const ancient = app.p.frames.ancient;
    assert.ok(app.p.frames['pass-leaf']);
    await app.loadAll(nav(2));
    assert.equal(app.session, undefined);
    assert.match(errors[0], /zhu-manor.*loop-pass.*未解锁/);
    await visit(1, '黄泥冈', 'ridge', 13);
    const ridge = app.p.frames.ridge;
    Object.assign(nav(2).profile, { cleared: 2, unlocked: rules.campaign.slice(0, 3) });
    await app.loadAll(nav(3));
    assert.equal(app.session, undefined);
    assert.match(errors[1], /chained-cavalry.*fork-pass.*未解锁/);
    await visit(2, '回马坡', 'switchback', 13);
    const switchback = app.p.frames.switchback;
    assert.equal(app.p.frames['pass-leaf'], undefined);
    Object.assign(nav(3).profile, { cleared: 3, unlocked: rules.campaign.slice(0, 4) });
    await app.loadAll(nav(4));
    assert.equal(app.session, undefined);
    assert.match(errors[2], /heroes-assembly.*twin-pass.*未解锁/);
    await visit(3, '分马岭', 'crossroads', 12);
    const crossroads = app.p.frames.crossroads;
    Object.assign(nav(4).profile, { cleared: 4, unlocked: rules.campaign.slice(0, 5) });
    await app.loadAll(nav(5));
    assert.equal(app.session, undefined);
    assert.match(errors[3], /tong-guan.*juma-pass.*未解锁/);
    await visit(4, '双溪口', 'streams', 12);
    assert.equal(app.p.frames.switchback, undefined);
    Object.assign(nav(5).profile, { cleared: 5, unlocked: rules.campaign.slice(0, 6) });
    await visit(5, '拒马关', 'barricade', 12);
    assert.equal(app.p.frames.streams, undefined);
    await visit(3, '分马岭', 'crossroads', 12);
    assert.equal(app.p.frames.crossroads, crossroads);
    await visit(1, '黄泥冈', 'ridge', 13);
    assert.equal(app.p.frames.ridge, ridge);
    await visit(2, '回马坡', 'switchback', 13);
    assert.equal(app.p.frames.switchback, switchback);
    await visit(0, '盘山古道', 'ancient', 15);
    assert.equal(app.p.frames.ancient, ancient);
    for (const path of [
        'maps/s-pass',
        'ancient/spriteFrame',
        'pass-leaf/spriteFrame',
        'streams/spriteFrame',
        'maps/yellow-ridge',
        'maps/loop-pass',
        'switchback/spriteFrame',
        'maps/fork-pass',
        'crossroads/spriteFrame',
        'maps/twin-pass',
        'maps/juma-pass',
        'barricade/spriteFrame',
        'ridge/spriteFrame',
    ])
        assert.equal(requests.filter((p) => p === path).length, 1, path);
});

test('M2-02 real menu → battle → menu → second battle loads only selected assets and reuses common ones', async () => {
    const { app, tap, requests, transition, nav, other, errors } = await setup();
    const portrait = app.p.frames['lu-face'];
    assert.equal(app.p.frames.unit0, undefined);
    assert.ok(portrait);
    assert.ok(!requests.some((p) => p.startsWith('maps/') || p === 'ancient/spriteFrame' || p === 'hit'));
    Object.assign(app.profile, nav(0).profile);
    tap([360, 1082]);
    tap(adviserPoint(1));
    tap([360, 970]);
    const first = await transition(app, 'Battle');
    assert.equal(first.b.recruits, 0);
    assert.equal(first.b.adviser, 1);
    assert.equal(first.c.maps.length, 1);
    assert.equal(first.b.level.mapId, 's-pass');
    assert.ok(first.p.frames.unit0);
    assert.equal(first.p.frames['lu-face'], undefined);
    assert.ok(first.p.frames.ancient);
    assert.ok(!first.p.frames.title);
    assert.ok(!requests.some((p) => p.includes('bend') || p === 'unit8/spriteFrame'));
    const old = first.b;
    first.home();
    const menu = await transition(first, 'MainMenu');
    assert.equal(menu.p.frames['lu-face'], portrait);
    assert.equal(old.onAttack, undefined);
    tap([360, 1082]);
    tap(levelPoint(1));
    tap([360, 970]);
    const second = await transition(menu, 'Battle');
    assert.equal(second.b.level.levelId, 'birthday-gifts');
    assert.equal(second.b.field, 13);
    assert.deepEqual(second.c.maps, [other]);
    assert.equal(second.p.frames.ancient, undefined);
    assert.ok(second.p.frames.bend && second.p.frames.unit8);
    for (const name of ['Actor', 'levels', 'unit0/spriteFrame', 'pick', 'maps/test-bend'])
        assert.equal(requests.filter((p) => p === name).length, 1, name);
    assert.deepEqual(errors, []);
});

test('M2-02 invalid later stage fails offline and on selection, never blocks a valid first battle', async () => {
    const { app, nav, catalog, first, other, errors, requests } = await setup();
    catalog.stages[1].waves[1][0] = -1;
    const diagnostic = /birthday-gifts.*test-bend.*waves\[1\]/;
    assert.throws(() => validate({ ...catalog, maps: [first, other] }), diagnostic);
    await app.loadAll(nav(0));
    assert.equal(app.page, 'battle');
    await app.loadAll(nav(1));
    assert.equal(app.page, 'error');
    assert.equal(app.session, undefined);
    assert.match(errors[0], diagnostic);
    assert.ok(!requests.includes('bend/spriteFrame'));
});

test('M2-02 map, reference, image and audio failures block battle, retry preserves selection', async () => {
    for (const [path, field] of [
        ['maps/test-bend', 'mapId'],
        ['battlefields', 'backgroundRef'],
        ['bend/spriteFrame', 'backgroundRef'],
        ['bend-gate/spriteFrame', 'artRefs.gate'],
        ['bend-slot/spriteFrame', 'artRefs.slot'],
        ['unit8/spriteFrame', 'enemies.elite.sprite'],
        ['hit', 'audio.hit'],
    ]) {
        const { app, nav, tap, errors, fail } = await setup();
        fail.add(path);
        await app.loadAll(nav(1));
        assert.equal(app.session, undefined);
        assert.equal(app.page, 'error');
        assert.deepEqual(app.p.frames, {});
        assert.deepEqual(app.clips, {});
        assert.match(errors[0], /birthday-gifts.*test-bend/);
        assert.ok(errors[0].includes(field) && errors[0].includes(path), errors[0]);
        fail.clear();
        tap([360, 666]);
        await flush();
        assert.equal(app.page, 'battle');
        assert.equal(app.b.stage, 1);
        assert.equal(app.b.adviser, 1);
        assert.equal(app.b.recruits, 0);
        assert.equal(app.retry, undefined);
    }
});

test('M2-02 reject mismatched map IDs, invalid geometry, bad overrides and locked stages before artwork', async () => {
    for (const [corrupt, field] of [
        [({ other }) => (other.mapId = 'wrong'), 'mapId'],
        [({ other }) => (other.path.width = 1), 'path.width'],
        [({ other }) => (other.artRefs.slot = ''), 'artRefs.slot'],
        [({ catalog }) => (catalog.stages[1].slotOverrides = { unknown: true }), 'slotOverrides.unknown'],
        [({ nav }) => nav(1).profile.unlocked.pop(), 'unlocked'],
    ]) {
        const env = await setup();
        corrupt(env);
        await env.app.loadAll(env.nav(1));
        assert.equal(env.app.page, 'error');
        assert.equal(env.app.session, undefined);
        assert.match(env.errors[0], /birthday-gifts.*test-bend/);
        assert.ok(env.errors[0].includes(field), env.errors[0]);
        assert.ok(!env.requests.includes('bend/spriteFrame'));
    }
});

test('M2-02 late successes and failures after switching or destroying cannot publish stale state', async () => {
    for (const path of ['maps/test-bend', 'bend/spriteFrame', 'hit']) {
        for (const destroy of [false, true]) {
            const { app, nav, deferred, fail, errors } = await setup();
            deferred.set(path, null);
            const pending = app.loadAll(nav(1));
            await flush();
            const finish = deferred.get(path);
            deferred.delete(path);
            assert.equal(typeof finish, 'function');
            assert.equal(app.page, 'load');
            if (destroy) app.onDestroy();
            else await app.loadAll(nav(0));
            const session = app.session,
                frames = app.p.frames,
                clips = app.clips;
            if (path === 'hit') fail.add(path);
            finish();
            await pending;
            assert.equal(app.session, session);
            assert.equal(app.p.frames, frames);
            assert.equal(app.clips, clips);
            assert.equal(app.p.frames.bend, undefined);
            assert.equal(app.page, destroy ? 'load' : 'battle');
            if (!destroy) assert.equal(app.b.level.levelId, 'liangshan');
            assert.deepEqual(errors, []);
        }
    }
});

test('M2-02 returning from a failed catalog load retains the original progress, stage and adviser', async () => {
    const { app, tap, nav, fail, cache, loader } = await setup();
    Object.assign(app.profile, nav(1).profile);
    tap([360, 1082]);
    tap(levelPoint(1));
    tap(adviserPoint(1));
    tap([360, 970]);
    app.onDestroy();
    cache.delete('levels');
    fail.add('levels');
    const failed = new app.constructor();
    failed.start();
    await flush();
    assert.equal(failed.page, 'error');
    assert.equal(failed.session, undefined);
    fail.clear();
    tap([360, 790]);
    assert.equal(loader.scene, 'MainMenu');
    failed.onDestroy();
    const menu = new app.constructor();
    menu.start();
    await flush();
    assert.equal(menu.page, 'levels');
    assert.equal(menu.stage, 1);
    assert.equal(menu.adviser, 1);
    assert.deepEqual(menu.profile, nav(1).profile);
});

test('M2-02 loading while hidden does not activate the board, reloads and overrides stay independent', async () => {
    const { app, nav, requests, first, events } = await setup();
    const original = structuredClone(first);
    const next = nav(0);
    const pending = app.loadAll(next);
    events.hide();
    await pending;
    assert.equal(app.b.active, false);
    events.show();
    assert.ok(app.b.recruit());
    const old = app.b;
    await app.loadAll(nav(1));
    assert.equal(old.onAttack, undefined);
    assert.equal(app.b.field, 13);
    await app.loadAll(next);
    assert.equal(app.b.field, 15);
    assert.equal(app.b.recruits, 0);
    assert.equal(app.p.frames.bend, undefined);
    assert.deepEqual(first, original);
    assert.equal(requests.filter((p) => p === 'maps/s-pass').length, 1);
});

test('M2-06 / M4-01 / M4-02 / M4-03 cold menu → loss → campaign victories → full replay → cold menu', async (t) => {
    t.mock.method(Date, 'now', () => 1);
    const env = await setup({ campaignMaps: true });
    const { tap, touch, data, events, transition, errors } = env;
    let app = env.app;
    const history = () => JSON.parse(data.get('ls.trials.1') || '[]');
    const check = (cleared, count) => {
        const expected = {
            version: 5,
            quests: campaignQuests(count, 0),
            training: {},
            silver: balances[count],
            hall: 0,
            treasury: 0,
            cleared,
            unlocked: rules.campaign.slice(0, cleared + 1),
            sound: false,
            guided: true,
            mergeGuide: cleared ? 'merged' : 'pending',
        };
        assert.deepEqual(app.profile, expected);
        for (const key of ['ls.progress.5', 'ls.progress.5.backup'])
            assert.deepEqual(JSON.parse(data.get(key)), {
                ...expected,
                cleared: Math.min(6, cleared),
                unlocked: expected.unlocked.slice(0, 6),
            });
        if (cleared > 6)
            for (const suffix of ['', '.backup'])
                assert.deepEqual(
                    JSON.parse(data.get('ls.progress.5.chapters' + suffix)),
                    rules.campaign.slice(0, cleared),
                );
        assert.equal(history().length, Math.min(count, 10));
    };
    const drag = (i, j) => {
        const slot = (n) => {
            const { x, y } = app.slot(n);
            return [x, y];
        };
        touch('down', slot(i));
        touch('move', slot(j));
        touch('up', slot(j));
    };
    assert.equal(data.size, 0);
    tap([155, 74]);
    tap([360, 1082]);
    tap(levelPoint(2));
    assert.equal(app.stage, 0);
    tap([360, 970]);
    app = await transition(app, 'Battle');
    assert.equal(app.guiding, true);
    tap([196, 1214]);
    drag(app.b.field, 3);
    tap([544, 1214]);
    drag(3, app.b.field);
    for (let i = 0; i < 1000 && !app.b.over; i++) app.update(0.2);
    assert.equal(app.b.mode, 'loss');
    check(0, 1);
    assert.equal(history()[0].retryReason, null);
    assert.equal(history()[0].guideRun, 'first');
    assert.equal(history()[0].mergeHintAt, null);
    tap([360, 819]);
    check(0, 1);
    assert.equal(history()[0].retryReason, '寨门耐久耗尽');

    for (const [index, stage] of campaignWins.entries()) {
        const plan = campaignPlan(stage);
        if (index > 0 && index === stage) {
            tap([360, 780]);
            app = await transition(app, 'MainMenu');
            assert.equal(app.page, 'levels');
            if (stage < lastStage && stage % 6 !== 5) tap(levelPoint(stage + 1));
            assert.equal(app.stage, stage);
            tap(adviserPoint(plan.adviser));
            tap([360, 970]);
            app = await transition(app, 'Battle');
        } else if (index !== stage) {
            tap([360, 819]);
            check(stage + 1, index + 1);
            assert.equal(history().at(-1).retryReason, '通关重玩');
        }
        const b = app.b;
        assert.equal(app.guiding, false);
        assert.equal(b.adviser, plan.adviser);
        assert.equal(b.level.levelId, rules.campaign[stage]);
        assert.equal(b.fieldMap.map.mapId, plan.map.mapId);
        assert.ok(!b.hasBond('lu-wu') && !b.hasBond('lin-hua') && b.slots.every((u) => !u));
        const slot = (id) => b.fieldMap.slots.findIndex((p) => p.slotId === id);
        const deploy = (id) => {
            tap([196, 1214]);
            assert.ok(b.slots[b.field]);
            drag(b.field, slot(id));
            assert.equal(b.slots[b.field], null);
        };
        plan.opening.forEach(deploy);
        assert.ok(b.hasBond('lin-hua'));
        assert.equal(b.hasBond('lu-wu'), true);
        drag(slot(plan.ids[1]), b.field);
        assert.equal(b.hasBond('lu-wu'), false);
        assert.ok(b.hasBond('lin-hua'));
        drag(b.field, slot(plan.ids[1]));
        assert.equal(b.hasBond('lu-wu'), true);
        tap([544, 1214]);
        const elite = new Set();
        for (let frame = 0; frame < 6000 && !b.over; frame++) {
            if (b.mode === 'choice') {
                const n = b.buffs.length;
                assert.equal(b.wave + 1, rules.choiceAfter[n]);
                const snapshot = () =>
                    structuredClone([b.elapsed, b.cursor, b.options, b.buffs, b.coins, b.mobs]);
                const before = snapshot();
                app.update(1);
                events.hide();
                tap([360, 548]);
                events.show();
                app.update(60);
                assert.deepEqual(snapshot(), before);
                tap([360, 548]);
                assert.equal(b.buffs[n], before[2][0]);
                plan.reinforcements[n].forEach(deploy);
                assert.ok(b.hasBond('lu-wu') && b.hasBond('lin-hua'));
            }
            if (stage > 0) reinforceCampaign(b, () => tap([196, 1214]), drag);
            app.update(0.2);
            for (const mob of b.mobs) if (mob.kind === 3) elite.add(mob.id);
        }
        if (stage === lastStage) t.diagnostic(JSON.stringify(app.trial.summary()));
        assert.equal(b.mode, 'win', b.level.levelId);
        assert.equal(
            elite.size,
            [
                0, 2, 5, 10, 18, 26, 28, 33, 41, 47, 53, 59, 62, 62, 62, 62, 62, 67, 67, 67, 67, 67, 67, 72,
                72, 72, 72, 72, 72, 77,
            ][stage],
        );
        check(stage + 1, index + 2);
        const result = history().at(-1);
        assert.equal(result.guideRun, stage === 0 ? 'retry' : null);
        assert.equal(result.mergeHintAt?.action, stage === 0 ? 3 : undefined);
        assert.deepEqual(result, app.trial.summary());
        assert.equal(result.adviserId, rules.advisers[plan.adviser].id);
        assert.equal(
            result.kills,
            [
                81, 113, 160, 220, 274, 336, 366, 408, 464, 507, 567, 633, 673, 673, 703, 733, 763, 793, 823,
                853, 883, 913, 943, 973, 1003, 1033, 1063, 1093, 1123, 1153,
            ][stage],
        );
        assert.deepEqual(
            result.leaks,
            b.level.waves.map(() => 0),
        );
        assert.equal(result.buffIds.length, 2);
        const text = app.p.labels.join(' ');
        if (stage === lastStage) {
            assert.doesNotMatch(text, /下一关|解锁/);
            assert.match(text, index !== stage ? /再次通关/ : /首次通关/);
        } else assert.ok(text.includes('解锁「' + rules.stages[stage + 1].name + '」'));
        const saved = new Map(data);
        events.hide();
        events.show();
        app.update(60);
        app.update(0.2);
        assert.deepEqual(data, saved);
    }
    // Discard the active scene without navigation. Only persisted state can survive.
    env.loader.scene = 'MainMenu';
    app = await transition(app, 'MainMenu');
    assert.equal(app.page, 'home');
    check(lastStage + 1, campaignWins.length + 1);
    tap([360, 1082]);
    assert.equal(app.stage, lastStage);
    for (let stage = lastStage; stage >= 6; stage -= 6) tap([172, 157]);
    tap(levelPoint(0));
    tap([360, 970]);
    app = await transition(app, 'Battle');
    assert.equal(app.guiding, false);
    assert.equal(app.b.field, 15);
    assert.deepEqual(errors, []);
});

test('M2-06 launch prefers a valid backup, migrates v1 on save and waits for explicit reset', async () => {
    const { app, data, tap, transition, errors } = await setup({ campaignMaps: true });
    const main = 'ls.progress.5',
        backup = main + '.backup',
        legacy = 'ls.progress.1';
    const old = JSON.stringify({ version: 1, cleared: 1, sound: false, guided: true });
    const latest = {
        version: 5,
        quests: { campaign: { progress: 3, claimed: false } },
        training: {},
        silver: 0,
        hall: 0,
        treasury: 0,
        cleared: 3,
        unlocked: rules.campaign.slice(0, 4),
        sound: true,
        guided: true,
    };
    data.set(main, '{');
    data.set(backup, JSON.stringify(latest));
    data.set(legacy, old);
    const recovered = await transition(app, 'MainMenu');
    assert.deepEqual(recovered.profile, latest);
    assert.equal(recovered.stage, 3);
    data.set(backup, '{}');
    const migrated = await transition(recovered, 'MainMenu');
    assert.equal(migrated.stage, 1);
    assert.equal(migrated.profile.sound, false);
    assert.equal(data.get(main), '{');
    tap([155, 74]);
    const expected = {
        ...latest,
        quests: { campaign: { progress: 1, claimed: false } },
        cleared: 1,
        unlocked: rules.campaign.slice(0, 2),
    };
    assert.deepEqual(JSON.parse(data.get(main)), expected);
    assert.deepEqual(JSON.parse(data.get(backup)), expected);
    assert.equal(data.get(legacy), old);
    data.set(legacy, '{');
    data.set(main, '{');
    data.set(backup, JSON.stringify({ ...latest, unlocked: ['zhu-manor'] }));
    const before = new Map(data);
    const reset = await transition(migrated, 'MainMenu');
    assert.equal(reset.page, 'reset');
    assert.ok(reset.p.labels.includes('本地存档无法读取'));
    tap([360, 666]);
    await flush();
    assert.equal(reset.page, 'reset');
    assert.deepEqual(data, before);
    tap([360, 790]);
    await flush();
    assert.equal(reset.page, 'home');
    assert.deepEqual(reset.profile, {
        version: 5,
        quests: {},
        training: {},
        silver: 0,
        hall: 0,
        treasury: 0,
        cleared: 0,
        sound: true,
        unlocked: [rules.campaign[0]],
    });
    assert.deepEqual(JSON.parse(data.get(main)), reset.profile);
    assert.equal(data.get(main), data.get(backup));
    assert.deepEqual(errors, []);
});

test('M4-12 only Tong Guan requests the ram, asset failure retries and changing stage releases its frame', async () => {
    const { app, tap, nav, requests, fail, errors } = await setup({ campaignMaps: true });
    Object.assign(nav(5).profile, { cleared: 6, unlocked: rules.campaign.slice(0, 7) });
    const path = 'unit11/spriteFrame';
    fail.add(path);
    for (let stage = 0; stage < 5; stage++) {
        await app.loadAll(nav(stage));
        assert.equal(app.page, 'battle');
        assert.equal(app.p.frames.unit11, undefined);
    }
    assert.ok(!requests.includes(path));
    await app.loadAll(nav(5));
    assert.equal(app.page, 'error');
    assert.match(errors[0], /tong-guan.*juma-pass.*enemies.siege.sprite.*unit11/);
    fail.clear();
    tap([360, 666]);
    await flush();
    assert.equal(app.page, 'battle');
    assert.equal(app.p.frames.unit11.path, path);
    await app.loadAll(nav(3));
    assert.equal(app.p.frames.unit11, undefined);
    await app.loadAll(nav(5));
    assert.equal(app.p.frames.unit11.path, path);
    assert.equal(requests.filter((p) => p === path).length, 2);
});
test('M4-13 only Tong Guan requests the archer, asset failure retries and changing stage releases its frame', async () => {
    const { app, tap, nav, requests, fail, errors } = await setup({ campaignMaps: true });
    Object.assign(nav(5).profile, { cleared: 6, unlocked: rules.campaign.slice(0, 7) });
    const path = 'unit12/spriteFrame';
    fail.add(path);
    for (let stage = 0; stage < 5; stage++) {
        await app.loadAll(nav(stage));
        assert.equal(app.page, 'battle');
        assert.equal(app.p.frames.unit12, undefined);
    }
    assert.ok(!requests.includes(path));
    await app.loadAll(nav(5));
    assert.equal(app.page, 'error');
    assert.match(errors[0], /tong-guan.*juma-pass.*enemies.archer.sprite.*unit12/);
    fail.clear();
    tap([360, 666]);
    await flush();
    assert.equal(app.page, 'battle');
    assert.equal(app.p.frames.unit12.path, path);
    await app.loadAll(nav(3));
    assert.equal(app.p.frames.unit12, undefined);
    await app.loadAll(nav(5));
    assert.equal(app.p.frames.unit12.path, path);
    assert.equal(requests.filter((p) => p === path).length, 2);
});

test('ART-03 action cues, hit throttling and hide/show use bounded voices', async (t) => {
    const { app, tap, events, nav } = await setup();
    assert.deepEqual(Object.keys(app.clips), ['pick', 'musicHome', 'lakeWind']);
    let now = 100;
    t.mock.method(Date, 'now', () => now);
    const played = [];
    const observe = () => {
        for (const [name, source] of Object.entries(app.clips)) {
            assert.equal(source.clip.path, name);
            assert.equal(source.playOnAwake, false);
            source.play = () => played.push(name);
            source.stop = t.mock.fn();
            source.pause = t.mock.fn();
        }
    };
    observe();
    app.sound();
    tap([155, 74]);
    app.sound();
    assert.equal(app.clips.pick.stop.mock.callCount(), 1);
    tap([155, 74]);
    assert.deepEqual(played.splice(0), ['pick', 'pick']);
    await app.loadAll(nav(0));
    observe();
    const b = app.b;
    b.rng = () => 0;
    tap([196, 1214]);
    tap([196, 1214]);
    app.flow.moveHero(b.field, 0);
    app.flow.moveHero(b.field + 1, 0);
    app.flow.start();
    assert.deepEqual(played.splice(0), ['recruit', 'deploy', 'merge', 'drum']);
    for (let i = 0; i < 100; i++) b.onHit({ id: i });
    b.onArrow({ x: 0, y: 0 }, 1);
    b.onLeak({ id: 0, kind: 0, x: 0, y: 0 });
    now += 149;
    b.onHit({ id: 1 });
    assert.deepEqual(played.splice(0), ['strike', 'hit']);
    now++;
    b.onHit({ id: 1 });
    events.hide();
    for (const source of Object.values(app.clips)) {
        assert.equal(source.stop.mock.callCount(), source.loop ? 0 : 1);
        assert.equal(source.pause.mock.callCount(), source.loop ? 1 : 0);
    }
    now += 500;
    app.sound('win');
    events.show();
    assert.deepEqual(played.splice(0), ['strike']);
    app.sound('strike');
    assert.deepEqual(played, ['strike']);
});

test('ART-03 settlement cuts combat audio, plays once and retry stops the result', async () => {
    const { app, nav } = await setup();
    await app.loadAll(nav(0));
    const log = [];
    for (const [name, source] of Object.entries(app.clips)) {
        source.play = () => log.push(name);
        source.stop = () => log.push('-' + name);
    }
    for (const result of ['win', 'loss']) {
        const b = app.b;
        b.mode = 'fight';
        b.tick = () => {
            b.mode = result;
        };
        log.length = 0;
        app.update(0.05);
        app.update(0.05);
        assert.deepEqual(
            log.filter((x) => !x.startsWith('-')),
            [result],
        );
        assert.ok(log.indexOf('-strike') >= 0 && log.at(-1) === result);
        app.newGame();
        assert.ok(log.lastIndexOf('-' + result) > log.indexOf(result));
    }
});

for (const [stage, bundle, error] of [
    [15, 'battlefields2', /maple-defense.*backgroundRef.*battlefields2/],
    [25, 'battlefields3', /muster-defense.*backgroundRef.*battlefields3/],
])
    test('PROD-04.4 ' + rules.stages[stage].name + '分包加载失败时可重试，上一关仍使用原分包', async () => {
        const { app, nav, tap, errors, fail } = await setup({ campaignMaps: true });
        Object.assign(nav(stage).profile, { cleared: stage, unlocked: rules.campaign.slice(0, stage + 1) });
        fail.add(bundle);
        await app.loadAll(nav(stage - 1));
        assert.equal(app.page, 'battle');
        await app.loadAll(nav(stage));
        assert.equal(app.page, 'error');
        assert.match(errors[0], error);
        fail.clear();
        tap([360, 666]);
        await flush();
        assert.equal(app.page, 'battle');
        assert.equal(app.b.level.mapId, rules.stages[stage].mapId);
        assert.ok(app.p.frames[app.b.fieldMap.map.backgroundRef]);
    });

test('AUTH-01 foreground verification blocks play, recovers and switches back to the original queue', async (t) => {
    const net = require('../temp/test/Network.js');
    const old = net.environment;
    net.environment = 'local';
    t.after(() => {
        net.environment = old;
        delete global.wx;
    });
    const cloud = new Map();
    let user = 'a';
    global.wx = {
        login({ success, fail }) {
            if (user) success({ code: user });
            else fail({});
        },
        request({ success, url, data }) {
            if (url.endsWith('/config/start'))
                return success({
                    statusCode: 200,
                    data: { version: data.version, id: 'b-' + '1'.repeat(32) },
                });
            if (url.includes('/config/')) return success({ statusCode: 200, data: configPacket() });
            if (url.endsWith('/save')) {
                if (data.body && data.revision !== (cloud.get(user)?.revision ?? 0))
                    return success({ statusCode: 409, data: cloud.get(user) });
                if (data.body) cloud.set(user, { revision: data.revision + 1, body: data.body });
                return success({ statusCode: 200, data: cloud.get(user) || { revision: 0, body: null } });
            }
            success({ statusCode: 200, data: { player: user.repeat(64), token: '9'.repeat(64) } });
        },
    };
    const { app, events, data, tap } = await setup({ online: true, campaignMaps: true });
    assert.equal(app.page, 'battle');
    app.profile.silver = 123;
    app.profile.pendingEnv = 'local';
    app.profile.pending = [
        { id: 'auth-test-1234', level: 'liangshan', amount: 100, balance: 123, cleared: 1, result: 'win' },
    ];
    app.saveProgress();
    async function resume(id) {
        user = id;
        events.hide();
        events.show();
        assert.equal(app.hits.length, 0);
        await flush();
    }
    await resume('');
    assert.ok(app.checking);
    user = 'a';
    app.checkDue = 1;
    app.update(0);
    await flush();
    assert.equal(app.checking, false);
    assert.equal(app.profile.silver, 123);
    await resume('b');
    assert.equal(app.page, 'battle');
    assert.equal(app.profile.silver, 0);
    assert.equal(app.profile.pending, undefined);
    app.profile.silver = 45;
    app.saveProgress();
    await resume('a');
    assert.equal(app.profile.silver, 123);
    assert.equal(app.profile.pending.length, 1);
    assert.ok([...data.keys()].every((key) => key.startsWith('local.')));
    const prior = cloud.get(user);
    cloud.set(user, {
        revision: prior.revision + 1,
        body: JSON.stringify({ ...JSON.parse(prior.body), silver: 200 }),
    });
    app.profile.silver = 99;
    app.saveProgress();
    await flush();
    app.update(0);
    assert.equal(app.cloud.conflict, true);
    assert.equal(app.hits.length, 1);
    tap([360, 690]);
    await flush();
    assert.equal(app.page, 'home');
    assert.equal(app.profile.silver, 200);
    assert.ok(
        [...data.entries()].some(([k, v]) => k.includes('ls.conflict.') && JSON.parse(v).silver === 99),
    );
    app.onDestroy();
});

test('GUIDE-01 fresh launch, interrupted tutorial, defeat and voluntary return home', async (t) => {
    t.mock.method(Date, 'now', () => 1);
    const { app, loader, transition, requests, tap, touch, events, errors } = await setup({ launch: true });
    assert.equal(app.page, 'load');
    assert.ok(!requests.some((path) => path.includes('title')));
    let current = await transition(app, 'Battle');
    assert.equal(current.guiding, true);
    assert.equal(current.b.recruits, 0);
    assert.equal(current.b.adviser, 0);
    tap([196, 1214]);
    const slot = (i) => {
        const { x, y } = current.slot(i);
        return [x, y];
    };
    touch('down', slot(current.b.field));
    touch('move', slot(3));
    touch('up', slot(3));
    assert.ok(current.b.slots[3]);
    tap([544, 1214]);
    assert.equal(current.profile.guided, true);
    loader.scene = 'MainMenu';
    current = await transition(current, 'MainMenu');
    current = await transition(current, 'Battle');
    assert.equal(current.stage, 0);
    assert.equal(current.b.recruits, 0);
    assert.equal(current.guiding, false);
    tap([196, 1214]);
    touch('down', slot(current.b.field));
    touch('move', slot(3));
    touch('up', slot(3));
    tap([544, 1214]);
    touch('down', slot(3));
    touch('move', slot(current.b.field));
    touch('up', slot(current.b.field));
    for (let i = 0; i < 1000 && !current.b.over; i++) current.update(0.2);
    assert.equal(current.b.mode, 'loss');
    tap([360, 944]);
    current = await transition(current, 'MainMenu');
    events.hide();
    events.show();
    await flush();
    assert.equal(current.page, 'home');
    assert.equal(current.profile.cleared, 0);
    assert.ok(current.profile.quests.muster);
    current = await transition(current, 'MainMenu');
    assert.equal(current.page, 'home');
    assert.deepEqual(errors, []);
});

test('PROFILE-02 first victory pays before identity appears on return to MainMenu', async () => {
    const { app, transition, tap } = await setup({ launch: true });
    const battle = await transition(app, 'Battle');
    const b = battle.b;
    b.mode = 'fight';
    b.tick = () => {
        b.mode = 'win';
    };
    battle.update(0.05);
    assert.equal(battle.profile.cleared, 1);
    assert.equal(battle.profile.silver, 100);
    assert.equal(battle.identity, undefined);
    battle.network.account = {
        profile: { id: 123456, avatar: 'lu', nickname: '梁山踏浪客18', confirmed: 0 },
    };
    tap([360, 984]);
    const menu = await transition(battle, 'MainMenu');
    assert.equal(menu.identity.avatar, 'lu');
    assert.equal(menu.profile.silver, 100);
});

test('PROFILE-02 zero progress returns home and relaunches into mandatory confirmation', async (t) => {
    const net = require('../temp/test/Network.js');
    const old = net.environment;
    net.environment = 'local';
    t.after(() => {
        net.environment = old;
        delete global.wx;
    });
    const profile = { id: 123456, avatar: 'lu', nickname: '梁山客', confirmed: 0 };
    let cloud = { revision: 0, body: null };
    global.wx = {
        login({ success }) {
            success({ code: 'a' });
        },
        request({ url, success, data }) {
            if (url.endsWith('/config/start'))
                return success({
                    statusCode: 200,
                    data: { version: data.version, id: 'b-' + '1'.repeat(32) },
                });
            if (url.includes('/config/')) return success({ statusCode: 200, data: configPacket() });
            success({
                statusCode: 200,
                data: url.endsWith('/save')
                    ? data.body
                        ? (cloud = { revision: data.revision + 1, body: data.body })
                        : cloud
                    : { player: 'a'.repeat(64), token: '9'.repeat(64), profile },
            });
        },
    };
    const { app, transition } = await setup({ launch: true, campaignMaps: true });
    await flush();
    const battle = await transition(app, 'Battle');
    battle.navigate('home');
    const home = await transition(battle, 'MainMenu');
    assert.equal(home.identity.id, profile.id);
    assert.ok(home.visitedHome);
    const restart = await transition(home, 'MainMenu');
    assert.equal(restart.page, 'home');
    assert.equal(restart.profile.cleared, 0);
    assert.equal(restart.identity.id, profile.id);
});

test('PROFILE-02 offline WeChat first battle pause, return, relaunch, confirm and edit locally', async (t) => {
    let requests = 0;
    global.wx = {
        getDeviceInfo: () => ({ platform: 'ios' }),
        request() {
            requests++;
        },
    };
    t.after(() => delete global.wx);
    const { app, transition, tap, errors } = await setup({ launch: true });
    const battle = await transition(app, 'Battle');
    assert.equal(battle.stage, 0);
    tap([643, 37]);
    assert.ok(battle.b.paused);
    tap([360, 865]);
    const home = await transition(battle, 'MainMenu');
    assert.equal(home.profile.cleared, 0);
    assert.match(home.p.labels.join(' '), /初入梁山.*仅保存在本机/);
    assert.doesNotMatch(home.p.labels.join(' '), /排行榜|玩家ID|取消/);
    const next = await transition(home, 'MainMenu');
    assert.equal(next.page, 'home');
    const first = next.identity.nickname;
    tap([541, 758]);
    const name = next.identity.nickname;
    assert.notEqual(name, first);
    tap([270, 423]);
    tap([360, 1044]);
    assert.equal(next.identity, undefined);
    const saved = await transition(next, 'MainMenu');
    assert.equal(saved.page, 'home');
    assert.equal(saved.identity, undefined);
    assert.equal(saved.playerInfo.nickname, name);
    assert.equal(saved.playerInfo.avatar, 'lin');
    tap([64, 74]);
    assert.match(saved.p.labels.join(' '), /寨主资料/);
    tap([541, 758]);
    tap([667, 205]);
    assert.equal(saved.identity, undefined);
    assert.equal(saved.playerInfo.nickname, name);
    assert.equal(requests, 0);
    assert.deepEqual(errors, []);
});

test('PROFILE-02 offline Android existing progress opens home with confirmation and keeps silver', async (t) => {
    global.wx = { getDeviceInfo: () => ({ platform: 'android' }) };
    t.after(() => delete global.wx);
    const { app, transition, data } = await setup();
    data.set('ls.progress.5', JSON.stringify({ ...app.profile, silver: 123 }));
    const home = await transition(app, 'MainMenu');
    assert.equal(home.page, 'home');
    assert.equal(home.profile.silver, 123);
    assert.match(home.p.labels.join(' '), /初入梁山/);
});

test('AUDIO-01 menu mute persists and interruptions cannot resume hidden music', async () => {
    const { app, events, tap, data, nav } = await setup();
    const log = [];
    function watch() {
        for (const [name, source] of Object.entries(app.clips)) {
            source.play = () => log.push(name);
            source.stop = () => log.push('-' + name);
            source.pause = () => log.push('pause:' + name);
        }
    }
    watch();
    app.syncMusic();
    app.syncMusic();
    assert.deepEqual(log, ['lakeWind', 'musicHome']);
    tap([155, 74]);
    assert.equal(JSON.parse(data.get('ls.progress.5')).sound, false);
    log.length = 0;
    await app.loadAll({ ...nav(0), profile: JSON.parse(data.get('ls.progress.5')) });
    log.length = 0;
    watch();
    app.syncMusic();
    assert.equal(app.profile.sound, false);
    assert.deepEqual(log, []);
    app.profile.sound = true;
    app.syncMusic();
    app.b.mobs.push({ kind: 4 });
    app.syncMusic();
    app.syncMusic();
    app.b.mobs.pop();
    app.syncMusic();
    assert.deepEqual(log, [
        'lakeWind',
        'musicBattle',
        'pause:musicBattle',
        'musicBoss',
        'pause:musicBoss',
        'musicBattle',
    ]);
    events.interrupt(true);
    events.hide();
    assert.ok(!log.includes('-musicBattle') && !log.includes('-musicBoss'));
    log.length = 0;
    events.interrupt(false);
    app.syncMusic();
    assert.deepEqual(log, []);
    events.show();
    app.syncMusic();
    assert.deepEqual(log, ['lakeWind', 'musicBattle']);
    events.interrupt(true);
    log.length = 0;
    app.sound('skill');
    app.syncMusic();
    assert.deepEqual(log, []);
    events.interrupt(false);
    app.syncMusic();
    app.sound('skill');
    assert.deepEqual(log, ['lakeWind', 'musicBattle', 'skill']);
});

function configPacket(version = 69) {
    const rules = structuredClone(require('../assets/resources/levels.json'));
    rules.version = version;
    return { schema: 1, version, rules };
}

test('CFG-02 login, first battle and retries validate versions, retain good cache and fail closed', async (t) => {
    const net = require('../temp/test/Network.js');
    const old = net.environment;
    net.environment = 'local';
    t.after(() => {
        net.environment = old;
        delete global.wx;
    });
    let packet,
        conflict = false,
        reads = 0,
        settlements = 0;
    global.wx = {
        login({ success }) {
            success({ code: 'a' });
        },
        request({ url, success, fail, timeout, method, data }) {
            if (url.endsWith('/config/start') && conflict) return success({ statusCode: 409 });
            if (url.endsWith('/config/start'))
                return success({
                    statusCode: 200,
                    data: { version: data.version, id: 'b-' + '1'.repeat(32) },
                });
            if (url.endsWith('/config/current?schema=1')) {
                reads++;
                assert.equal(method, 'GET');
                assert.equal(timeout, 5000);
                if (!packet) return fail({ errMsg: 'request:fail timeout' });
                return success({ statusCode: 200, data: structuredClone(packet) });
            }
            if (url.endsWith('/settlements')) settlements++;
            success({
                statusCode: 200,
                data: url.endsWith('/save')
                    ? { revision: data.body ? 1 : 0, body: data.body ?? null }
                    : { player: 'a'.repeat(64), token: '9'.repeat(64) },
            });
        },
    };
    const { app, tap, data } = await setup({ online: true, campaignMaps: true });
    assert.equal(app.page, 'error');
    assert.match(app.p.labels.join(' '), /配置读取失败/);
    assert.equal(app.session, undefined);
    app.update(1);
    assert.equal(settlements, 0);
    packet = configPacket(70);
    packet.rules.gate = 1234;
    tap([360, 666]);
    await flush();
    assert.equal(reads, 3, JSON.stringify([app.page, app.p.labels, [...data.keys()]]));
    assert.equal(app.page, 'battle');
    assert.equal(app.b.c.gate, 1234);
    const key = [...data.keys()].find((k) => k.endsWith('ls.config.1'));
    const saved = data.get(key);
    const broken = configPacket(71);
    broken.rules.stages[29].waves[0][0] = -1;
    for (packet of [
        undefined,
        broken,
        { ...configPacket(71), schema: 2 },
        'invalid',
        { ...configPacket(71), version: 72 },
    ]) {
        const prior = reads;
        app.newGame();
        await flush();
        assert.equal(reads, prior + 1);
        assert.equal(app.page, 'battle');
        assert.equal(app.b.c.version, 70);
        assert.equal(data.get(key), saved);
    }
    assert.equal(app.b.battleId, 'b-' + '1'.repeat(32));
    conflict = true;
    app.newGame();
    await flush();
    assert.equal(app.page, 'error');
    assert.equal(settlements, 0);
    conflict = false;
    packet = configPacket(71);
    packet.rules.gate = 1555;
    tap([360, 666]);
    await flush();
    assert.equal(app.b.c.gate, 1555);
    assert.equal(app.b.c.version, 71);
    packet = undefined;
    const { OnlineConfig } = require('../temp/test/OnlineConfig.js');
    const reload = () => new OnlineConfig().load(rules, app.store, true, () => true);
    assert.equal((await reload()).version, 71);
    data.set(key, '{');
    assert.equal(await reload(), undefined);
});
