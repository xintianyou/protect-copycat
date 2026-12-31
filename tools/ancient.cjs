// Original cut-paper landscape for 盘山古道. Bake the same polyline Battle walks.
const { createCanvas, Path2D } = require('@napi-rs/canvas');
const fs = require('node:fs');
const map = require('../assets/resources/maps/s-pass.json');
module.exports = function ancient(Road) {
    const road = new Road(map.path.nodes),
        { width: w, height: h } = map.size;
    let seed = 1303;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    let c, g;
    const ink = '#182e32',
        gold = '#edaf4d',
        cream = '#ffe3a1';
    function begin(x, y) {
        c = createCanvas(x, y);
        g = c.getContext('2d');
        g.lineCap = g.lineJoin = 'round';
    }
    function save(name, format = 'png') {
        fs.writeFileSync(
            'assets/resources/' + name + '.' + format,
            c.toBuffer(format === 'jpg' ? 'image/jpeg' : 'image/png', 89),
        );
    }
    function paint(p, f, s, n = 2) {
        if (f) {
            g.fillStyle = f;
            g.fill(p);
        }
        if (s) {
            g.strokeStyle = s;
            g.lineWidth = n;
            g.stroke(p);
        }
    }
    function path(d, ...args) {
        paint(new Path2D(d), ...args);
    }
    function oval(x, y, a, b, ...args) {
        const p = new Path2D();
        p.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
        paint(p, ...args);
    }
    function box(x, y, a, b, r, ...args) {
        const p = new Path2D();
        p.roundRect(x, y, a, b, r);
        paint(p, ...args);
    }
    function local(x, y, z, fn, angle = 0) {
        g.save();
        g.translate(x, y);
        g.rotate(angle);
        g.scale(z, z);
        fn();
        g.restore();
    }
    function fade(y, z, ...tints) {
        const v = g.createLinearGradient(0, y, 0, z);
        tints.forEach((t, i) => v.addColorStop(i / (tints.length - 1), t));
        return v;
    }
    function rock(x, y, z) {
        local(x, y, z, () => {
            oval(3, 6, 48, 13, '#0c353566');
            path('M-44 4L-32 -39L-13 -60L17 -62L32 -44L43 0L16 13L-17 11Z', '#344950', '#173b40', 3);
            path('M-43 3L-32 -39L-9 -43L-15 -5L-24 7Z', '#58716a');
            path('M-16 8L-7 -41L19 -48L11 10Z', '#455a58');
            path('M20 -39L24 -9L16 3M-34 1L-24 -25L-26 -7', '#849379');
            path('M-36 -39L-14 -64L16 -65L33 -45L4 -34Z', '#8b9b73', '#2c4c46');
            path('M-39 -39L-19 -66L13 -69L30 -53L9 -54L-2 -46Z', '#518653');
            path('M-35 -45L-17 -66L10 -68L-9 -62Z', '#bad26d');
        });
    }
    function pine(x, y, z, autumn = false) {
        local(x, y, z, () => {
            oval(1, 1, 36, 9, '#112f32a0');
            path('M-11 0Q6 -18 -6 -65L-1 -86L6 -47L22 -58L6 -35L5 -12L14 0Z', '#593b2d', ink, 3);
            path('M-4 -3L0 -23L-3 -49', null, '#cf9250', 2);
            for (const [dx, dy, r] of [
                [-16, -36, 26],
                [17, -49, 28],
                [-12, -64, 26],
                [0, -79, 20],
            ]) {
                local(dx, dy, r / 24, () => {
                    path(
                        'M-27 1Q-18 -4 -18 -12Q-10 -19 -6 -16L1 -27L9 -16L16 -17L24 -5L30 -1L20 5L15 4L7 9L-4 6L-10 10L-17 5Z',
                        autumn ? '#9e4024' : '#16483f',
                        ink,
                        2,
                    );
                    path(
                        'M-25 -2L-14 -15L-7 -16L0 -27L9 -17L17 -17L24 -6L10 -10L5 -5L-6 -8L-11 -3Z',
                        autumn ? '#ec7326' : '#377d50',
                    );
                    path(
                        'M-20 -6L-15 -16L-9 -16L1 -28L9 -17L16 -16L4 -15L-2 -17L-6 -12Z',
                        autumn ? '#ffca4b' : '#99b953',
                    );
                });
            }
        });
    }
    begin(w, h);
    box(0, 0, w, h, 0, fade(0, h, '#193e46', '#5a9055', '#9ba64f', '#285f4c'));
    for (let i = 0; i < 1350; i++)
        oval(rand() * w, rand() * h, 1 + rand() * 16, rand() * 6, rand() < 0.5 ? '#133e3926' : '#f6ea8127');
    for (const y of [44, 306, 605, 770]) {
        for (let x = -10; x < w + 40; x += 40 + rand() * 32) rock(x, y + rand() * 24, 0.72 + rand() * 0.62);
    }
    for (const [x, y, z] of [
        [23, 146, 1.8],
        [732, 260, 1.7],
        [53, 555, 1.7],
        [717, 704, 1.6],
        [135, 735, 1.3],
        [641, 87, 1.4],
        [176, 256, 0.93],
        [563, 312, 1.1],
    ])
        rock(x, y, z);
    for (let i = 0; i < 240; i++) {
        const x = rand() * w,
            y = rand() * h;
        if (road.clearance({ x, y }) < 50 || map.slots.some((s) => Math.hypot(s.x - x, s.y - y) < 52))
            continue;
        local(x, y, 0.55 + rand() * 0.7, () => {
            path('M-10 0L-14 -9L-4 -3L-2 -14L3 -4L13 -10L8 0Z', '#2e6641');
            if (rand() < 0.38) for (const dx of [-6, 2, 8]) oval(dx, -rand() * 6 - 5, 2.5, 2.5, '#ffdc67');
        });
    }
    for (const [x, y, z, a] of [
        [12, 215, 1],
        [47, 114, 0.92, 1],
        [96, 52, 1],
        [145, 281, 0.8],
        [226, 201, 0.68, 1],
        [332, 320, 0.87],
        [482, 315, 0.72, 1],
        [552, 205, 0.7],
        [628, 184, 0.9],
        [742, 150, 1.15, 1],
        [745, 336, 1.18],
        [42, 388, 0.94],
        [16, 534, 1.1],
        [83, 530, 0.93, 1],
        [173, 492, 0.6],
        [273, 584, 0.81],
        [390, 610, 0.89, 1],
        [499, 573, 0.65],
        [719, 717, 1.22, 1],
        [753, 620, 1.2],
        [655, 747, 0.95],
        [109, 750, 0.8],
        [13, 754, 1.2],
    ])
        pine(x, y, z, a);
    const track = new Path2D();
    road.points.forEach(({ x, y }, i) => (i ? track.lineTo(x, y) : track.moveTo(x, y)));
    function stroke(width, color, dy = 0) {
        local(0, dy, 1, () => paint(track, null, color, width));
    }
    const width = map.path.width;
    stroke(width + 12, '#142f3588', 11);
    stroke(width + 5, '#344339', 8);
    stroke(width + 2, '#785332', 6);
    stroke(width, '#754833');
    stroke(width - 5, '#be7a3b');
    stroke(width - 12, '#e0a456');
    stroke(width - 24, fade(0, h, '#f5d38a', '#eab974', '#f6cf85'));
    function along(s, fn) {
        const a = road.sample(s),
            b = road.sample(s + 1);
        local(a.x, a.y, 1, fn, Math.atan2(b.y - a.y, b.x - a.x));
    }
    for (let i = 0; i < 1500; i++)
        along(rand() * (road.length - 1), () => {
            const y = (rand() - 0.5) * 99;
            oval(0, y, rand() * 7 + 0.5, rand() * 1.8, rand() < 0.5 ? '#fff4bc50' : '#a75e2d35');
        });
    for (let s = 6; s < road.length - 6; s += 15 + rand() * 10)
        along(s, () => {
            for (const d of [-1, 1]) {
                const y = d * (46 + rand() * 5);
                if (rand() < 0.8)
                    box(
                        -7,
                        y - 3,
                        10 + rand() * 6,
                        5 + rand() * 3,
                        2,
                        rand() < 0.5 ? '#b47c45' : '#cc9659',
                        '#895637',
                        1,
                    );
                if (rand() < 0.6) oval(-4, y - 2, 5, 1, '#ffd78a');
            }
        });
    for (const start of [180, 693, 983, 1527]) {
        for (let i = 0; i < 5; i++)
            along(start + i * 16, () => {
                const edge = 37 + rand() * 6;
                box(-6, -edge, 14, edge * 2, 4, '#987046');
                box(-7, -edge, 11, edge * 2, 3, fade(-edge, edge, '#a69477', '#e2d4ab', '#99886e'));
                box(-7, -edge + 2, 2, edge * 2 - 5, 1, '#fff1bc');
                box(-7, rand() * 42 - 21, 12, 2, 0, '#98744f');
            });
    }
    for (let s = 95; s < road.length - 75; s += 129)
        along(s, () => path('M-7 -11L5 0L-7 11', null, '#ab5b30', 4));
    // Vermilion pass marker straddles the spawn, leaving the moving lane clear.
    const entry = road.points[0];
    local(entry.x, entry.y, 1, () => {
        box(24, -44, 12, 92, 3, '#8d3421', ink, 3);
        box(-40, -58, 85, 30, 5, '#a9321c', '#432820', 4);
        box(-38, -56, 81, 26, 4, null, gold, 2);
        path('M-54 -70Q-27 -55 2 -73Q27 -55 54 -70L44 -55L0 -51L-44 -55Z', ink, '#d49039', 3);
        for (const y of [-25, 32]) box(18, y, 24, 9, 2, gold, ink);
    });
    save('ancient', 'jpg');
    begin(192, 192);
    oval(96, 108, 88, 78, '#172d3380');
    const rim = 'M34 34L96 12L158 34L181 88L158 142L96 164L34 142L11 88Z';
    local(0, 13, 1, () => path(rim, '#63331e', ink, 7));
    path(rim, '#b87946', ink, 6);
    local(96, 88, 0.89, () => local(-96, -88, 1, () => path(rim, '#68391f', '#fee5a3', 5)));
    oval(96, 88, 62, 54, fade(34, 142, '#914629', '#bd7136', '#854227'), gold, 6);
    for (const y of [58, 78, 99, 119])
        box(y === 58 || y === 119 ? 50 : 39, y, y === 58 || y === 119 ? 92 : 114, 3, 1, '#612c2077');
    for (let j = 0; j < 8; j++) {
        const t = (j * Math.PI) / 4;
        oval(96 + 73 * Math.cos(t), 88 + 63 * Math.sin(t), 6, 6, cream, '#673d1d', 3);
    }
    path('M59 88H133M96 51V125', null, '#603021', 21);
    path('M59 88H133M96 51V125', null, '#fff2b4', 13);
    save('terrace');
    begin(256, 256);
    oval(128, 213, 120, 26, '#132f3399');
    for (const x of [18, 192]) {
        box(x, 114, 46, 104, 4, '#546469', ink, 6);
        for (let j = 0; j < 5; j++) box(x + 2, 120 + j * 19, 42, 15, 2, '#91a290', ink, 2);
    }
    box(48, 77, 160, 144, 6, '#822d21', ink, 7);
    box(76, 110, 104, 110, 5, '#3d2121', ink, 6);
    for (let j = 0; j < 6; j++) box(80 + 16 * j, 123, 14, 94, 2, '#974629', '#5c2b22');
    for (const x of [60, 196]) {
        box(x - 10, 87, 20, 134, 3, '#d04a27', ink, 4);
        box(x - 8, 98, 5, 104, 2, '#ff9550');
        box(x - 16, 204, 32, 20, 2, '#8f917c', ink, 4);
    }
    for (const y of [145, 189]) box(78, y, 100, 10, 2, '#4e3931', ink, 2);
    for (const x of [110, 146]) oval(x, 171, 8, 9, null, gold, 5);
    function roof() {
        path('M8 56Q69 80 92 31L164 31Q187 80 248 56L225 96Q134 109 31 96Z', '#14393c', ink, 6);
        for (let i = -5; i <= 5; i++)
            path('M' + (128 + i * 12) + ' 48L' + (128 + i * 18) + ' 91', null, '#397374', 6);
        path('M8 56Q33 93 128 87Q223 93 248 56L230 95Q128 122 26 95Z', '#82351e', ink, 5);
        path('M9 56Q30 94 128 87Q226 94 247 56', null, gold, 6);
        path('M77 24Q128 40 179 24', null, ink, 13);
        path('M77 21Q128 37 179 21', null, gold, 5);
    }
    roof();
    for (const x of [32, 224]) {
        box(x - 2, 94, 4, 56, 1, gold);
        oval(x, 121, 15, 20, '#de3b1e', ink, 4);
        oval(x - 4, 118, 5, 12, '#ffad3c');
    }
    box(82, 91, 92, 33, 4, '#263835', gold, 5);
    path('M99 114L114 101L123 111L136 97L155 114Z', gold);
    save('pass-gate');
    begin(48, 32);
    path('M3 25Q9 1 42 5Q38 28 3 25Z', '#ef7a21', '#993717', 2);
    path('M4 24L34 9L16 21Z', '#ffe06a');
    save('pass-leaf');
    return road;
};
