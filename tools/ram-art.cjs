const { createCanvas, Path2D } = require('@napi-rs/canvas');
const fs = require('node:fs');
function draw(name, scale = 1) {
    const canvas = createCanvas(216 * scale, 192 * scale),
        g = canvas.getContext('2d');
    g.scale(scale, scale);
    g.lineCap = g.lineJoin = 'round';
    const ink = '#191c32',
        gold = '#ffbc43',
        red = '#dd2935',
        skin = '#ffcb91',
        white = '#fff5cf';
    function path(d, c, stroke = ink, w = 4) {
        const p = new Path2D(d);
        if (c) {
            g.fillStyle = c;
            g.fill(p);
        }
        if (stroke) {
            g.strokeStyle = stroke;
            g.lineWidth = w;
            g.stroke(p);
        }
    }
    const wood = '#b95024',
        iron = '#596482';
    if (name === 'cart') {
        path('M35 130L64 49H146L176 130Z', wood, ink, 7);
        path('M63 118L83 68H126L146 118Z', ink);
        path('M22 125H187V150H22Z', wood, ink, 7);
        path('M28 132H181', null, gold, 6);
        path('M18 69L53 25H154L188 69Z', red, ink, 8);
        path('M54 33L39 58H170L153 37Z', '#932031', null);
        path('M21 65H185', null, gold, 7);
        path('M76 41H133L105 81Z', gold, ink, 6);
        path('M94 48H116L105 63Z', red, null);
    } else if (name === 'wheel') {
        for (const [r, c] of [
            [34, ink],
            [28, wood],
            [19, ink],
            [9, gold],
        ]) {
            g.beginPath();
            g.arc(108, 96, r, 0, Math.PI * 2);
            g.fillStyle = c;
            g.fill();
        }
        path('M108 74V118M86 96H130', null, gold, 6);
    } else {
        path('M32 80H168V112H32Z', wood, ink, 6);
        path('M38 86H163', null, gold, 4);
        path('M54 78V114M127 78V114', null, ink, 10);
        path('M145 70L179 70L207 96L179 122H145Z', iron, ink, 7);
        path('M151 78H177L195 96H151Z', white, null);
        path('M154 72V120', null, gold, 7);
    }
    fs.writeFileSync('assets/resources/ram-' + name + '.png', canvas.toBuffer('image/png'));
}
for (const part of ['wheel', 'cart', 'beam']) draw(part);
