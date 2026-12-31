const fieldFile = require('./field-file.cjs');
const { rules, previewLayout, levelPoint } = require('../tests/fixtures.cjs');
const { chromium } = require('playwright-core');
const fs = require('node:fs'),
    http = require('node:http'),
    path = require('node:path');
fs.mkdirSync('logs', { recursive: true });
const root = path.resolve('build/web-mobile');
const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost').pathname;
    if (url === '/favicon.ico') {
        res.writeHead(204).end();
        return;
    }
    let file = path.resolve(root, '.' + (url === '/' ? '/index.html' : url));
    if (!file.startsWith(root + '/') || !fs.existsSync(file)) {
        res.writeHead(404).end();
        return;
    }
    if (process.argv.includes('--perf')) res.setHeader('Cache-Control', 'private, max-age=3600');
    const type = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.mp3': 'audio/mpeg',
    };
    res.setHeader('Content-Type', type[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
});
server.listen(0, '127.0.0.1', async () => {
    let browser;
    try {
        browser = await chromium.launch({
            channel: 'chrome',
            args: ['--enable-unsafe-swiftshader', '--enable-precise-memory-info'],
        });
        const page = await browser.newPage({
            viewport: { width: 390, height: 844 },
            hasTouch: true,
            isMobile: true,
        });
        const errors = [];
        // Observe actual Creator URLs. Shared metadata packs are not image downloads.
        let battlefieldRequested = false;
        page.on('request', (request) => {
            if (request.url().includes('/assets/battlefields')) battlefieldRequested = true;
        });
        const requests = new Set();
        page.on('request', (request) => requests.add(path.basename(new URL(request.url()).pathname)));
        const resourceName = (file) => {
            const map = rules.maps.find((m) => fieldFile(m) === file);
            const folder = map ? (map.backgroundBundle ?? 'battlefields') : 'resources';
            const { uuid } = JSON.parse(fs.readFileSync('assets/' + folder + '/' + file + '.meta'));
            return uuid + path.extname(file);
        };
        const requested = (file) => requests.has(resourceName(file));
        const ridge = process.argv.includes('--ridge');
        const manor = process.argv.includes('--manor');
        const checks = {
            '--chief': './check-chief.cjs',
            '--dash': './check-soldier.cjs',
            '--bow': './check-soldier.cjs',
            '--ram': './check-soldier.cjs',
            '--elite': './check-soldier.cjs',
            '--cavalry': './check-soldier.cjs',
            '--armor': './check-soldier.cjs',
            '--soldier': './check-soldier.cjs',
            '--sound': './check-sound.cjs',
            '--review': './check-review.cjs',
            '--roster': './check-roster.cjs',
            '--flow': './check-flow.cjs',
            '--first-run': './check-first-run.cjs',
            '--steps': './check-steps.cjs',
            '--layout': './check-layout.cjs',
            '--menus': './check-menus.cjs',
            '--motion': './check-motion.cjs',
            '--speed': './check-speed.cjs',
            '--reinforce': './check-reinforce.cjs',
            '--chapters': './check-chapters.cjs',
            '--gate': './check-fields.cjs',
            '--post-highlight': './check-fields.cjs',
            '--hall': './check-fields.cjs',
            '--stockade': './check-fields.cjs',
            '--slope': './check-fields.cjs',
            '--beacon': './check-fields.cjs',
            '--muster': './check-fields.cjs',
            '--camp': './check-fields.cjs',
            '--heaven': './check-fields.cjs',
            '--red': './check-fields.cjs',
            '--cleft': './check-fields.cjs',
            '--eagle': './check-fields.cjs',
            '--cable': './check-fields.cjs',
            '--cliff': './check-fields.cjs',
            '--tiger': './check-fields.cjs',
            '--pine': './check-fields.cjs',
            '--maple': './check-fields.cjs',
            '--gorge': './check-fields.cjs',
            '--locust-only': './check-fields.cjs',
            '--locust': './check-fields.cjs',
            '--bamboo': './check-fields.cjs',
            '--sluice': './check-fields.cjs',
            '--cove': './check-fields.cjs',
            '--bridges': './check-fields.cjs',
            '--fields': './check-fields.cjs',
            '--reeds': './check-mill.cjs',
            '--mill': './check-mill.cjs',
            '--hud': './check-hud.cjs',
            '--fork-cycle': './check-pass-cycle.cjs',
            '--juma-cycle': './check-pass-cycle.cjs',
            '--twin-cycle': './check-pass-cycle.cjs',
            '--loop-cycle': './check-pass-cycle.cjs',
            '--ridge-cycle': './check-pass-cycle.cjs',
            '--pass-cycle': './check-pass-cycle.cjs',
            '--pass': './check-pass.cjs',
            '--lin': './check-hero-motion.cjs',
            '--qin': './check-hero-motion.cjs',
            '--shi': './check-hero-motion.cjs',
            '--hua': './check-hero-motion.cjs',
            '--li': './check-hero-motion.cjs',
            '--wu': './check-hero-motion.cjs',
            '--swing': './check-swing.cjs',
            '--lu': './check-lu.cjs',
            '--art': './check-art.cjs',
            '--formation': './check-formation.cjs',
            '--training-ui': './check-training-ui.cjs',
            '--village': './check-village.cjs',
            '--juyitang': './check-juyitang.cjs',
            '--summon': './check-summon.cjs',
            '--heroes': './check-heroes.cjs',
            '--bond-book': './check-bond-book.cjs',
            '--bond-retry': './check-bond-retry.cjs',
            '--escort': './check-escort.cjs',
            '--home': './check-home.cjs',
            '--perf': './check-perf.cjs',
            '--shock': './check-shock.cjs',
            '--armory': './check-armory.cjs',
            '--challenge': './check-challenge.cjs',
            '--long': './check-long.cjs',
            '--endless': './check-endless.cjs',
            '--siege': './check-siege.cjs',
            '--tang': './check-tang.cjs',
            '--blade': './check-blade.cjs',
            '--archer': './check-archer.cjs',
            '--advisers': './check-advisers.cjs',
            '--burst': './check-burst.cjs',
            '--rally': './check-rally.cjs',
            '--mud': './check-twin.cjs',
            '--loop': './check-twin.cjs',
            '--fork': './check-twin.cjs',
            '--twin': './check-twin.cjs',
            '--chapter': './check-zigzag.cjs',
            '--zigzag': './check-zigzag.cjs',
            '--hunt': './check-hunt.cjs',
            '--haste': './check-haste.cjs',
            '--bonds': './check-bonds.cjs',
            '--qin-ming': './check-qin.cjs',
            '--lineup': './check-lineup.cjs',
            '--fourth': './check-expansion.cjs',
            '--levels': './check-levels.cjs',
            '--sixth': './check-expansion.cjs',
            '--fifth': './check-expansion.cjs',
            '--growth': './check-growth.cjs',
            '--legacy': './check-growth.cjs',
            '--difficulty': './check-difficulty.cjs',
            '--campaign': './check-campaign.cjs',
            '--training': './check-training.cjs',
            '--guide': './check-guide.cjs',
            '--quests': './check-quests.cjs',
        };
        const selected = Object.keys(checks).find((flag) => process.argv.includes(flag));
        if (selected && process.argv.length !== 3) throw Error('Run ' + selected + ' on its own');
        if (ridge && manor) throw Error('Select one of --ridge or --manor');
        const stage = manor ? 2 : ridge ? 1 : 0;
        const levelId = rules.campaign[stage];
        if (stage) {
            // Only seed the isolated browser context. The real menu still enforces the unlock.
            await page.addInitScript(
                (unlocked) => {
                    if (!localStorage.getItem('ls.progress.5'))
                        localStorage.setItem(
                            'ls.progress.5',
                            JSON.stringify({
                                version: 5,
                                quests: {},
                                training: {},
                                silver: 0,
                                hall: 0,
                                treasury: 0,
                                cleared: unlocked.length - 1,
                                sound: false,
                                guided: true,
                                unlocked,
                            }),
                        );
                },
                rules.campaign.slice(0, stage + 1),
            );
        }
        const { map, ids, post: lookup } = previewLayout(rules, levelId);
        const mapFiles = (m) => [
            'maps/' + m.mapId + '.json',
            fieldFile(m),
            m.artRefs.gate + '.png',
            m.artRefs.slot + '.png',
        ];
        const required = mapFiles(map);
        const retry = process.argv.includes('--retry');
        const background = resourceName(fieldFile(map));
        const diagnostic = '关卡 ' + levelId + ' 地图 ' + map.mapId + ' · backgroundRef';
        let blocking = false;
        const later = rules.maps.flatMap(mapFiles).filter((file) => !required.includes(file));
        rules.enemies.forEach((enemy, i) => {
            if (!rules.stages[stage].waves.some((w) => w[i])) later.push(enemy.sprite + '.png');
        });
        let result = '';
        page.on('pageerror', (e) => {
            errors.push(e);
            console.error(e);
        });
        page.on('console', (m) => {
            const expected =
                blocking &&
                (m.text().includes(diagnostic) ||
                    m.text().includes(background) ||
                    m.location().url.includes(background));
            if (
                m.type() === 'error' &&
                !expected &&
                // Chromium can send non-cancelable CDP events. Retain the engine diagnostic.
                // The HUD check verifies delivery, page position and game state directly.
                !(
                    selected === '--hud' &&
                    /^Ignored attempt to cancel a touch(cancel|move) event with cancelable=false,/.test(
                        m.text(),
                    )
                ) &&
                !m.text().startsWith('Ignored attempt to cancel a touchstart event with cancelable=false,')
            )
                errors.push(new Error(m.text()));
            if (m.text().includes('本局统计')) result = m.text();
            if (m.type() !== 'debug') console.log(m.text().slice(0, 600));
        });
        page.on('response', (r) => {
            if (r.status() >= 400) console.warn('HTTP', r.status(), r.url());
        });
        await page.goto('http://127.0.0.1:' + server.address().port);
        if (selected) {
            const run = require(checks[selected]);
            await run(page);
            await page.close();
            if (errors.length) throw errors[0];
            return;
        }
        const wait = (ms) => page.waitForTimeout(ms);
        const shot = async (name) => {
            await wait(400);
            await page.screenshot({
                path: 'logs/' + (manor ? 'manor-' : ridge ? 'ridge-' : '') + name + '.png',
            });
        };
        const tap = async (x, y) => {
            await page.touchscreen.tap(x, y);
            await wait(180);
        };
        await wait(2400);
        await shot('home');
        if (process.argv.includes('--m0') && !stage) {
            await tap(59, 94);
            await page.reload();
            await wait(2400);
            await shot('m0-muted');
            await tap(59, 94);
            if (
                (await page.evaluate(() => JSON.parse(localStorage.getItem('ls.progress.5'))?.sound)) !== true
            )
                throw Error('Sound setting did not survive reload');
            console.log('sound off, reload and toggle on passed');
        }
        await tap(325, 94);
        await shot('heroes');
        await tap(195, 672);
        await tap(195, 661);
        const select = (index) => {
            const [x, y] = levelPoint(index);
            return tap((x * 390) / 720, 422 + ((y - 640) * 390) / 720);
        };
        if (stage) await select(stage);
        await shot('select');
        if (battlefieldRequested) throw Error('Menu requested battlefields bundle');
        for (const file of required)
            if (requested(file)) throw Error('Menu requested battle resource ' + file);
        if (retry) {
            // Fail the real image request only in this temporary browser context.
            blocking = true;
            const pattern = '**/' + background + '*';
            await page.route(pattern, (route) => route.fulfill({ status: 503, body: '' }));
            const failed = page.waitForEvent('console', {
                predicate: (msg) => msg.text().includes(diagnostic),
                timeout: 15000,
            });
            await tap(195, 601);
            await failed;
            await shot('load-error');
            await page.unroute(pattern);
            blocking = false;
        }
        await page.evaluate(() => {
            window.previousNow = Date.now;
            Date.now = () => 17;
        });
        await tap(195, retry ? 436 : 601);
        await wait(400);
        await page.evaluate(() => {
            Date.now = window.previousNow;
        });
        await shot('guide-start');
        await tap(107, 815);
        await shot('guide-place');
        for (let i = 1; i < 5; i++) await tap(107, 815);
        await shot('ready');
        const cdp = await page.context().newCDPSession(page);
        const touch = (type, x, y) =>
            cdp.send('Input.dispatchTouchEvent', {
                type,
                touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
            });
        const [spear, axe, wu, archer, next] = ridge
            ? ['east-watch', 'bend', 'west-turn', 'east-ledge']
            : ids;
        const checkOpening = async () => {
            for (const file of required)
                if (!requested(file)) throw Error('Missing first battle request ' + file);
            for (const file of later)
                if (requested(file)) throw Error('Unexpected later battle request ' + file);
            console.log('Battle resources', required, 'deferred', later);
            const run = await page.evaluate(() => JSON.parse(localStorage.getItem('ls.trials.1'))?.[0]);
            if (
                run?.levelId !== levelId ||
                run.stage !== stage + 1 ||
                run.mapId !== map.mapId ||
                run.seed !== 17 ||
                run.recruits < 5 ||
                run.mergeAt?.action !== 8 ||
                run.mergeAt.seconds > run.preparation
            )
                throw Error('Opening drag and merge failed ' + JSON.stringify(run));
            console.log('Opening verified', levelId, map.mapId, spear, run.mergeAt);
        };
        const point = ({ x, y, radius }, top = 0, bottom = 0, dx = 0, dy = 0) => {
            const { width, height } = page.viewportSize();
            const ui = Math.min(width / 720, (height - top - bottom) / 1280);
            const k = ui * Math.min(720 / map.size.width, 704 / map.size.height);
            return [
                width / 2 + k * (x + dx * radius - map.size.width / 2),
                (height + top - bottom) / 2 - ui * 104 + k * (y + dy * radius - map.size.height / 2),
            ];
        };
        const post = (id, ...offset) => point(lookup(id), ...offset);
        const place = async (i) => tap(...post(i));
        if (manor) {
            if (ids.length !== 13 || !map.path.loop) throw Error('Unexpected manor layout');
            await shot('loop');
        }
        await touch('touchStart', 50, 670);
        await touch('touchMove', ...post(spear));
        await wait(180);
        await shot('drag');
        await touch('touchEnd');
        await tap(122, 670);
        await place(axe);
        // Aim at the nameplate corner, outside the base circle.
        await touch('touchStart', 268, 670);
        await touch('touchMove', ...post(spear, 0, 0, 0.85, 0.8));
        await shot('merge-edge');
        await touch('touchEnd');
        await shot('merge');
        await tap(195, 670);
        await place(wu);
        await tap(340, 670);
        await place(archer);
        if (ridge) {
            await place(archer);
            await shot('archer');
            await place(archer);
            await place(axe);
            await shot('bend');
            await place(axe);
            await shot('formation');
        }
        if (process.argv.includes('--range')) {
            for (const [i, hero] of [
                [archer, 'archer'],
                [spear, 'spear'],
                [axe, 'axe'],
                [wu, 'wu'],
            ]) {
                await place(i);
                await shot('range-' + hero);
                await place(i);
            }
            await touch('touchStart', ...post(archer));
            await touch('touchMove', ...post(spear));
            await shot('range-swap');
            await touch('touchEnd');
            // Compare both ranges from the same post, at the same viewport scale.
            await place(archer);
            await shot('range-spear-after-swap');
            await place(archer);
            await page.evaluate(() => {
                window.wx = {
                    getWindowInfo: () => ({ windowHeight: 874, safeArea: { top: 62, bottom: 840 } }),
                    getMenuButtonBoundingClientRect: () => ({ bottom: 92 }),
                };
            });
            await page.setViewportSize({ width: 402, height: 874 });
            await wait(400);
            await tap(...post(archer, 96, 34));
            await shot('range-insets');
            await page.evaluate(() => {
                delete window.wx;
            });
            for (const [width, height, name] of [
                [320, 640, 'narrow'],
                [390, 930, 'tall'],
                [375, 667, 'short'],
            ]) {
                await page.setViewportSize({ width, height });
                await wait(400);
                await place(spear);
                await shot('range-' + name);
            }
            await tap(335, 17);
            await tap(187, 450);
            if (stage) {
                await checkOpening();
                if (errors.length) throw errors[0];
                return;
            }
            await tap(187, 564);
            await page.evaluate(() => {
                window.previousNow = Date.now;
                Date.now = () => 12;
            });
            await tap(187, 505);
            await wait(400);
            await page.evaluate(() => {
                Date.now = window.previousNow;
            });
            for (let i = 0; i < 3; i++) await tap(102, 632);
            await tap(187, 538);
            await place(axe);
            await place(axe);
            await shot('range-lu');
            await place(axe);
            await tap(283, 632);
            await place(axe);
            await wait(7300);
            await shot('range-shock-live');
            await place(axe);
            await tap(48, 538);
            await place(next);
            await place(next);
            await shot('range-spear-live');
            await checkOpening();
            if (errors.length) throw errors[0];
            return;
        }
        await tap(294, 815);
        await wait(1400);
        const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('ls.progress.5')));
        if (!(await progress())?.guided) throw Error('Missing first battle progress');
        await shot('battle');
        await tap(348, 18);
        await shot('pause');
        await tap(195, 470);
        await wait(500);
        await shot('resume');
        if (stage && process.argv.includes('--full')) {
            const start = Date.now();
            const at = (sec) => wait(Math.max(0, sec * 1000 - Date.now() + start));
            const reinforce = async (times, posts) => {
                for (const [i, sec] of times.entries()) {
                    await at(sec);
                    await tap(107, 815);
                    await tap(50, 670);
                    await place(posts[i]);
                }
            };
            // Leave a buffer on both sides of the modal choice after wave two.
            if (manor) await reinforce([10, 17, 24, 30], ids.slice(4, 8));
            else
                await reinforce(
                    [8, 17, 23, 32, 39],
                    ['east-turn', 'west-ledge', 'gate-watch', 'east-pine', 'east-slope'],
                );
            await at(manor ? 43 : 56);
            await shot('choice1');
            await tap(195, 373);
            if (manor) await reinforce([51, 56, 61, 66, 71], ids.slice(8));
            else await reinforce([60, 67, 74, 81], ['east-rock', 'west-rock', 'west-slope', 'west-pine']);
            await at(manor ? 90 : 114);
            await shot('choice2');
            await tap(195, 373);
            await shot('elite-forecast');
            await at(manor ? 208 : 188);
            await shot('boss');
            if (!result)
                await page.waitForEvent('console', {
                    predicate: (m) => m.text().includes('本局统计'),
                    timeout: 45000,
                });
            await shot('settlement');
            await checkOpening();
            const run = await page.evaluate(() => JSON.parse(localStorage.getItem('ls.trials.1'))[0]);
            if (
                run.result !== 'win' ||
                run.leaks.length !== rules.stages[stage].waves.length ||
                run.leaks.some(Boolean) ||
                run.recruits !== 14 ||
                run.buffIds.length !== 2 ||
                (await progress()).cleared !== stage + 1 ||
                !(await progress()).unlocked.includes(rules.campaign[stage + 1])
            )
                throw Error('Unexpected battle ' + JSON.stringify(run));
            if (manor) {
                await tap(195, 556); // Retry after the last wave, then leave the empty battlefield.
                await shot('retry');
                const leave = async () => {
                    await tap(348, 18);
                    await tap(195, 544);
                    await wait(650);
                };
                await leave();
                await tap(195, 661);
                await select(0);
                await tap(195, 601);
                await wait(600);
                await shot('first');
                const first = previewLayout(rules, rules.campaign[0]);
                for (const p of [first.post('post-4'), first.post('post-13')]) {
                    await tap(107, 815);
                    await tap(50, 670);
                    await tap(...point(first.post(p.slotId)));
                }
                await shot('restored');
                await tap(294, 815);
                await wait(1200);
                await leave();
                const history = await page.evaluate(() => JSON.parse(localStorage.getItem('ls.trials.1')));
                const [win, replay, back] = history;
                if (
                    history.length !== 3 ||
                    win.retryReason !== '通关重玩' ||
                    replay.levelId !== levelId ||
                    replay.recruits ||
                    replay.elapsed ||
                    replay.buffIds.length ||
                    back.levelId !== rules.campaign[0] ||
                    back.recruits !== 2 ||
                    !back.elapsed ||
                    (await progress()).cleared !== 3
                )
                    throw Error('Unexpected replay or return ' + JSON.stringify(history));
                console.log(
                    'Retry and return verified',
                    history.map((r) => [r.levelId, r.recruits, r.elapsed]),
                );
            } else {
                await tap(195, 499);
                await shot('unlock');
            }
        } else if (process.argv.includes('--full')) {
            const start = Date.now();
            const at = async (sec) => wait(Math.max(0, sec * 1000 - Date.now() + start));
            let cursor = 4;
            const reinforce = async (schedule) => {
                for (const sec of schedule) {
                    if (cursor >= ids.length) break;
                    const i = ids[cursor++];
                    await at(sec);
                    await tap(107, 815);
                    await tap(50, 670);
                    await place(i);
                }
            };
            await reinforce([14, 27, 35, 52, 60, 68]);
            await at(81);
            await shot('choice1');
            await tap(195, 373);
            await reinforce([84, 94, 103, 109, 119]);
            await at(162);
            await shot('choice2');
            await tap(195, 373);
            await shot('forecast');
            await at(184);
            await shot('boss');
            await at(206);
            await shot('settlement');
            if (!result.includes('"result":"win"')) throw Error('Missing victory');
            await tap(195, 499);
            await shot('unlock');
            await page.reload();
            await wait(2400);
            const saved = await progress();
            if (saved?.cleared !== 1 || !saved.guided) throw Error('Missing saved unlock or guide status');
            const history = await page.evaluate(() => JSON.parse(localStorage.getItem('ls.trials.1')));
            const run = history?.[0];
            if (
                history?.length !== 1 ||
                run?.result !== 'win' ||
                run.seed !== 17 ||
                !(run.total >= run.preparation + run.elapsed - 0.1 && run.preparation > 0) ||
                !(run.pairAt?.action < run.mergeAt?.action && run.mergeAt.seconds <= run.preparation)
            )
                throw Error('Unexpected first battle record ' + JSON.stringify(run));
            await checkOpening();
            await shot('saved');
            await tap(195, 661);
            await shot('reopen');
            await tap(195, 601);
        }
        await page.setViewportSize({ width: 375, height: 667 });
        await wait(400);
        await shot('short');
        if (!process.argv.includes('--full')) {
            await tap(335, 17);
            await tap(187, 450);
            await checkOpening();
        }
        if (errors.length) throw errors[0];
    } catch (e) {
        console.error(e);
        process.exitCode = 1;
    } finally {
        if (browser) await browser.close();
        server.close();
        server.closeAllConnections();
    }
});
