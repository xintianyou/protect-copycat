const assert = require('node:assert/strict');
const fs = require('node:fs');
const { levelPoint } = require('../tests/fixtures.cjs');
module.exports = async function (page) {
    const { boot, resize, tap, waitPage, start, shot } = await require('./preview-touch.cjs')(page, 'swing');
    await boot();
    await resize(390, 844);
    await tap(360, 1082);
    await waitPage('levels');
    await tap(...levelPoint(0));
    await start(970, 50);
    const modern = await page.evaluate(() => {
        const a = window.entry(),
            b = a.b;
        const tick = a.flow.tick.bind(a.flow);
        a.flow.tick = () => {};
        b.slots[3] = { id: ++b.serial, kind: 0, level: 1, cd: 0.6 };
        b.start();
        b.plan = [];
        for (const s of [0, 32]) {
            b.spawn({ kind: 0 });
            const e = b.mobs.at(-1);
            e.s = s;
            b.road.sample(s, e);
            e.hp = e.max = 1000;
        }
        a.profile.sound = true;
        window.sounds = [];
        const play = a.clips.strike.play.bind(a.clips.strike);
        a.clips.strike.play = () => {
            window.sounds.push(Math.round(b.elapsed * 30));
            play();
        };
        window.advanceSwing = () => {
            tick(1 / 30);
            return [b.mobs.map((e) => e.hp), window.sounds.slice()];
        };
        return !!a.p.frames['lu-staff'];
    });
    assert.ok(modern, 'Missing Lu motion layers');
    const trace = [];
    for (let i = 1; i <= (modern ? 72 : 18); i++) {
        const state = await page.evaluate(() => window.advanceSwing());
        trace.push(state);
        if (modern || i === 18) {
            await page.evaluate(
                () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
            );
            await shot(String(i).padStart(3, '0'));
        }
    }
    if (modern) {
        fs.writeFileSync('logs/swing.json', JSON.stringify(trace));
        assert.deepEqual(trace.at(-1)[1], [18, 54]);
        const changed = trace.flatMap(([hp], i) => (i && hp[0] !== trace[i - 1][0][0] ? [i + 1] : []));
        assert.deepEqual(changed, [18, 54]);
        assert.ok(trace.every(([hp]) => hp[0] === hp[1]));
    }
    console.log({ modern, contact: trace[17], last: trace.at(-1) });
};
