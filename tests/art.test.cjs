const test = require('node:test');
const assert = require('node:assert/strict');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { heroes, enemies } = require('../assets/resources/levels.json');

test('ART-01 unit frames keep their aspect ratio and transparent outer edge', async () => {
    const frames = new Set([
        'lu-skill',
        'qin-legs',
        'qin-body',
        'qin-fist',
        'qin-shaft',
        'qin-mace',
        'qin-rock',
        'qin-skill',
        'shi-legs',
        'shi-body',
        'shi-fist',
        'shi-staff',
        'shi-skill',
        'hua-legs',
        'hua-body',
        'hua-hand',
        'hua-bow',
        'hua-arrow',
        'hua-skill',
        'li-legs',
        'li-body',
        'li-back',
        'li-axe',
        'li-skill',
        'wu-legs',
        'wu-body',
        'wu-blade',
        'wu-skill',
        'lin-legs',
        'lin-body',
        'lin-pike',
        'lin-skill',
        'lu-legs',
        'lu-body',
        'lu-staff',
        'lu-fist',
        ...heroes.flatMap((h) => [h.sprite, h.portrait]),
        ...enemies.map((e) => e.sprite),
    ]);
    for (const name of frames) {
        const image = await loadImage('assets/resources/' + name + '.png');
        const { width, height } = image;
        assert.equal(width * 8, height * 9, name);
        const g = createCanvas(width, height).getContext('2d');
        g.drawImage(image, 0, 0);
        const { data } = g.getImageData(0, 0, width, height);
        let visible = 0;
        for (let i = 0; i < width * height; i++) {
            if (!data[i * 4 + 3]) continue;
            visible++;
            const x = i % width,
                y = Math.floor(i / width);
            assert.ok(x > 0 && x < width - 1 && y > 0 && y < height - 1, name + ' clipped at ' + x + ',' + y);
        }
        assert.ok(visible > 0, name + ' empty');
    }
});

test('PROD-01.1 Lu has a dedicated portrait and stands above the field level bar', async () => {
    const lu = heroes.find((hero) => hero.heroId === 'lu');
    assert.notEqual(lu.sprite, lu.portrait);
    const frame = await loadImage('assets/resources/' + lu.sprite + '.png');
    const { width, height } = frame;
    const ctx = createCanvas(width, height).getContext('2d');
    ctx.drawImage(frame, 0, 0);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    // BattleView draws a 16r/9 high frame at -0.31r. The bar begins at +0.34r.
    const bar = height * (0.5 + ((0.34 + 0.31) * 9) / 16);
    for (const side of [0, 1]) {
        let bottom = -1;
        for (let y = 0; y < height; y++)
            for (let x = (side * width) / 2; x < ((side + 1) * width) / 2; x++)
                if (pixels[(y * width + x) * 4 + 3] > 200) bottom = y;
        assert.ok(bottom >= bar - 6 && bottom < bar, 'foot row ' + bottom);
    }
});
