const fs = require('node:fs');
const assert = require('node:assert/strict');
const { campaignPlan } = require('../tests/fixtures.cjs');

module.exports = async function (page) {
    const baseline = process.env.FIRST_BASELINE === '1';
    const { boot, resize, tap, shot, start, drag, screen, labels, deploy, waitPage, history } =
        await require('./preview-touch.cjs')(page, 'first');
    await boot();
    await resize(320, 568);
    const plan = campaignPlan(0);
    const point = (id) => {
        const p = plan.post(id),
            { size } = plan.map,
            k = Math.min(720 / size.width, 704 / size.height);
        return screen(360 + (p.x - size.width / 2) * k, 536 + (p.y - size.height / 2) * k);
    };
    const reserve = screen(92, 1033),
        front = point(plan.opening[0]);
    const frames = [],
        marks = [];
    let recording = !baseline;
    const begin = performance.now();
    const stamp = () => (performance.now() - begin) / 1000;
    async function capture() {
        fs.mkdirSync('logs/first-video', { recursive: true });
        while (recording) {
            const data = await page.screenshot({ type: 'jpeg', quality: 93 });
            const time = stamp(),
                file = frames.length + '.jpg';
            fs.writeFileSync('logs/first-video/' + file, data);
            frames.push({ time, file });
            await page.waitForTimeout(24);
        }
    }
    const movie = capture();
    async function mark(name) {
        const at = stamp();
        await shot(name);
        marks.push({ name, at });
        console.log(name, at.toFixed(2));
        await page.waitForTimeout(baseline ? 100 : 700);
    }
    await mark('home');
    await tap(360, 1082);
    await waitPage('levels');
    await mark('levels');
    await start(970, 1);
    await mark('guide');
    await tap(196, 1214);
    await mark('place');
    await drag(reserve, screen(360, 160), async () => {
        await mark('outside');
        if (!baseline) assert.match(await labels(), /松手取消/);
    });
    const slots = () => page.evaluate(() => window.entry().b.slots.map((u) => u && [u.kind, u.level]));
    assert.deepEqual((await slots())[15], [1, 1]);
    await drag(reserve, front);
    await tap(196, 1214);
    await mark('pair');
    const pair = await slots();
    await drag(front, reserve, async (move) => {
        await mark('reverse');
        if (!baseline) assert.match(await labels(), /合成后留在储备栏/);
        // Move the same finger off both targets before release.
        await move(screen(360, 160));
    });
    assert.deepEqual(await slots(), pair);
    await drag(reserve, front, async () => {
        await mark('target');
    });
    assert.deepEqual((await slots())[3], [1, 2]);
    await mark('merged');
    if (baseline) return;
    for (const id of plan.opening.slice(2)) {
        await deploy(plan, id);
        await page.waitForTimeout(420);
    }
    await mark('ready');
    await tap(544, 1214);
    for (const [i, posts] of plan.reinforcements.entries()) {
        await page.waitForFunction(() => ['choice', 'loss'].includes(window.entry().b.mode), null, {
            timeout: 150000,
        });
        await mark('choice' + i);
        await page.waitForTimeout(1200);
        await tap(360, 548);
        for (const id of posts) {
            await deploy(plan, id);
            await page.waitForTimeout(240);
        }
    }
    await page.waitForFunction(
        () => window.entry().b.mobs.some((e) => e.kind === 4) || window.entry().b.over,
        null,
        { timeout: 100000 },
    );
    await mark('boss');
    await page.waitForFunction(() => window.entry().b.over, null, { timeout: 100000 });
    await mark('result');
    await page.waitForTimeout(1800);
    recording = false;
    await movie;
    const seconds = stamp();
    const list = frames.map(
        ({ file, time }, i) =>
            'file ' +
            file +
            '\noption framerate 1000\nduration ' +
            ((frames[i + 1]?.time ?? seconds) - time).toFixed(6),
    );
    fs.writeFileSync(
        'logs/first-video/timeline.ffconcat',
        list.join('\n') + '\nfile ' + frames.at(-1).file + '\noption framerate 1000\n',
    );
    const runs = await history();
    fs.writeFileSync(
        'logs/first-run.json',
        JSON.stringify({ source: 'Chrome scripted', seconds, frames: frames.length, marks, runs }, null, 2),
    );
    assert.equal(runs.length, 1);
    assert.deepEqual(
        [runs[0].guideRun, runs[0].result, runs[0].kills, runs[0].mergeAt.action],
        ['first', 'win', 81, 4],
    );
    assert.equal(await page.evaluate(() => window.entry().flow.speed), 1);
};
