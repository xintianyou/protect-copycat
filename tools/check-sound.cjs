const assert = require('node:assert/strict');
const fs = require('node:fs');
const { levelPoint } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, tap, waitPage, start, profile } = await require('./preview-touch.cjs')(page, 'art-03');
    const save = require('../docs/v13/m4-06/legacy.json').progress;
    await page.evaluate((data) => localStorage.setItem('ls.progress.5', JSON.stringify(data)), {
        ...save,
        sound: true,
        cleared: 1,
        unlocked: save.unlocked.slice(0, 2),
    });
    await page.reload();
    await boot();
    await tap(155, 74);
    await page.reload();
    await boot();
    assert.equal((await profile()).sound, false);
    await page.evaluate(() => {
        window.trace = [];
        for (const op of ['start', 'stop']) {
            const original = AudioBufferSourceNode.prototype[op];
            AudioBufferSourceNode.prototype[op] = function (...args) {
                const result = original.apply(this, args);
                const offset = Math.round((args[1] || 0) * 1000);
                window.trace.push([op, this.context.state, Math.round(this.buffer.duration * 1000), offset]);
                return result;
            };
        }
        window.entry().sound();
    });
    const trace = () => page.evaluate(() => window.trace.splice(0));
    await page.waitForTimeout(120);
    assert.deepEqual(await trace(), []);
    await tap(155, 74);
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...levelPoint(0));
    await start(970, 50);
    await page.waitForTimeout(400);
    const menu = await trace();
    const starts = (rows, duration) => rows.filter(([op, , ms]) => op === 'start' && ms === duration);
    assert.equal(starts(menu, 96000).length, 1, JSON.stringify(menu));
    // Exercise both transitions with real AudioSources, without advancing the wave.
    await page.evaluate(() => {
        const app = window.entry();
        app.b.mobs.push({ kind: 4 });
        app.syncMusic();
        app.syncMusic();
        app.b.mobs.pop();
        app.syncMusic();
    });
    await page.waitForTimeout(150);
    const boss = await trace();
    assert.equal(starts(boss, 32000).length, 1, JSON.stringify(boss));
    const returned = starts(boss, 96000);
    assert.equal(returned.length, 1, JSON.stringify(boss));
    assert.ok(returned[0][3] > 0, JSON.stringify(boss));
    const burst = async () => {
        await page.evaluate(() => {
            const a = window.entry();
            for (let i = 0; i < 100; i++) a.b.onHit({ id: i });
        });
        await page.waitForTimeout(110);
        return trace();
    };
    const first = await burst();
    assert.equal(first.filter(([op]) => op === 'start').length, 1, JSON.stringify(first));
    await page.waitForTimeout(100);
    const second = await burst();
    assert.equal(second.filter(([op]) => op === 'start').length, 1);
    const lifecycle = async (hide) =>
        page.evaluate(async (hide) => {
            const { game, Game } = await System.import('cc');
            game.emit(hide ? Game.EVENT_HIDE : Game.EVENT_SHOW);
            if (hide) window.entry().sound('loss');
            return window.entry().hidden;
        }, hide);
    await page.evaluate(() => window.entry().sound('drum'));
    await page.waitForTimeout(90);
    assert.equal(await lifecycle(true), true);
    await page.waitForTimeout(150);
    const hidden = await trace();
    assert.ok(
        hidden.some(([op, , ms]) => op === 'stop' && ms > 500),
        JSON.stringify(hidden),
    );
    assert.equal(hidden.filter(([op, , ms]) => op === 'start' && ms < 1000).length, 1);
    assert.equal(await lifecycle(false), false);
    await page.waitForTimeout(150);
    const resumed = await trace();
    assert.deepEqual(
        resumed
            .filter(([op]) => op === 'start')
            .map(([, , ms]) => Math.round(ms / 1000))
            .sort((a, b) => a - b),
        [8, 96],
    );
    assert.ok(starts(resumed, 96000)[0][3] > returned[0][3], JSON.stringify(resumed));
    const cues = {};
    for (const cue of ['recruit', 'deploy', 'merge', 'skill', 'drum', 'strike', 'hit', 'win', 'loss']) {
        await page.evaluate((name) => window.entry().sound(name), cue);
        await page.waitForTimeout(180);
        const rows = await trace();
        assert.ok(
            rows.some(([op, state]) => op === 'start' && state === 'running'),
            cue + JSON.stringify(rows),
        );
        cues[cue] = rows;
    }
    fs.writeFileSync(
        'logs/art03-sound.json',
        JSON.stringify(
            { mutedAfterReload: true, menu, boss, first, second, hidden, resumed, cues },
            null,
            2,
        ) + '\n',
    );
};
