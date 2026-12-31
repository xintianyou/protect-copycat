const assert = require('node:assert/strict');
const { levelPoint } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, resize, tap, shot, labels, waitPage, start, screen, drag } =
        await require('./preview-touch.cjs')(page, 'hud');
    const cdp = await page.context().newCDPSession(page);
    async function touch(type, x, y) {
        const [sx, sy] = screen(x, y);
        await cdp.send('Input.dispatchTouchEvent', {
            type: 'touch' + type,
            touchPoints: type === 'End' || type === 'Cancel' ? [] : [{ x: sx, y: sy }],
        });
        await page.evaluate(
            () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
        );
    }
    const state = () =>
        page.evaluate(() => {
            const a = window.entry(),
                b = a.b;
            return [b.coins, b.recruits, b.mode, a.selected, a.flow.speed, b.paused];
        });
    for (const [w, h, safe] of [
        [320, 568, false],
        [402, 874, true],
    ]) {
        // Boot at the phone's own size before Creator installs browser touch listeners.
        if (!safe) await page.setViewportSize({ width: w, height: h });
        await page.reload();
        await boot();
        await resize(w, h, safe);
        await tap(360, 1018);
        await waitPage('levels');
        await tap(...levelPoint(0));
        await start(970, 50);
        const modern = await page.evaluate(() => !!window.entry().p.frames['hud-coin']);
        assert.ok(modern);
        await page.waitForTimeout(400);
        const snap = (name) => shot(w + '-' + name);
        const bounds = await page.evaluate(() => {
            const a = window.entry();
            return a.hits
                .filter((h) => h.hud)
                .map(({ x, y, w, h }) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2]);
        });
        const guide = await page.evaluate(() => window.entry().guiding);
        assert.equal(bounds.length, guide ? 5 : 4);
        const skip = bounds.filter(([x, y]) => x === 551 && y === 892.5);
        assert.deepEqual(skip, guide ? [[551, 892.5, 679, 941.5]] : []);
        for (const [l, t, r, b] of bounds) {
            const [x0, y0] = screen(l, t),
                [x1, y1] = screen(r, b);
            assert.ok(x0 >= 0 && x1 <= w && y0 >= (safe ? 92 : 0) && y1 <= h - (safe ? 34 : 0));
        }
        assert.match(await labels(), /吴用随行.*击杀铜钱 \+15%.*召唤  ·  100 铜钱/);
        await snap('ready');
        await touch('Start', 350, 1214);
        const isDown = () => page.evaluate(() => window.entry().touch.pressed(196, window.entry().actionY));
        assert.ok(await isDown());
        await snap('pressed');
        const scroll = () => page.evaluate(() => [scrollX, scrollY]);
        const origin = await scroll();
        await page.evaluate(() => {
            window.hudEvents = [];
            const canvas = document.getElementById('GameCanvas');
            for (const type of ['touchmove', 'touchcancel'])
                canvas.addEventListener(
                    type,
                    (e) => {
                        window.hudEvents.push([type, e.cancelable, window.scrollX, window.scrollY]);
                    },
                    { capture: true, passive: true },
                );
        });
        await touch('Cancel', 350, 1214);
        assert.equal(await isDown(), false);
        // Send the next swipe without a screenshot delay between start and move.
        await drag(screen(196, 1214), screen(380, 1214), async () => {
            await page.waitForFunction(
                () => !window.entry().touch.pressed(196, window.entry().actionY),
                null,
                {
                    timeout: 2000,
                },
            );
        });
        assert.equal(await isDown(), false);

        assert.equal((await state())[1], 0);
        await tap(36, 1170);
        assert.equal((await state())[1], 1);
        await tap(92, 1033);
        assert.equal((await state())[3], 15);
        await snap('selected');
        await touch('Start', 92, 1033);
        await touch('Move', 460, 720);
        assert.ok(await page.evaluate(() => !!window.entry().drag));
        const beforeCancel = await state();
        await touch('Cancel', 460, 720);
        assert.deepEqual((await state()).slice(0, 3), beforeCancel.slice(0, 3));
        assert.equal(await page.evaluate(() => !!window.entry().drag), false);
        assert.equal((await state())[3], -1);
        assert.deepEqual(await scroll(), origin);
        const events = await page.evaluate(() => window.hudEvents);
        assert.ok(events.filter(([type]) => type === 'touchmove').length >= 2);
        assert.equal(events.filter(([type]) => type === 'touchcancel').length, 2);
        assert.ok(events.every(([, , x, y]) => x === origin[0] && y === origin[1]));
        console.log('gesture events', events);
        const pos = await page.evaluate(() => window.entry().slot(13));
        await drag(screen(92, 1033), screen(pos.x, pos.y));
        assert.equal(await page.evaluate(() => window.entry().b.slots[13]?.kind), 1);
        await tap(196, 1214);
        await snap('placed');
        await touch('Start', 544, 1214);
        await snap('start-down');
        await touch('Cancel', 544, 1214);
        assert.equal((await state())[2], 'ready');
        for (let i = 0; i < 3; i++) await tap(196, 1214);
        assert.deepEqual((await state()).slice(0, 2), [0, 5]);
        await tap(196, 1214);
        assert.deepEqual((await state()).slice(0, 2), [0, 5]);
        assert.match(await labels(), /铜钱不足，还差 100 铜钱/);
        await snap('poor');
        await tap(544, 1214);
        await tap(514, 32);
        await tap(514, 32);
        assert.deepEqual((await state()).slice(2), ['fight', -1, 3, false]);
        await snap('speed');
        await tap(643, 32);
        assert.equal((await state())[5], true);
        await snap('pause');
        await tap(360, 742);
        assert.equal((await state())[5], false);
        for (const [wave, options] of [
            [1, [3, 6, 5]],
            [3, [7, 1, 0]],
        ]) {
            await page.evaluate(
                ({ wave, options }) => {
                    const a = window.entry(),
                        b = a.b;
                    b.wave = wave;
                    b.mode = 'choice';
                    b.options = options;
                    a.render();
                },
                { wave, options },
            );
            await page.waitForTimeout(250);
            if (wave === 3) assert.match(await labels(), /击杀铜钱增加 25%/);
            await snap('choice-' + wave);
            await tap(360, wave === 1 ? 721 : 894);
            assert.equal(await page.evaluate(() => window.entry().b.buffs.at(-1)), wave === 1 ? 6 : 0);
        }
        console.log(w, h, { safe, modern }, await state());
    }
};
