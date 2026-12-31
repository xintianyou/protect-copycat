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
    const plum = '#702e81',
        silk = '#b54294';
    if (name === 'body') {
        path('M60 92L108 77L156 92L164 151L108 164L48 151Z', plum, ink, 7);
        path('M54 106L108 131L163 106L156 128L108 150L59 129Z', gold);
        path('M40 80L78 91L72 121L31 113Z M176 80L138 91L144 121L185 113Z', gold, ink, 7);
        path('M56 63Q57 115 107 112Q154 111 156 63Z', skin, ink, 7);
        path('M72 72L94 81M139 72L118 81', null, ink, 8);
        path('M62 86L106 94L151 86L129 111L107 121L81 110Z', ink);
        path('M48 70Q58 23 106 22Q154 23 165 70L108 59Z', plum, ink, 7);
        path(
            'M65 49L37 23L49 56L85 68L107 51L128 68L165 56L177 23L147 49L123 41L107 19L89 41Z',
            gold,
            ink,
            5,
        );
        path('M94 49L107 34L120 49L107 68Z', red);
        path('M104 43L110 48L104 53Z', white, null);
    } else if (name === 'cape') {
        path('M50 50L149 46Q168 99 207 135L172 131L192 153L91 152L22 134L42 107Z', plum, ink, 7);
        path('M125 64L175 125L145 113L160 140L103 122Z', silk, null);
        path('M50 133L179 148', null, gold, 6);
    } else if (name === 'boot') {
        path('M87 77H127L133 113H81L80 99L90 95Z', ink);
        path('M91 83H126', null, gold, 7);
    } else {
        path('M101 64L115 64V135H101Z', red, ink, 6);
        path('M89 78L92 33L123 5L118 77Z', '#a6c8e6', ink, 6);
        path('M96 64L97 36L115 19Z', white, null);
        path('M82 70H133L127 83H87Z', gold);
        path('M90 85H126V110H90Z', gold, ink, 6);
        path('M97 92H117', null, white, 5);
    }
    fs.writeFileSync('assets/resources/elite-' + name + '.png', canvas.toBuffer('image/png'));
}
for (const part of ['body', 'cape', 'boot', 'blade']) draw(part);
