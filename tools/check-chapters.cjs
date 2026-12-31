const assert = require('node:assert/strict');
module.exports = async (page) => {
    const { boot, resize, labels, tap, waitPage, shot } = await require('./preview-touch.cjs')(
        page,
        'chapters',
    );
    await boot();
    await resize(320, 568);
    await tap(360, 1018);
    await waitPage('levels');
    await page.evaluate(() => {
        const a = window.entry();
        const stages = [...a.c.stages];
        while (stages.length < 13)
            stages.push({ ...stages.at(-1), levelId: 'sample-' + (stages.length + 1), name: '样章测试' });
        a.c = { ...a.c, stages, campaign: stages.map((s) => s.levelId) };
        a.render();
    });
    await tap(548, 157);
    assert.match(await labels(), /第7关 · 未解锁.*通关第6关后开启本章/);
    await shot('locked');
    await tap(360, 970);
    await page.evaluate(() => {
        const a = window.entry();
        a.profile.cleared = 6;
        a.profile.unlocked = a.c.campaign.slice(0, 7);
        a.render();
    });
    await tap(548, 157);
    assert.match(await labels(), /第7关.*第12关.*首胜.*随行军师/);
    await tap(494, 318);
    assert.equal(await page.evaluate(() => window.entry().stage), 6);
    await shot('seven');
    await resize(402, 874, true);
    await shot('safe');
    await tap(172, 157);
    assert.match(await labels(), /第6关.*重玩获胜/);
    await shot('replay');
    console.log('320x568 locked, stage 7, locked tap, 402x874 safe area and stage 6 replay passed');
};
