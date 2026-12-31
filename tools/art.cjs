// Rebuild the small, original illustration set with npm run art.
const { createCanvas } = require('@napi-rs/canvas'),
    fs = require('node:fs');
fs.mkdirSync('logs', { recursive: true });
const mapOnly = process.argv.includes('--map-only');
let ctx,
    canvas,
    seed = 140;
function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
}
function begin(w, h) {
    canvas = createCanvas(w, h);
    ctx = canvas.getContext('2d');
    ctx.lineJoin = ctx.lineCap = 'round';
}
function save(name, format = 'png') {
    if (mapOnly && !['field', 'outpost', 'stockade'].includes(name)) return;
    fs.writeFileSync(
        'assets/resources/' + name + '.' + format,
        canvas.toBuffer('image/' + (format === 'jpg' ? 'jpeg' : format), 90),
    );
}
function draw(fill, stroke, width = 2) {
    if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
    }
    if (stroke) {
        ctx.lineWidth = width;
        ctx.strokeStyle = stroke;
        ctx.stroke();
    }
}
function path(a, f, s, w) {
    ctx.beginPath();
    for (let i = 0; i < a.length; i += 2) ctx.lineTo(a[i], a[i + 1]);
    if (f) ctx.closePath();
    draw(f, s, w);
}
function line(a, s, w) {
    path(a, null, s, w);
}
function box(x, y, w, h, r, f, s, l) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    draw(f, s, l);
}
function oval(x, y, w, h, f, s, l) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    draw(f, s, l);
}
function fade(y1, y2, ...colors) {
    let g = ctx.createLinearGradient(0, y1, 0, y2);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
}
function local(x, y, z, paint) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(z, z);
    paint();
    ctx.restore();
}
const ink = '#122f34',
    gold = '#ffce6e',
    red = '#c3432b',
    cream = '#ffecbd';
