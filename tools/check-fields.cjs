const assert = require('node:assert/strict');
const { levelPoint, campaignPlan, adviserPoint, rules } = require('../tests/fixtures.cjs');
module.exports = async (page) => {
    const { boot, tap, waitPage, start, resize, deploy, shot, profile, labels, history } =
        await require('./preview-touch.cjs')(page, 'fields', true);
    const old = require('../docs/v13/m4-06/legacy.json').progress;
    await page.evaluate((p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)), {
        ...old,
        hall: 0,
        treasury: 0,
    });
    const bridges = process.argv.includes('--bridges');
    const cove = process.argv.includes('--cove');
    const sluice = process.argv.includes('--sluice');
    const bamboo = process.argv.includes('--bamboo');
    const gateOnly = process.argv.includes('--gate');
    // Play the chapter boundary instead of seeding a stage 13 unlock.
    const locust =
        process.argv.includes('--post-highlight') ||
        process.argv.includes('--locust') ||
        process.argv.includes('--locust-only');
    const gorge = process.argv.includes('--gorge');
    const maple = process.argv.includes('--maple');
    const pine = process.argv.includes('--pine');
    const tiger = process.argv.includes('--tiger');
    const cliff = process.argv.includes('--cliff');
    const cable = process.argv.includes('--cable');
    const eagle = process.argv.includes('--eagle');
    const cleft = process.argv.includes('--cleft');
    const red = process.argv.includes('--red');
    const heaven = process.argv.includes('--heaven');
    const camp = process.argv.includes('--camp');
    const muster = process.argv.includes('--muster');
    const beacon = process.argv.includes('--beacon');
    const slope = process.argv.includes('--slope');
    const stockade = process.argv.includes('--stockade');
    const hall = process.argv.includes('--hall');
    const first = hall
        ? 28
        : stockade
          ? 27
          : slope
            ? 26
            : beacon
              ? 25
              : muster
                ? 24
                : camp
                  ? 23
                  : heaven
                    ? 22
                    : red
                      ? 21
                      : cleft
                        ? 20
                        : eagle
                          ? 19
                          : cable
                            ? 18
                            : cliff
                              ? 17
                              : tiger
                                ? 16
                                : pine
                                  ? 15
                                  : maple
                                    ? 14
                                    : gorge
                                      ? 13
                                      : locust
                                        ? process.argv.includes('--locust-only')
                                            ? 13
                                            : 12
                                        : bridges
                                          ? 9
                                          : cove
                                            ? 10
                                            : sluice || bamboo
                                              ? 11
                                              : gateOnly
                                                ? 6
                                                : 0;
    const last = hall
        ? 29
        : stockade
          ? 28
          : slope
            ? 27
            : beacon
              ? 26
              : muster
                ? 25
                : camp
                  ? 24
                  : heaven
                    ? 23
                    : red
                      ? 22
                      : cleft
                        ? 21
                        : eagle
                          ? 20
                          : cable
                            ? 19
                            : cliff
                              ? 18
                              : tiger
                                ? 17
                                : pine
                                  ? 16
                                  : maple
                                    ? 15
                                    : gorge
                                      ? 14
                                      : locust
                                        ? 13
                                        : bridges || cove || sluice
                                          ? first
                                          : 12;
    if (first > 6)
        await page.evaluate(
            (ids) => localStorage.setItem('ls.progress.5.chapters', JSON.stringify(ids)),
            rules.campaign.slice(0, first),
        );
    await page.reload();
    await boot();
    await resize(402, 874, true);
    for (let stage = first; stage <= last; stage++) {
        const plan = campaignPlan(stage);
        if ([18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29].includes(stage)) {
            // With Shi Jin unlocked, seed 1 opens with five distinct heroes.
            const posts = (
                stage === 29
                    ? [3, 6, 2, 1, 7, 8, 9, 5, 4]
                    : stage === 28
                      ? [6, 4, 5, 7, 8, 1, 9, 2, 10, 3]
                      : stage === 27
                        ? [5, 9, 3, 4, 2, 6, 7, 10, 1, 8, 11]
                        : stage === 26
                          ? [7, 8, 11, 5, 12, 9, 10, 2, 4, 1, 3, 6]
                          : stage === 25
                            ? [5, 12, 1, 6, 3, 4, 10, 2, 9, 7, 8, 11]
                            : stage === 24
                              ? [2, 1, 4, 6, 5, 10, 9, 7, 11, 3, 8]
                              : stage === 23
                                ? [10, 8, 11, 7, 5, 6, 9, 12, 1, 4, 2, 3]
                                : stage === 22
                                  ? [8, 7, 4, 2, 11, 3, 6, 9, 10, 1, 5]
                                  : stage === 21
                                    ? [8, 6, 3, 4, 2, 7, 1, 9, 5]
                                    : stage === 20
                                      ? [5, 4, 3, 1, 2, 6, 7, 9, 11, 8, 10, 12]
                                      : stage === 19
                                        ? [10, 7, 9, 5, 4, 1, 3, 6, 8, 2]
                                        : [9, 6, 3, 2, 4, 1, 7, 8, 5, 10]
            ).map((n) => 'post-' + n);
            plan.opening = posts.slice(0, 5);
            plan.reinforcements = [posts.slice(5, 9), posts.slice(9)];
        }
        await tap(360, stage > first && stage >= 7 ? 780 : 1018);
        await waitPage('levels');
        const selected = await page.evaluate(() => window.entry().stage);
        if (selected >= 6 && stage < 6) await tap(172, 157);
        if (selected < 6 && stage >= 6) await tap(548, 157);
        await tap(...levelPoint(stage));
        if (stage === 6) {
            await tap(...levelPoint(7));
            assert.equal(await page.evaluate(() => window.entry().stage), 6);
            assert.match(await labels(), /第8关 · 未解锁/);
            await shot('chapter');
        }
        if (stage === 7) {
            assert.equal(selected, 7);
            assert.match(await labels(), /首胜可得 370 两/);
            await tap(...levelPoint(8));
            assert.equal(await page.evaluate(() => window.entry().stage), 7);
            assert.match(await labels(), /第9关 · 未解锁/);
            await shot('mill-unlocked');
        }
        if (stage === 8) {
            assert.equal(selected, 8);
            assert.match(await labels(), /首胜可得 380 两/);
            await tap(...levelPoint(9));
            assert.equal(await page.evaluate(() => window.entry().stage), 8);
            assert.match(await labels(), /第10关 · 未解锁/);
            await shot('reeds-unlocked');
        }
        if (stage === 9) {
            assert.match(await labels(), /首胜可得 390 两/);
            await tap(...levelPoint(10));
            assert.equal(await page.evaluate(() => window.entry().stage), 9);
            assert.match(await labels(), /第11关 · 未解锁/);
            await shot('bridges-unlocked');
        }
        if (stage === 10) {
            assert.equal(selected, 10);
            assert.match(await labels(), /首胜可得 400 两/);
            await tap(...levelPoint(11));
            assert.equal(await page.evaluate(() => window.entry().stage), 10);
            assert.match(await labels(), /第12关 · 未解锁/);
            await shot('cove-unlocked');
        }
        if (stage === 11) {
            assert.equal(selected, 11);
            assert.match(await labels(), /首胜可得 410 两/);
            await shot('sluice-unlocked');
            if (bamboo) {
                await tap(548, 157);
                await tap(...levelPoint(12));
                assert.equal(await page.evaluate(() => window.entry().stage), 11);
                assert.match(await labels(), /第13关 · 未解锁.*青竹径.*通关第12关后开启本章/);
                await shot('bamboo-locked');
                await tap(360, 970);
            }
        }
        if (locust && stage === 12) {
            await tap(...levelPoint(13));
            assert.match(await labels(), /第14关 · 未解锁.*古槐坪/);
            await shot('locust-locked');
            await tap(...levelPoint(12));
        }
        if (gorge && stage === 13) {
            await tap(...levelPoint(14));
            assert.match(await labels(), /第15关 · 未解锁.*猿啼涧/);
            await shot('gorge-locked');
            await tap(...levelPoint(13));
        }
        if (maple && stage === 14) {
            await tap(...levelPoint(15));
            assert.match(await labels(), /第16关 · 未解锁.*落叶坳/);
            await shot('maple-locked');
            await tap(...levelPoint(14));
        }
        if (stage === 15) {
            assert.equal(selected, 15);
            assert.match(await labels(), /第16关 · 25波.*落叶坳.*首胜可得 450 两/);
            await shot('maple-unlocked');
            if (pine) {
                await tap(...levelPoint(16));
                assert.match(await labels(), /第17关 · 未解锁.*隐松栈/);
                await shot('pine-locked');
                await tap(...levelPoint(15));
            }
        }
        if (stage === 16) {
            assert.equal(selected, 16);
            assert.match(await labels(), /第17关 · 25波.*隐松栈.*首胜可得 460 两/);
            await shot('pine-unlocked');
            if (tiger) {
                await tap(...levelPoint(17));
                assert.match(await labels(), /第18关 · 未解锁.*伏虎林/);
                await shot('tiger-locked');
                await tap(...levelPoint(16));
            }
        }
        if (stage === 17) {
            assert.equal(selected, 17);
            assert.match(await labels(), /第18关 · 25波.*伏虎林.*首胜可得 470 两/);
            await shot('tiger-unlocked');
            if (cliff) {
                await tap(548, 157);
                await tap(...levelPoint(18));
                assert.equal(await page.evaluate(() => window.entry().stage), 17);
                assert.match(await labels(), /第19关 · 未解锁.*断崖梯.*通关第18关后开启本章/);
                await shot('cliff-locked');
                await tap(172, 157);
            }
        }
        if (stage === 18) {
            assert.equal(selected, 18);
            assert.match(await labels(), /第19关 · 25波.*断崖梯.*首胜可得 480 两/);
            await shot('cliff-unlocked');
            if (cable) {
                await tap(...levelPoint(19));
                assert.equal(await page.evaluate(() => window.entry().stage), 18);
                assert.match(await labels(), /第20关 · 未解锁.*悬索渡/);
                await shot('cable-locked');
                await tap(...levelPoint(18));
            }
        }
        if (stage === 19) {
            assert.equal(selected, 19);
            assert.match(await labels(), /第20关 · 25波.*悬索渡.*首胜可得 490 两/);
            await shot('cable-unlocked');
            if (eagle) {
                await tap(...levelPoint(20));
                assert.equal(await page.evaluate(() => window.entry().stage), 19);
                assert.match(await labels(), /第21关 · 未解锁.*鹰嘴岩/);
                await shot('eagle-locked');
                await tap(...levelPoint(19));
            }
        }
        if (stage === 20) {
            assert.equal(selected, 20);
            assert.match(await labels(), /第21关 · 25波.*鹰嘴岩.*首胜可得 500 两/);
            await shot('eagle-unlocked');
            if (cleft) {
                await tap(...levelPoint(21));
                assert.equal(await page.evaluate(() => window.entry().stage), 20);
                assert.match(await labels(), /第22关 · 未解锁.*一线天/);
                await shot('cleft-locked');
                await tap(...levelPoint(20));
            }
        }
        if (stage === 21) {
            assert.equal(selected, 21);
            assert.match(await labels(), /第22关 · 25波.*一线天.*首胜可得 510 两/);
            await shot('cleft-unlocked');
            if (red) {
                await tap(...levelPoint(22));
                assert.equal(await page.evaluate(() => window.entry().stage), 21);
                assert.match(await labels(), /第23关 · 未解锁.*赤壁栈关/);
                await shot('red-locked');
            }
        }
        if (stage === 22) {
            assert.equal(selected, 22);
            assert.match(await labels(), /第23关 · 25波.*赤壁栈关.*首胜可得 520 两/);
            await shot('red-unlocked');
            if (heaven) {
                await tap(...levelPoint(23));
                assert.equal(await page.evaluate(() => window.entry().stage), 22);
                assert.match(await labels(), /第24关 · 未解锁.*天险关/);
                await shot('heaven-locked');
                await tap(...levelPoint(22));
            }
        }
        if (stage === 23) {
            assert.equal(selected, 23);
            assert.match(await labels(), /第24关 · 25波.*天险关.*首胜可得 530 两/);
            await shot('heaven-unlocked');
            if (camp) {
                await tap(548, 157);
                await tap(...levelPoint(24));
                assert.equal(await page.evaluate(() => window.entry().stage), 23);
                assert.match(await labels(), /第25关 · 未解锁.*辕门道.*通关第24关后开启本章/);
                await shot('camp-locked');
                await tap(172, 157);
            }
        }
        if (stage === 24) {
            assert.equal(selected, 24);
            assert.match(await labels(), /第25关 · 25波.*辕门道.*首胜可得 540 两/);
            await shot('camp-unlocked');
            if (muster) {
                await tap(...levelPoint(25));
                assert.equal(await page.evaluate(() => window.entry().stage), 24);
                assert.match(await labels(), /第26关 · 未解锁.*点将台/);
                await shot('muster-locked');
                await tap(...levelPoint(24));
            }
        }
        if (stage === 25) {
            assert.equal(selected, 25);
            assert.match(await labels(), /第26关 · 25波.*点将台.*首胜可得 550 两/);
            await shot('muster-unlocked');
            if (beacon) {
                await tap(...levelPoint(26));
                assert.equal(await page.evaluate(() => window.entry().stage), 25);
                assert.match(await labels(), /第27关 · 未解锁.*烽火营/);
                await shot('beacon-locked');
                await tap(...levelPoint(25));
            }
        }
        if (stage === 26) {
            assert.equal(selected, 26);
            assert.match(await labels(), /第27关 · 25波.*烽火营.*首胜可得 560 两/);
            await shot('beacon-unlocked');
            if (slope) {
                await tap(...levelPoint(27));
                assert.equal(await page.evaluate(() => window.entry().stage), 26);
                assert.match(await labels(), /第28关 · 未解锁.*铁骑坡/);
                await shot('slope-locked');
                await tap(...levelPoint(26));
            }
        }
        if (stage === 27) {
            assert.equal(selected, 27);
            assert.match(await labels(), /第28关 · 25波.*铁骑坡.*首胜可得 570 两/);
            await shot('slope-unlocked');
            if (stockade) {
                await tap(...levelPoint(28));
                assert.equal(await page.evaluate(() => window.entry().stage), 27);
                assert.match(await labels(), /第29关 · 未解锁.*连环寨/);
                await shot('stockade-locked');
                await tap(...levelPoint(27));
            }
        }
        if (stage === 28) {
            assert.equal(selected, 28);
            assert.match(await labels(), /第29关 · 25波.*连环寨.*首胜可得 580 两/);
            await shot('stockade-unlocked');
            if (hall) {
                await tap(...levelPoint(29));
                assert.equal(await page.evaluate(() => window.entry().stage), 28);
                assert.match(await labels(), /第30关 · 未解锁.*忠义堂前/);
                await shot('hall-locked');
                await tap(...levelPoint(28));
            }
        }
        if (stage === 29) {
            assert.equal(selected, 29);
            assert.match(await labels(), /第30关 · 25波.*忠义堂前.*首胜可得 590 两/);
            await shot('hall-unlocked');
        }
        if (stage === 14) {
            assert.equal(selected, 14);
            assert.match(await labels(), /第15关 · 25波.*猿啼涧.*首胜可得 440 两/);
            await shot('gorge-unlocked');
        }
        if (stage === 13) {
            assert.equal(selected, 13);
            assert.match(await labels(), /第14关 · 25波.*古槐坪.*首胜可得 430 两/);
            await shot('locust-unlocked');
            // Force a viewport change after reload so Creator reads the simulated safe area.
            await resize(320, 568);
            await page.reload();
            await boot();
            await resize(402, 874, true);
            await tap(360, 1018);
            await waitPage('levels');
            assert.equal(await page.evaluate(() => window.entry().stage), 13);
            assert.equal((await profile()).cleared, 13);
        }
        if (stage === 12) {
            assert.equal(selected, 12);
            assert.match(await labels(), /第13关 · 25波.*青竹径.*首胜可得 420 两/);
            await shot('bamboo-unlocked');
            // Force a viewport change after reload so Creator reads the simulated safe area.
            await resize(320, 568);
            await page.reload();
            await boot();
            await resize(402, 874, true);
            await tap(360, 1018);
            await waitPage('levels');
            assert.equal(await page.evaluate(() => window.entry().stage), 12);
            assert.equal((await profile()).cleared, 12);
        }
        await tap(...adviserPoint(0));
        await start(970, 1);
        assert.equal(await page.evaluate(() => window.entry().b.level.mapId), plan.map.mapId);
        if (process.argv.includes('--post-highlight')) {
            await tap(196, 1214);
            await tap(92, 1033);
            await page.waitForFunction(() => window.entry().selected === window.entry().b.field);
            await shot(plan.map.mapId + '-highlight');
            return;
        }
        await shot(plan.map.mapId);
        const prefix = [
            '',
            'mill-',
            'reeds-',
            'bridges-',
            'cove-',
            'sluice-',
            'bamboo-',
            'locust-',
            'gorge-',
            'maple-',
            'pine-',
            'tiger-',
            'cliff-',
            'cable-',
            'eagle-',
            'cleft-',
            'red-',
            'heaven-',
            'camp-',
            'muster-',
            'beacon-',
            'slope-',
            'stockade-',
            'hall-',
        ][stage - 6];
        if (stage >= 9) {
            await resize(320, 568);
            await shot(prefix + 'small');
            await resize(402, 874, true);
        }
        if (gateOnly) {
            await deploy(plan, plan.ids[0]);
            await tap(544, 1214);
            await page.waitForFunction(() => window.entry().b.mobs.length > 0);
            await page.evaluate(async () => {
                const { game } = await System.import('cc');
                const b = window.entry().b;
                b.mobs[0].s = b.road.length - 100;
                const tick = game._calculateDT.bind(game);
                game._calculateDT = (fixed) => {
                    const dt = tick(fixed);
                    return b.mobs[0]?.s >= b.road.length - 10 ? 0 : Math.min(dt, 1 / 30);
                };
            });
            await page.waitForFunction(() => {
                const b = window.entry().b;
                return b.mobs[0]?.s >= b.road.length - 10;
            });
            await shot('gate');
            return;
        }
        if (stage === last && stage >= 12) {
            const before = await profile();
            await deploy(plan, plan.ids[0]);
            await tap(544, 1214);
            for (const [fraction, name] of [
                ...([26, 29].includes(stage) ? [[0.1, 'entries']] : []),
                [0.31, stage === 19 ? 'bridges' : 'bend'],
                ...(stage === 18 ? [[0.45, 'lower']] : []),
                ...(stage === 27 ? [[0.5, 'descent']] : []),
                ...(stage === 28 ? [[0.5, 'split']] : []),
                ...(stage === 17 ? [[0.53, 'bridges']] : []),
                ...(stage === 16 ? [[0.52, 'cliff']] : []),
                ...(stage === 14 ? [[0.46, 'crossing']] : []),
                ...(stage === 22 ? [[0.48, 'south']] : []),
                ...(stage === 21 ? [[0.44, 'rope']] : []),
                ...(stage === 20 ? [[0.61, 'crest']] : []),
                [0.7, stage === 15 ? 'join' : 'rise'],
                ...(stage === 17 ? [[0.86, 'merge']] : []),
                ...(stage === 16 ? [[0.92, 'hook']] : []),
                ...(stage === 18 ? [[0.8, 'upper']] : []),
                ...(stage === 19 ? [[0.79, 'join']] : []),
                ...(stage === 20 ? [[0.87, 'south']] : []),
                ...([23, 29].includes(stage) ? [[0.82, 'join']] : []),
                [0.97, 'gate'],
            ]) {
                await page.waitForFunction((f) => {
                    const b = window.entry().b;
                    return b.mobs.some((m) => m.s >= f * b.road.length);
                }, fraction);
                await shot(prefix + name);
            }
            if (stage === 13) {
                await page.waitForFunction(() => {
                    const { mobs } = window.entry().b;
                    return (
                        mobs.some((m) => m.route === 0 && m.y > 255 && m.y < 435) &&
                        mobs.some((m) => m.route === 1 && m.x > 480)
                    );
                });
                await shot('locust-split');
                await page.waitForFunction(() =>
                    window.entry().b.mobs.some((m) => m.route === 1 && m.y < 240 && m.x > 355 && m.x < 505),
                );
                await shot('locust-tree');
            }
            await page.waitForFunction(() => window.entry().b.over);
            assert.equal((await history()).at(-1).result, 'loss');
            assert.equal((await profile()).silver, before.silver);
            assert.equal((await profile()).cleared, stage);
            await shot(prefix + 'loss');
            await start(819, 1);
            assert.equal((await history()).at(-1).retryReason, '寨门耐久耗尽');
            assert.equal(await page.evaluate(() => window.entry().b.level.mapId), plan.map.mapId);
            console.log(plan.map.mapId, 'reload, defeat and retry passed');
        }
        if (stage >= 6) for (const id of plan.opening) await deploy(plan, id);
        else await deploy(plan, plan.ids[0]);
        assert.ok(
            await page.evaluate(() => window.entry().b.slots.slice(0, window.entry().b.field).some(Boolean)),
        );
        await tap(544, 1214);
        await page.waitForFunction(() => window.entry().b.mobs.length > 0);
        await shot(plan.map.mapId + '-fight');
        console.log(plan.map.mapId, 'ready, deploy, fight');
        if (stage >= 6) {
            for (const posts of plan.reinforcements) {
                await page.waitForFunction(() => window.entry().b.mode === 'choice', null, {
                    timeout: 90000,
                });
                await tap(360, 548);
                for (const id of posts) await deploy(plan, id);
            }
            if (stage >= 9) {
                assert.ok(
                    await page.evaluate(() => {
                        const b = window.entry().b;
                        return b.slots.slice(0, b.field).every(Boolean);
                    }),
                );
                await shot(prefix + 'full');
                await resize(320, 568);
                await shot(prefix + 'full-small');
                await resize(402, 874, true);
            }
            if (stage >= 7) {
                await page.waitForFunction(
                    (wave) => window.entry().b.wave === wave,
                    rules.stages[stage].waves.length - 1,
                    { timeout: 180000 },
                );
                await shot(prefix + 'boss');
                if (stage === 12) {
                    assert.match(
                        await labels(),
                        /秒后进攻.*快刀兵.*×2.*135.*攻城兵.*400.*弓箭手.*1\.5秒.*150/,
                    );
                    await resize(320, 568);
                    await shot(prefix + 'boss-small');
                    await resize(402, 874, true);
                }
            }
            await page.waitForFunction(() => window.entry().b.over, null, { timeout: 180000 });
            await shot(prefix + 'result');
            if (stage === 29) assert.doesNotMatch(await labels(), /下一关|第31关|解锁/);
            const run = await page.evaluate(() => JSON.parse(localStorage.getItem('ls.trials.1')).at(-1));
            console.log(JSON.stringify(run));
            assert.equal(run.result, 'win');
            assert.equal(run.reward.first, true);
            assert.equal(run.reward.base, Math.min(100 + 50 * stage, 300 + 10 * stage));
            assert.equal(run.levelId, rules.campaign[stage]);
            assert.equal(
                run.kills,
                [
                    366, 408, 464, 507, 567, 633, 673, 671, 703, 733, 763, 793, 823, 853, 883, 913, 943, 973,
                    1003, 1033, 1063, 1093, 1123, 1153,
                ][stage - 6],
            );
            if (stage === 13) assert.deepEqual(run.leaks, [0, 2, ...Array(23).fill(0)]);
            assert.equal((await profile()).cleared, stage + 1);
            if (stage < last) continue;
            const saved = await profile();
            for (const key of ['ls.progress.5.chapters', 'ls.progress.5.chapters.backup'])
                assert.deepEqual(
                    await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key),
                    rules.campaign.slice(0, last + 1),
                );
            await resize(320, 568);
            await page.reload();
            await boot();
            await resize(402, 874, true);
            assert.deepEqual(await profile(), saved);
            await tap(360, 1018);
            await waitPage('levels');
            if (last % 6 === 5 && last + 1 < rules.campaign.length) await tap(172, 157);
            await tap(...levelPoint(last));
            assert.match(
                await labels(),
                new RegExp('重玩获胜可得 ' + Math.min(30 + 15 * last, 90 + 3 * last) + ' 两'),
            );
            await shot(prefix + 'replay');
            console.log(
                'Stage ' +
                    (last + 1) +
                    ' unlocked, first clear, both chapter saves, reload and replay reward passed',
            );
            return;
        }
        await tap(643, 32);
        await tap(360, 865);
        await waitPage('home');
    }
};
