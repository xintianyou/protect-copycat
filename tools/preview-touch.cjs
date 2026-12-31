const assert = require('node:assert/strict');

module.exports = async function previewTouch(page, prefix, fast = false) {
    const cdp = await page.context().newCDPSession(page);
    const shot = (name) => page.screenshot({ path: 'logs/' + prefix + '-' + name + '.png' });
    const waitPage = async (name) => {
        await page.waitForFunction((name) => window.entry()?.page === name, name, { timeout: 15000 });
    };
    const boot = async (expected = 'home') => {
        await page.waitForFunction(() => window.System && window.CocosEngine);
        await page.evaluate(async (accelerate) => {
            const { director, game } = await System.import('cc');
            window.entry = () => director.getScene()?.getComponentInChildren('Entry');
            if (!accelerate) return;
            // Accelerate the preview clock only. Keep Creator's normal scene loading,
            // rendering, input and Battle's fixed 30 Hz simulation.
            const dt = game._calculateDT.bind(game);
            game._calculateDT = (fixed) => {
                const real = dt(fixed);
                const b = window.entry()?.session?.battle;
                return b?.active && b.mode !== 'ready' ? 0.2 : real;
            };
        }, fast);
        await waitPage(expected);
    };
    const profile = () => page.evaluate(() => window.entry().profile);
    const history = () => page.evaluate(() => JSON.parse(localStorage.getItem('ls.trials.1') || '[]'));
    const checkSave = async (expected) => {
        assert.deepEqual(await profile(), expected);
        // The two v5 wallets stay readable by the six-stage client. Later clears have separate copies.
        const base = {
            ...expected,
            cleared: Math.min(6, expected.cleared),
            unlocked: expected.unlocked.slice(0, 6),
        };
        for (const suffix of ['', '.backup']) {
            const stored = (key) =>
                page.evaluate((k) => JSON.parse(localStorage.getItem(k)), 'ls.progress.5' + key + suffix);
            assert.deepEqual(await stored(''), base);
            if (expected.cleared > 6)
                assert.deepEqual(await stored('.chapters'), expected.unlocked.slice(0, expected.cleared));
        }
    };
    const labels = () =>
        page.evaluate(() =>
            window
                .entry()
                .p.pool.filter((i) => i.node.active && i.label)
                .map((i) => i.label.string)
                .join(' '),
        );
    const nextFrame = () =>
        page.evaluate(
            () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
    const tap = async (x, y) => {
        await page.touchscreen.tap(...screen(x, y));
        await nextFrame();
    };
    let top = 0,
        bottom = 0;
    function screen(x, y) {
        const { width, height } = page.viewportSize();
        const scale = Math.min(width / 720, (height - top - bottom) / 1280);
        const extra = ((height - top - bottom) / scale - 1280) / 2;
        if (y === 1214 || y === 1170) y += extra + Math.min(12, extra);
        else if (y === 1033) y += extra * 0.46;
        else if ((x === 514 || x === 643) && (y === 32 || y === 37)) y = 32 - extra;
        return [width / 2 + (x - 360) * scale, (height + top - bottom) / 2 + (y - 640) * scale];
    }
    const touch = (type, point) =>
        cdp.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: point ? [{ x: point[0], y: point[1] }] : [],
        });
    const drag = async (from, to, preview) => {
        await touch('touchStart', from);
        await touch('touchMove', to);
        if (preview) await preview((point) => touch('touchMove', point));
        await touch('touchEnd');
        await nextFrame();
    };
    const deploy = async (plan, id) => {
        const { size } = plan.map,
            pos = plan.post(id);
        const k = Math.min(720 / size.width, 704 / size.height);
        await tap(196, 1214);
        await drag(
            screen(92, 1033),
            screen(360 + (pos.x - size.width / 2) * k, 536 + (pos.y - size.height / 2) * k),
        );
    };
    const resize = async (width, height, safe = false) => {
        // The 8-unit margin is in Creator's visible coordinates (720 wide on these screens).
        top = safe ? 92 + (8 * width) / 720 : 0;
        bottom = safe ? 34 : 0;
        await page.evaluate((safe) => {
            if (safe)
                window.wx = {
                    getWindowInfo: () => ({ windowHeight: 874, safeArea: { top: 62, bottom: 840 } }),
                    getMenuButtonBoundingClientRect: () => ({ bottom: 92 }),
                };
            else delete window.wx;
        }, safe);
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(450);
    };
    const start = async (y, seed = 1, x = 360) => {
        await page.evaluate((value) => {
            window.realNow = Date.now;
            Date.now = () => value;
        }, seed);
        await tap(x, y);
        await waitPage('battle');
        await page.evaluate(() => {
            Date.now = window.realNow;
        });
        assert.deepEqual(
            await page.evaluate(() => {
                const a = window.entry(),
                    b = a.b;
                return [
                    a.trial.seed,
                    b.mode,
                    b.recruits,
                    b.elapsed,
                    b.buffs.length,
                    b.c.bonds.some((bond) => b.hasBond(bond.id)),
                    b.slots.some(Boolean),
                ];
            }),
            [seed, 'ready', 0, 0, 0, false, false],
        );
    };
    return {
        shot,
        waitPage,
        boot,
        profile,
        history,
        checkSave,
        labels,
        tap,
        screen,
        drag,
        deploy,
        resize,
        start,
    };
};
