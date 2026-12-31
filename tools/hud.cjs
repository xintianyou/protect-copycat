// Original battle controls. All labels and amounts are rendered by Cocos.
const { createCanvas, Path2D } = require('@napi-rs/canvas');
const fs = require('node:fs');
module.exports = function drawHud() {
    let canvas,
        g,
        seed = 104;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const ink = '#291919',
        brass = '#c3843f',
        shine = '#ffe196';
    function begin(w, h) {
        canvas = createCanvas(w, h);
        g = canvas.getContext('2d');
        g.lineJoin = g.lineCap = 'round';
    }
    function save(id) {
        fs.writeFileSync('assets/resources/hud-' + id + '.png', canvas.toBuffer('image/png'));
    }
    function draw(p, f, s, n = 2) {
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
    function box(x, y, w, h, r, ...c) {
        const p = new Path2D();
        p.roundRect(x, y, w, h, r);
        draw(p, ...c);
    }
    function dot(x, y, r, ...c) {
        const p = new Path2D();
        p.arc(x, y, r, 0, Math.PI * 2);
        draw(p, ...c);
    }
    function path(d, ...c) {
        draw(new Path2D(d), ...c);
    }
    function grad(y, h, ...colors) {
        const v = g.createLinearGradient(0, y, 0, y + h);
        colors.forEach((c, i) => v.addColorStop(i / (colors.length - 1), c));
        return v;
    }
    function pin(x, y, r) {
        dot(x, y, r, brass, ink);
        dot(x - 1, y - 1, r * 0.64, shine);
    }
    function mirror(x, fn) {
        for (const sign of [1, -1]) {
            g.save();
            g.translate(sign === 1 ? 0 : x, 0);
            g.scale(sign, 1);
            fn();
            g.restore();
        }
    }
    // A square-holed cash coin with a stepped rim and an engraved inner border.
    begin(96, 96);
    dot(48, 50, 43, '#a34614', ink, 4);
    dot(48, 45, 42, grad(2, 85, '#fff9a9', '#ffbf29', '#e87612'), '#783513', 3);
    dot(48, 45, 33, grad(14, 65, '#e97b13', '#ffbf1b', '#ffe379'), '#b96313', 4);
    box(32, 29, 32, 32, 4, '#59240f', '#ffed8d', 5);
    box(36, 34, 24, 23, 2, '#321f1a', '#af5916', 3);
    path('M16 37Q21 15 43 12', null, '#fffecd', 5);
    for (let i = 0; i < 4; i++) {
        g.save();
        g.translate(48, 45);
        g.rotate((i * Math.PI) / 2);
        path('M-7 -24L0 -29L7 -24L0 -20Z', '#ffec8d');
        g.restore();
    }
    save('coin');
    begin(720, 184);
    box(0, 0, 720, 184, 0, grad(0, 184, '#61321e', '#45231a', '#2b1b19'));
    for (let i = 0; i < 110; i++) {
        const x = random() * 720,
            y = random() * 184;
        path(`M${x} ${y}q50 -5 89 0t90 0`, null, i % 2 ? '#e9995315' : '#130b1030', 1 + random() * 2);
    }
    for (const x of [6, 714]) {
        box(x - 3, 0, 6, 184, 0, '#97602f');
        for (const y of [16, 94, 167]) pin(x, y, 5);
    }
    box(0, 0, 720, 4, 0, '#a26b37');
    box(0, 178, 720, 6, 0, '#190f10');
    box(0, 176, 720, 3, 0, brass);
    save('wood');
    begin(720, 52);
    box(10, 4, 700, 44, 2, grad(4, 44, '#a35b2a', '#edb966', '#ffe0a0', '#e9b867', '#a06130'), ink, 3);
    for (let i = 0; i < 150; i++)
        box(30 + random() * 650, 8 + random() * 36, random() * 19, 1, 0, '#814b2222');
    mirror(720, () => {
        box(5, 1, 19, 50, 4, '#67371b', ink, 2);
        box(7, 6, 15, 40, 3, '#ce8340');
        box(9, 6, 4, 40, 1, shine);
        for (const y of [6, 39]) box(4, y, 21, 7, 1, brass, ink, 2);
        path('M32 10H64M32 42H64M32 10V42', null, '#ac6936', 2);
    });
    save('scroll');
    begin(144, 144);
    box(3, 4, 138, 138, 17, '#241716', brass, 4);
    box(10, 10, 124, 122, 12, grad(10, 122, '#341e15', '#57341f', '#392115'), '#875536', 3);
    mirror(144, () => {
        for (const y of [18, 126]) pin(16, y, 5);
        path('M8 41V11H37L30 18H16V33Z', shine);
        path('M8 103V133H37L30 126H16V111Z', brass);
    });
    save('slot');
    for (const [name, light, base, dark, rim] of [
        ['seal', '#ee6932', '#bd2f18', '#701910', '#ffc86a'],
        ['jade', '#ad7137', '#764220', '#482117', '#deb065'],
        ['off', '#987044', '#734a24', '#452912', '#94866b'],
    ]) {
        begin(336, 108);
        box(3, 7, 330, 98, 15, ink, ink, 3);
        box(5, 8, 326, 93, 14, dark, rim, 3);
        box(5, 3, 326, 91, 13, grad(3, 90, light, base, dark), rim, 4);
        box(12, 10, 312, 77, 9, null, '#ffe7aa80', 2);
        mirror(336, () => {
            path('M15 32V13H43L35 20H23V29Z', rim);
            path('M15 65V84H43L35 77H23V68Z', rim);
            path('M17 49L25 38L33 49L25 60Z', rim, ink, 2);
            dot(25, 49, 3, dark);
        });
        save(name);
    }
};
if (require.main === module) module.exports();
