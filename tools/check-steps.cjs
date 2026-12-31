const assert = require('node:assert/strict');
const fs = require('node:fs');
module.exports = async function (page) {
    const old = process.env.STEPS_BEFORE === '1';
    const { boot, resize, tap, start, waitPage, shot, labels, profile, drag, screen } =
        await require('./preview-touch.cjs')(page, old ? 'step-old' : 'step-new');
    const frames = [];
    async function capture(ms) {
        const end = performance.now() + ms;
        while (performance.now() < end) {
            const data = await page.screenshot({ type: 'jpeg', quality: 94 });
            const file = 'steps-' + frames.length + '.jpg';
            frames.push({ file, time: performance.now() / 1000 });
            fs.writeFileSync('logs/' + file, data);
        }
    }
    async function mark(name, match) {
        await shot(name);
        console.log(name, await labels());
        if (!old) {
            assert.match(await labels(), match);
            await capture(1100);
        }
    }
    await boot();
    await resize(320, 568);
    await tap(360, 1082);
    await waitPage('levels');
    await start(970, 1);
    await mark('recruit', /先召唤/);
    await tap(196, 1214);
    await mark('pick', /把林冲拖到圆台.*先点好汉，再点圆台/);
    await tap(92, 1033);
    await mark('post', /点这个圆台，或把好汉拖过来/);
    const post = await page.evaluate(() => window.entry().slot(3));
    await tap(post.x, post.y);
    await mark('again', /试着凑一对/);
    await tap(196, 1214);
    await mark('pair', /合成林冲.*拖到一起或依次点选/);
    await tap(92, 1033);
    await mark('merge', /同名同级/);
    await tap(post.x, post.y);
    if (old) await page.waitForTimeout(1750);
    else await capture(1750);
    assert.equal((await profile()).mergeGuide, 'merged');
    await mark('start', /点「迎敌」/);
    await tap(544, 1214);
    await mark('fight', /自动攻击/);
    assert.doesNotMatch(await labels(), /跳过/);
    if (old) return;
    fs.writeFileSync(
        'logs/steps.ffconcat',
        frames
            .map(
                ({ time, file }, i) =>
                    'file ' +
                    file +
                    '\noption framerate 1000\nduration ' +
                    ((frames[i + 1]?.time ?? time + 0.08) - time).toFixed(6),
            )
            .join('\n') + '\n',
    );
    await page.reload();
    await boot();
    await tap(360, 1082);
    await waitPage('levels');
    await start(970, 1);
    assert.doesNotMatch(await labels(), /先召唤|跳过/);
    await resize(402, 874, true);
    const saved = await profile();
    await tap(643, 32);
    assert.match(await labels(), /重看引导/);
    await shot('replay');
    await tap(360, 947);
    assert.match(await labels(), /先召唤/);
    await shot('tall');
    await tap(196, 1214);
    await shot('drag-pick');
    const from = screen(92, 1033),
        to = screen(post.x, post.y);
    await drag(from, to);
    assert.equal(await page.evaluate(() => window.entry().b.slots[3]?.level), 1);
    await tap(196, 1214);
    assert.match(await labels(), /合成林冲.*拖到一起或依次点选/);
    await shot('drag-pair');
    await drag(from, to, async () => {
        await shot('drag-target');
    });
    assert.equal(await page.evaluate(() => window.entry().b.slots[3]?.level), 2);
    await page.waitForTimeout(1800);
    await tap(615, 917);
    assert.doesNotMatch(await labels(), /跳过/);
    assert.equal(await page.evaluate(() => window.entry().b.recruits), 2);
    assert.deepEqual(await profile(), saved);
};