function paintPass() {
    require('node:child_process').execFileSync(process.execPath, [
        require.resolve('typescript/bin/tsc'),
        '-p',
        'tests/tsconfig.json',
    ]);
    require('./ancient.cjs')(require('../temp/test/BattleMap.js').Road);
    require('./battle-slices.cjs')(true);
}
if (process.argv.includes('--hud')) {
    require('./battle-slices.cjs')(false);
    return;
}
if (process.argv.includes('--pass')) {
    paintPass();
    return;
}
if (process.argv.includes('--blade')) {
    drawUnit(14);
    process.exit(0);
}
if (process.argv.includes('--qin-ming')) {
    drawUnit(13);
    process.exit(0);
}
if (process.argv.includes('--lu')) {
    drawUnit(0);
    process.exit(0);
}
if (process.argv.includes('--archer')) {
    drawUnit(12);
    process.exit(0);
}
if (process.argv.includes('--siege')) {
    drawUnit(11);
    process.exit(0);
}
if (process.argv.includes('--shi-jin')) {
    drawUnit(10);
    process.exit(0);
}
function roof(x, y, s) {
    local(x, y, s, () => {
        path(
            [
                -107, 5, -69, 0, -49, -11, -13, -32, 0, -47, 15, -30, 51, -10, 82, 0, 107, -6, 82, 15, 0, 22,
                -80, 15,
            ],
            ink,
            ink,
            3,
        );
        for (let i = -4; i <= 4; i++) line([i * 9, -23 + Math.abs(i) * 4, i * 19, 7], '#496568', 2);
        line([-105, 4, -55, 10, 0, 12, 60, 8, 102, -5], gold, 4);
        line([-97, 10, -55, 16, 0, 18, 55, 14, 92, 5], red, 3);
        for (let i of [-1, 1]) {
            line([i * 72, 15, i * 72, 49], gold, 2);
            oval(i * 72, 31, 8, 12, '#e9542f');
            oval(i * 72 - 2, 29, 3, 7, gold);
        }
    });
}
function gate(x, y, s, tiers) {
    local(x, y, s, () => {
        box(-82, -126, 164, 126, 2, '#5f6260', ink, 5);
        for (let j = 0; j < 6; j++)
            for (let i = 0; i < 4; i++)
                box(-79 + i * 40, -122 + j * 21, 38, 18, 2, (j + i) % 3 ? '#807967' : '#98876b');
        box(-40, -102, 80, 102, [40, 40, 0, 0], ink, ink, 6);
        box(-33, -93, 66, 93, [33, 33, 0, 0], '#8d3c28', gold, 3);
        line([0, -92, 0, 0], ink, 4);
        for (let y = -68; y < 0; y += 20) for (let x of [-22, -10, 10, 22]) oval(x, y, 2.7, 2.7, gold);
        for (let i = tiers - 1; i >= 0; i--)
            local(0, -172 - i * 68, 1 - i * 0.16, () => {
                box(-63, 10, 126, 47, 0, '#853527', ink, 5);
                for (let j = -2; j <= 2; j++) box(j * 23 - 6, 19, 12, 26, 1, '#ffba57', ink, 3);
                box(-81, 52, 162, 8, 1, red, ink, 3);
                for (let j = -4; j <= 4; j++) line([j * 19, 40, j * 19, 55], red, 4);
                line([-81, 41, 81, 41], gold, 3);
                roof(0, 0, 1.12);
            });
        box(-42, -157, 84, 32, 3, ink, gold, 3);
        ctx.font = 'bold 21px "Songti SC"';
        ctx.textAlign = 'center';
        ctx.fillStyle = gold;
        ctx.fillText('聚义', 0, -134);
    });
}
function flag(x, y, s) {
    local(x, y, s, () => {
        line([0, 0, 0, -144], ink, 5);
        oval(0, -145, 5, 8, gold);
        path([0, -136, 37, -142, 59, -132, 93, -140, 74, -116, 92, -94, 56, -86, 31, -95, 0, -90], red);
        path([8, -132, 43, -134, 56, -116, 37, -99, 8, -98], gold);
        path([13, -128, 40, -129, 48, -116, 36, -104, 13, -103], red);
    });
}
function pine(x, y, s, color) {
    local(x, y, s, () => {
        line([0, 0, -9, -48, 3, -86, -1, -149], color, 6);
        for (let j = 0; j < 8; j++) {
            const px = (j % 2 ? 1 : -1) * (8 + j * 7),
                py = -144 + j * 14;
            line([-4, py + 26, px, py], color, 4);
            for (let k = 0; k < 10; k++)
                oval(px + (rand() - 0.5) * (30 + j * 6), py - rand() * 12, 9 + j, 5 + rand() * 6, color);
        }
    });
}
function sky() {
    box(0, 0, 720, 1680, 0, fade(0, 1150, '#78bdb5', '#fff2c2', '#f6be7d', '#32767b'));
    oval(493, 396, 147, 147, fade(250, 530, '#ee633b', '#ffb254'));
    for (let j = 0; j < 42; j++) {
        const x = rand() * 720,
            y = 70 + rand() * 435;
        oval(x, y, 24 + rand() * 130, rand() * 6, '#fff7ce77');
    }
    for (let layer = 0; layer < 5; layer++) {
        const y = 480 + layer * 83,
            points = [-15, 1020];
        for (let x = -15; x <= 750; x += 5) {
            const z =
                y +
                45 * Math.sin(x * 0.032 + layer * 2) +
                24 * Math.sin(x * 0.069 + layer) +
                10 * rand() +
                80 * Math.sin(x * 0.011 + layer * 0.4) -
                Math.abs(x - 380) * 0.28;
            points.push(x, z);
        }
        path(
            [...points, 750, 1020],
            fade(y - 160, y + 160, ['#c3b98b', '#83aa96', '#528f88', '#296873', '#184951'][layer], '#ffe6ac'),
        );
        if (layer > 1)
            for (let j = 2; j < points.length - 2; j += 6)
                pine(
                    points[j],
                    points[j + 1] + 15,
                    rand() * 0.22,
                    ['', '', '#528f88aa', '#296873aa', '#184951aa'][layer],
                );
    }
    for (let i = 0; i < 9; i++) {
        let x = 58 + i * 25,
            y = 375 - Math.sin(i * 0.5) * 28 + rand() * 27,
            s = 5 + rand() * 10;
        line([x - s, y - 6, x, y, x + s * 0.65, y - 9], ink, 2.5);
    }
    box(0, 802, 720, 900, 0, fade(802, 1310, '#ffe2a0', '#408889', '#153c46'));
    for (let i = 0; i < 240; i++)
        oval(rand() * 720, 800 + rand() * 410, rand() * 58, rand() * 2, '#fff1b955');
    for (let j of [-1, 1]) {
        const x = 360 + j * 396;
        oval(x, 813, 300, 51, '#205154');
        for (let i = 0; i < 18; i++) pine(x - j * rand() * 235, 803, rand() * 1.3 + 0.2, '#205154');
        gate(360 + j * 226, 801, 0.38, 2);
        flag(360 + j * 230, 680, 0.46);
    }
    for (let i = 0; i < 4; i++) pine(i % 2 ? 728 : 5, 1070 + rand() * 90, 2.7 - i * 0.39, ink);
    path([0, 1680, 0, 1030, 170, 949, 331, 935, 566, 969, 720, 1027, 720, 1680], ink);
    gate(360, 966, 1.36, 3);
    flag(360, 570, 1);
    for (const x of [201, 518]) flag(x, 927, 0.94);
    for (let i = 0; i < 46; i++) oval(rand() * 720, 1000 + rand() * 290, 2, rand() * 5, '#ffc35a99');
}
begin(720, 1680);
sky();
// The production lake is exported separately by tools/home-art.cjs.
// Title now exported by menu-art.cjs.
begin(720, 812);
box(0, 0, 720, 812, 0, fade(0, 812, '#164841', '#669557', '#a2b757', '#41673c'));
for (let i = 0; i < 3000; i++)
    oval(rand() * 720, rand() * 795, 2 + rand() * 12, rand() * 6, rand() > 0.5 ? '#f5ed821e' : '#113a3822');
