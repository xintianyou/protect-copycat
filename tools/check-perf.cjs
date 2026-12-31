const fs = require('node:fs'),
    os = require('node:os'),
    assert = require('node:assert/strict');
const { initialProgress } = require('../temp/test/Progress.js');
const { rules } = require('../tests/fixtures.cjs');
const { postOrder } = require('./compare-balance.cjs');
const { Battle } = require('../temp/test/Battle.js');
function bytes(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).reduce((sum, f) => {
        const path = dir + '/' + f.name;
        return sum + (f.isDirectory() ? bytes(path) : fs.statSync(path).size);
    }, 0);
}
module.exports = async function (page) {
    const wx = 'build/wechatgame-m5',
        manifest = JSON.parse(fs.readFileSync(wx + '/game.json'));
    assert.equal((manifest.subpackages ?? manifest.subPackages ?? []).length, 0);
    const cdp = await page.context().newCDPSession(page);
    const { boot, tap, start, waitPage } = await require('./preview-touch.cjs')(page, 'eng-01');
    const report = {
        cpu: os.cpus()[0].model,
        os: os.version(),
        chrome: page.context().browser().version(),
        viewport: page.viewportSize(),
        mainTreeBytes: bytes(wx),
        subpackages: [],
        loads: [],
    };
    await boot();
    await page.evaluate((p) => localStorage.setItem('ls.progress.5', JSON.stringify(p)), {
        ...initialProgress(rules.campaign),
        guided: true,
        sound: false,
        mergeGuide: 'merged',
    });
    for (let i = 0; i < 3; i++) {
        await cdp.send('Network.clearBrowserCache');
        const pair = {};
        for (const key of ['cold', 'warm']) {
            await page.goto(page.url());
            await boot();
            pair[key] = await page.evaluate(() => ({
                ms: Math.round(performance.now()),
                resourceBytes: performance
                    .getEntriesByType('resource')
                    .reduce((sum, r) => sum + r.transferSize, 0),
            }));
        }
        report.loads.push(pair);
    }
    await tap(360, 1082);
    await waitPage('levels');
    const t = Date.now();
    await start(970, 17);
    report.firstBattleMs = Date.now() - t;
    const order = postOrder(new Battle(rules, 0, 0, Math.random, true).fieldMap, false);
    report.run = await page.evaluate(async (order) => {
        const a = window.entry(),
            b = a.b,
            tick = b.tick.bind(b);
        function fill() {
            while (b.active && !b.blocked) {
                b.recruit();
                const indices = b.slots.map((_, i) => i);
                while (b.active) {
                    const from = indices.find((i) => i >= b.field && b.slots[i]);
                    if (from == null) break;
                    const empty = order.find((i) => !b.slots[i]);
                    if (empty != null) {
                        b.move(from, empty);
                        continue;
                    }
                    const target = order.find((i) => indices.some((j) => b.result(j, i) === 'merge'));
                    if (target == null) break;
                    b.move(
                        indices.find((j) => b.result(j, target) === 'merge'),
                        target,
                    );
                }
            }
        }

        fill();
        b.start();
        const heap = () => performance.memory.usedJSHeapSize;
        const fps = [];
        let begin,
            frames = 0,
            peak = heap(),
            renders = 0,
            updates = 0,
            renderMs = 0,
            benchmark;
        const render = a.render.bind(a);
        a.render = () => {
            if (b.wave !== 3 || b.mode !== 'fight') return render();
            const t = performance.now();
            render();
            renderMs += performance.now() - t;
            renders++;
        };
        b.tick = (dt) => {
            peak = Math.max(peak, heap());
            for (let j = 0; j < 48 && b.active; j++) {
                const real = b.wave === 3 && b.mode === 'fight';
                if (real) {
                    const now = performance.now();
                    begin ??= now;
                    if (now - begin >= 1000) {
                        fps.push((frames * 1000) / (now - begin));
                        frames = 0;
                        begin = now;
                    }
                    frames++;
                    updates++;
                }
                tick(real ? dt : 1 / 30);
                fill();
                if (b.mode === 'choice') b.choose(b.options[0]);
                if (real) break;
            }
        };
        const deadline = performance.now() + 120000;
        while (!b.over) {
            if (performance.now() > deadline) throw Error('First stage timed out');
            await new Promise(requestAnimationFrame);
            if (b.wave === 3 && b.mode === 'break' && !benchmark) {
                render();
                const proto = Object.getPrototypeOf(a.p.pool[0].node),
                    orig = proto.setPosition;
                let writes = 0;
                proto.setPosition = function (...args) {
                    writes++;
                    return orig.apply(this, args);
                };
                try {
                    render();
                } finally {
                    proto.setPosition = orig;
                }
                const ms = [];
                for (let i = 0; i < 7; i++) {
                    const t = performance.now();
                    for (let j = 0; j < 200; j++) render();
                    ms.push(performance.now() - t);
                }
                benchmark = { writes, ms };
                // A reused node must still follow the display list after displacement.
                const node = a.p.pool[0].node;
                const { x, y } = node.position;
                node.setPosition(x + 1, y - 1);
                render();
                if (node.position.x !== x || node.position.y !== y) throw Error('Stale pooled position');
            }
        }
        return {
            fps,
            updates,
            renders,
            renderMs,
            benchmark,
            peak,
            mode: b.mode,
            gate: b.gate,
            leaks: b.leaks,
            elapsed: b.elapsed,
        };
    }, order);
    assert.ok(report.run.fps.length >= 5 && report.run.benchmark);
    assert.equal(report.run.benchmark.writes, 0, 'Unexpected position writes on an identical frame');
    assert.equal(report.run.mode, 'win');
    assert.deepEqual(report.run.leaks, [0, 0, 0, 0, 0]);
    await tap(360, 984);
    await waitPage('home');
    await page.waitForTimeout(1000);
    report.returnHeap = await page.evaluate(() => performance.memory.usedJSHeapSize);
    fs.writeFileSync('logs/eng-01.json', JSON.stringify(report, null, 2) + '\n');
};
