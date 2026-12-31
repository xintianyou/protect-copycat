const assert = require('node:assert/strict');
module.exports = async function (page) {
    const { boot, resize, tap, shot, waitPage, start, screen, drag } = await require('./preview-touch.cjs')(
        page,
        'layout',
    );
    await boot();
    await resize(402, 874, true);
    await shot('home');
    await tap(65, 469);
    await waitPage('event');
    await shot('event');
    await tap(360, 954);
    await waitPage('home');
    await tap(113, 913);
    await waitPage('village');
    await shot('village');
    await tap(360, 1080);
    await waitPage('home');
    await tap(360, 970);
    await waitPage('levels');
    await shot('levels');
    await start(970, 1);
    await tap(615, 917);
    await shot('battle');
    const hud = await page.evaluate(() => {
        const a = window.entry();
        return a.hits.filter((h) => h.hud).map(({ x, y, w, h }) => ({ x, y, w, h }));
    });
    console.log('bounds', JSON.stringify(hud));
    if (process.env.LAYOUT_BEFORE) return;
    const [upper, lower] = await page.evaluate(() => {
        const a = window.entry(),
            hits = a.hits.filter((h) => h.hud);
        const pixel = (y) => 874 - ((a.offset.y - y * a.scale) * 402) / (a.scale * 720);
        return [
            pixel(Math.min(...hits.map((h) => h.y - h.h / 2))),
            874 - pixel(Math.max(...hits.map((h) => h.y + h.h / 2))),
        ];
    });
    console.log({ upper, lower });
    assert.ok(upper >= 92 && upper < 102 && lower >= 34 && lower < 40);
    await tap(196, 1214);
    const post = await page.evaluate(() => window.entry().slot(3));
    await drag(screen(92, 1033), screen(post.x, post.y));
    assert.equal(await page.evaluate(() => window.entry().b.slots[3]?.kind), 1);
    await tap(544, 1214);
    await tap(514, 32);
    await tap(643, 32);
    assert.deepEqual(await page.evaluate(() => [window.entry().b.paused, window.entry().flow.speed]), [
        true,
        2,
    ]);
    await tap(360, 742);
    await shot('fight');
};