// Keep the terrain independent of the map. The scene positions all landmarks from JSON.
for (let i = 0; i < 230; i++) {
    const x = rand() * 720,
        y = rand() * 812;
    line([x - 5, y - 6, x, y, x + 5, y - 7], '#3d663d88', 3);
    if (rand() < 0.2) oval(x, y - 6, 4, 3, '#ffe48c');
}
for (const edge of [0, 720])
    for (let j = 0; j < 16; j++)
        pine(edge + (rand() - 0.5) * 29, 62 + j * 53, 0.35 + rand() * 0.26, '#214a3ccc');
// Clumps of bamboo and pale seed heads frame the pass.
for (const edge of [0, 720]) {
    const d = edge === 0 ? 1 : -1;
    for (let j = 0; j < 19; j++) {
        const y = rand() * 812,
            x = edge + d * (8 + rand() * 26);
        line([edge, y + 22, x, y], '#153b32', 3);
        for (let n = -2; n <= 2; n++) {
            const dy = n * 14;
            path(
                [
                    x,
                    y,
                    x + d * 16,
                    y + dy / 3 - 6,
                    x + d * (36 - 5 * Math.abs(n)),
                    y + dy,
                    x + d * 14,
                    y + dy / 3 + 2,
                ],
                n % 2 ? '#295639' : '#427847',
            );
            line([x, y, x + d * 17, y + dy / 2], '#b3cf6266', 1.5);
        }
    }
}
for (let j = 0; j < 46; j++) {
    const x = rand() * 720,
        y = rand() * 812;
    for (const dx of [-6, 0, 6]) {
        line([x, y, x + dx, y - 11], '#386438aa', 2);
        oval(x + dx, y - 11, 2, 4, '#ffe49bad');
    }
}
save('field', 'jpg');
// Campaign terrain is supplied artwork. Keep it intact when regenerating other assets.
paintPass();
begin(256, 256);
for (const d of [-1, 1]) {
    line([128 + d * 90, 221, 128 + d * 90, 45], ink, 6);
    path(
        [128 + d * 91, 49, 128 + d * 122, 61, 128 + d * 112, 80, 128 + d * 122, 99, 128 + d * 91, 89],
        red,
        ink,
        4,
    );
    oval(128 + d * 105, 74, 6, 7, gold);
}
gate(128, 238, 1, 1);
save('stockade');
begin(192, 192);
oval(96, 107, 91, 83, '#34533788');
oval(96, 101, 89, 83, '#735636');
oval(96, 90, 89, 83, '#f9df9e', '#704831', 5);
oval(96, 89, 74, 68, '#c69e62', '#fff0b5', 5);
oval(96, 89, 65, 59, fade(30, 148, '#794329', '#ba7133', '#c49148'), '#6c4330', 4);
for (let j = 0; j < 8; j++) {
    const angle = (j * Math.PI) / 4,
        x = 96 + 73 * Math.cos(angle),
        y = 89 + 67 * Math.sin(angle);
    oval(x, y, 5, 5, cream, '#805427', 2);
}
for (const y of [51, 75, 103, 127]) {
    const r = Math.abs(y - 89) > 30 ? 44 : 59;
    line([96 - r, y, 96 + r, y], '#6e422466', 3);
}
line([70, 89, 122, 89], '#fff2bd', 12);
line([96, 63, 96, 115], '#fff2bd', 12);
save('outpost');
if (mapOnly) return;
require('./battle-slices.cjs')(false);
function warrior(k) {
    const enemy = (k >= 5 && k <= 9) || k === 11 || k === 12 || k === 14;
    const skin =
            k === 4 ? fade(-40, 20, '#ffcd81', '#a94c29') : fade(-38, 18, '#fff3c4', '#ffca82', '#eb8247'),
        hair = '#242438',
        stroke = '#281c23';
    const dye = [
        '#e89927',
        '#3289af',
        '#c94526',
        '#13967a',
        '#66509d',
        '#506077',
        '#3c4559',
        '#814239',
        '#76283e',
        '#962841',
        '#e46f36',
        '#bf4929',
        '#6046a1',
        '#b52c14',
        '#008b87',
    ][k];
    const coat = fade(-66, 52, '#ffe2a0', dye, dye, dye, '#392139');
    const steel = fade(-65, -17, '#fcfff6', '#98c8d9', '#466284');
    const brass = fade(-55, -14, '#fffaad', '#ffb534', '#ad481c');
    const plate = enemy ? steel : brass;
    function limb(a, w, c) {
        line(a, stroke, w + 7);
        line(a, c, w);
    }
    oval(0, 62, 55, 11, '#13262566');
    if (k === 7) {
        oval(6, 43, 58, 24, '#985331', stroke, 4);
    }
    // Class silhouettes stay visible outside the head at deployment size.
    if ([1, 2, 3, 7, 8, 12].includes(k)) {
        path(
            [-28, -38, -57, -64, -83, -58, -67, -48, -85, -35, -52, -38, -32, -22],
            k === 3 ? '#7afad1' : k === 12 ? '#ceabff' : red,
            stroke,
            4,
        );
        line([-65, -54, -50, -51, -39, -39], cream, 3);
    }
    if (k === 8 || k === 9) {
        path([-21, 4, -63, -9, -84, 49, -26, 39], fade(-9, 49, '#ff7541', '#851939'), stroke, 5);
        line([-71, 39, -42, 33], gold, 4);
    }
    if (k !== 7) for (const dir of [-1, 1]) limb([dir * 14, 43, dir * 22, 59, dir * 29, 59], 16, hair);
    path([-25, 0, 25, 0, 43, 45, 10, 55, -31, 50, -40, 44], coat, stroke, 5);
    line([-25, 6, 6, 41, 27, 4], gold, 6);
    box(-32, 31, 64, 11, 3, hair, stroke, 3);
    box(-8, 30, 16, 13, 2, gold, stroke, 3);
    if (k === 2 || k === 14) {
        // Paired sabres.
        path([-39, 29, -63, 17, -85, -42, -64, -29, -33, 16], steel, stroke, 4);
        line([-78, -30, -60, 14], cream, 3);
        line([-66, 24, -36, 8], gold, 6);
    }
    if (k === 6 || k === 5) {
        const r = k === 6 ? 29 : 21;
        path([-54 - r, 2, -54, -9, -54 + r, 2, -54 + r, 33, -54, 56, -54 - r, 33], steel, stroke, 5);
        path([-54, 0, -36, 10, -41, 31, -54, 42, -67, 31, -72, 10], dye, stroke, 3);
        oval(-54, 20, 8, 8, gold, stroke, 3);
    }
    if (k === 11) {
        // A broad iron-capped ram on two wheels, visible even at field scale.
        box(-84, 13, 153, 37, 8, fade(13, 50, '#ffcd71', '#ac582b', '#6f3623'), stroke, 5);
        line([-75, 27, 53, 27], '#733c29', 4);
        for (const x of [-47, -22, 3])
            path([x, 16, x + 10, 16, x + 22, 30, x + 10, 44, x, 44, x + 12, 30], '#773222');
        for (const x of [-68, 28]) box(x, 11, 13, 41, 3, plate, stroke, 4);
        path([51, 7, 72, 7, 89, 31, 72, 54, 51, 54], '#53667a', stroke, 5);
        path([55, 11, 70, 11, 82, 28, 55, 28], '#d7edf0');
        for (const x of [-46, 28]) {
            oval(x, 56, 20, 20, '#9f5629', stroke, 5);
            oval(x, 56, 10, 10, gold, stroke, 4);
        }
    } else if (k === 14) {
        path([39, 29, 65, 17, 83, -59, 63, -36, 33, 16], steel, stroke, 4);
        line([78, -41, 60, 14], cream, 3);
        line([66, 24, 36, 8], gold, 6);
    } else if (k === 3 || k === 12) {
        if (k === 12) limb([-46, 37, -52, -30], 15, coat);
        line([55, -44, 31, 6, 59, 60], cream, 2);
        limb([55, -44, 72, -22, 73, 19, 59, 60], 6, '#d48e3d');
        line([13, 6, 81, 6], stroke, 4);
        path([78, -1, 89, 6, 78, 12], gold, stroke, 2);
    } else {
        for (let d of k === 4 ? [-1, 1] : [1]) {
            limb([d * 35, 56, d * 68, -53], 6, '#b86c3b');
            if (k === 10) {
                limb([34, 61, 74, -71], 9, '#a03926');
                for (const y of [-65, -53, 49]) {
                    const x = 52 - y * 0.3;
                    line([x - 5, y - 2, x + 5, y + 2], gold, 5);
                }
            } else if (k === 13) {
                ctx.save();
                ctx.translate(61, -43);
                ctx.rotate(0.29);
                for (const d of [-1, 1])
                    for (const y of [-18, 0, 18])
                        path([d * 10, y - 8, d * 23, y - 4, d * 10, y + 7], steel, stroke, 3);
                box(-13, -30, 26, 60, 9, steel, stroke, 4);
                for (const y of [-22, 19]) box(-14, y, 28, 6, 2, gold, stroke, 2);
                for (const y of [-11, 1, 13]) oval(0, y, 4, 4, cream, stroke, 2);
                ctx.restore();
            } else if ([1, 5, 7].includes(k)) {
                path([55, -30, 38, -12, 44, -33, 66, -42, 70, -18], red, stroke, 3);
                path([56, -41, 79, -78, 78, -46, 67, -35], steel, stroke, 4);
            } else if (k === 4 || k === 9) {
                path([d * 50, -48, d * 87, -57, d * 87, -20, d * 51, -27], steel, stroke, 4);
                line([d * 83, -52, d * 84, -26], cream, 4);
            } else {
                path([50, 10, 57, -59, 84, -73, 66, 11], steel, stroke, 4);
                limb([44, 3, 72, 12], 5, gold);
            }
        }
    }
    for (const d of [-1, 1]) {
        if (d === -1 && [5, 6].includes(k)) continue;
        limb([d * 22, 11, d * 44, 24], 19, coat);
        box(d * 46 - 12, 12, 24, 24, 9, fade(12, 36, '#fff2bb', '#db753e'), stroke, 4);
        line([d * 41, 26, d * 49, 26], '#b45639', 3);
    }
    if (k === 10) {
        path([-38, -39, -73, -58, -64, -39, -87, -26, -54, -26, -33, -33], '#21b7b1', stroke, 4);
        for (const x of [-19, 0, 19]) oval(x, -65 + Math.abs(x) * 0.35, 12, 14, hair, stroke, 3);
    }
    if (k === 1 || k === 2 || k === 3) oval(0, -62, 19, 16, hair, stroke, 4);
    oval(0, -24, 48, 44, hair, stroke, 5);
    for (let d of [-1, 1]) oval(d * 45, -10, 9, 12, skin, stroke, 4);
    oval(0, -13, 42, 32, skin, stroke, 3);
    if (enemy || k === 1 || k === 13) {
        if (![5, 6, 9, 11].includes(k))
            path([-9, -57, -16, -78, 2, -72, 18, -81, 10, -55], k === 12 ? '#cd96ff' : red, stroke, 4);
        path([-49, -22, -41, -48, -26, -61, 0, -65, 26, -61, 44, -46, 49, -22], coat, stroke, 4);
        box(-49, -34, 98, 12, 4, plate, stroke, 4);
        path([-10, -58, 10, -58, 6, -21, 0, -15, -6, -21], gold, stroke, 3);
        for (const d of [-1, 1]) {
            line([d * 22, -55, d * 32, -40], '#fff4cc88', 4);
            for (const x of [18, 36]) oval(d * x, -28, 2.5, 2.5, stroke);
            if (k === 8) path([d * 38, -31, d * 58, -59, d * 55, -22], brass, stroke, 3);
        }
        if (k === 9)
            for (const d of [-1, 1])
                path([d * 20, -39, d * 50, -74, d * 47, -37, d * 35, -24], gold, stroke, 3);
    } else {
        path(
            [
                -49, -39, -27, -57, 17, -56, 46, -38, 38, -6, 27, -31, 8, -20, 5, -30, -10, -19, -7, -32, -34,
                -20, -39, -5,
            ],
            hair,
        );
        box(-47, -46, 94, 14, 6, k === 10 ? '#21b7b1' : coat, stroke, 3);
        box(-8, -46, 16, 14, 3, gold);
        if (k === 4)
            for (let i = 0; i < 8; i++)
                oval(Math.cos((i * 3.14) / 7) * 42, -30 - Math.sin((i * 3.14) / 7) * 31, 12, 12, hair);
    }
    for (let d of [-1, 1]) {
        oval(d * 20, -8, 11, 9, cream);
        oval(d * 20, -7, 5.5, 9, stroke);
        oval(d * 20 - 1, -11, 2, 2, cream);
        path([d * 6, -16, d * 35, -25, d * 31, -17, d * 10, -10], hair, stroke, 2);
        oval(d * 30, 3, 6, 3, '#ea785c99');
    }
    if (k === 7) {
        path(
            [34, 56, 37, 17, 32, 0, 50, 11, 65, 5, 67, 20, 84, 42, 72, 56, 53, 47, 49, 61],
            fade(6, 59, '#ffae4b', '#8c4023'),
            stroke,
            4,
        );
        line([45, 14, 51, 32, 74, 31], red, 5);
        oval(58, 22, 4, 5, stroke);
        oval(73, 43, 14, 10, '#ffce90', stroke, 3);
        oval(78, 40, 3, 2, stroke);
    }
    if ([4, 9, 13].includes(k)) {
        path([-40, -8, -20, 7, 0, 2, 21, 7, 40, -8, 35, 17, 15, 19, 0, 28, -12, 20, -34, 16], hair);
        line([-6, 10, 6, 10], '#fff4cc', 3);
    } else if (k === 6 || k === 8 || k === 14) {
        path([-38, 2, 0, -3, 38, 2, 30, 16, 0, 24, -30, 16], hair, stroke, 3);
        for (const x of [-12, 0, 12]) line([x, 4, x, 14], k === 8 ? gold : '#91aabe', 3);
    } else line([-6, 8, 6, 7], stroke, 3);
}
function drawUnit(k) {
    if (k === 13) return require('./qin-art.cjs')();
    if (k === 10) return require('./shi-art.cjs')();
    if (k === 3) return require('./hua-art.cjs')();
    if (k === 4) return require('./li-art.cjs')();
    if (k === 2) return require('./wu-art.cjs')();
    if (k === 1) return require('./lin-art.cjs')();
    if (k === 0) {
        return require('./lu-art.cjs')();
    }
    begin(216, 192);
    local(108, 98, 1.16, () => warrior(k));
    save('unit' + k);
}
const lu = drawUnit(0);
for (let k = 1; k <= 14; k++) drawUnit(k);
begin(880, 190);
ctx.drawImage(lu, 1, 15, 180, 160);
for (let j = 1; j < 5; j++) local(91 + 174 * j, 95, 1, () => warrior(j));
fs.writeFileSync('logs/heroes.png', canvas.toBuffer('image/png'));
