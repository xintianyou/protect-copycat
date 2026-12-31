const assert = require('node:assert/strict');
const { campaignPlan, levelPoint } = require('../tests/fixtures.cjs');
module.exports = async (page) => {
    const { boot, resize, tap, waitPage, start, deploy, labels, drag, screen } =
        await require('./preview-touch.cjs')(page, 'bond-book');
    const plan = campaignPlan(0);
    for (const [w, h] of [
        [320, 568],
        [402, 874],
    ]) {
        const shot = (name) => page.screenshot({ path: 'docs/bond/01-3/' + w + '-' + name + '.png' });
        const check = async (re) => assert.match(await labels(), re);
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await boot();
        await resize(w, h);
        const shift = await page.evaluate(() => window.entry().homeShift);
        await tap(496, 1155 + shift);
        await waitPage('heroes');
        await shot('hall');
        await tap(548, 184);
        await check(/羁绊图鉴.*少华旧交 未招募.*五虎骁将 未招募/);
        await shot('book');
        await tap(360, 1102);
        await tap(360, 287);
        await check(/上阵羁绊.*武松.*李逵.*史进 · 攻速/);
        await shot('detail');
        await tap(360, 1096);
        await tap(360, 1102);
        await waitPage('home');
        await tap(360, 1018 + shift);
        await waitPage('levels');
        await tap(...levelPoint(0));
        await start(970, 1975);
        const pause = () => tap(643, 32);
        const resume = () => tap(360, 742);
        await pause();
        await check(/羁绊 0\/6.*未上阵/);
        await shot('empty');
        await resume();
        await deploy(plan, 'post-4');
        await deploy(plan, 'post-14');
        await check(/点「迎敌」.*羁绊激活 · 鲁武羁绊/);
        await shot('activate');
        await pause();
        await check(/鲁智深与武松.*已激活.*差一人.*1–3/);
        await shot('active');
        await drag(screen(360, 650), screen(360, 465));
        await check(/未上阵.*史进与鲁智深.*未招募.*秦明与林冲.*未招募.*4–6/);
        await shot('missing');
        await drag(screen(360, 490), screen(360, 742));
        await check(/1–3.*继续守寨/);
        await resume();
        await tap(544, 1214);
        await check(/战况 · 羁绊 1\/6/);
        await shot('fight');
        console.log(
            w,
            h,
            'book, detail, recruitment, activation, priorities, swipe both ways, resume and fight passed',
        );
    }
};
