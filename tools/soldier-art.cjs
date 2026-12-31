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
    const iron = '#526687',
        light = '#9dbcd0';
    if (name === 'foot-body') {
        path('M78 102L136 102L153 156Q110 174 63 156Z', iron, ink, 7);
        path('M73 122L141 122L145 143L69 143Z', '#392535');
        path('M98 123H117V141H98Z', gold);
        path('M69 144L146 144L149 153Q109 165 66 153Z', '#303953');
        path('M60 66Q52 119 108 119Q165 119 156 66Z', skin, ink, 7);
        path('M73 95Q103 121 144 94Q130 121 91 112Z', '#ed9059', null);
        for (const x of [86, 128]) {
            g.save();
            g.translate(x, 0);
            path('M-6 79Q0 72 6 79V91Q0 100 -6 91Z', ink);
            path(x === 86 ? 'M-12 73L11 82' : 'M-11 82L12 73', null, ink, 7);
            g.restore();
        }
        path('M99 105L115 103', null);
        path('M54 70Q54 24 108 22Q161 25 162 70L152 79L108 69L64 79Z', iron, ink, 7);
        path('M62 58Q78 16 134 35Q99 31 86 55Z', light, null);
        path('M59 64L154 64', null, '#cadde1', 6);
        path('M93 32H123L116 69L108 78L99 69Z', gold);
        path('M101 38H110L106 63Z', white, null);
    } else if (name === 'foot-boot') {
        path('M88 79H119L126 107Q108 116 85 109Q77 99 90 94Z', '#343651', ink, 7);
        path('M91 87H118', null, light, 5);
    } else if (name === 'foot-shield') {
        path('M108 49L141 67L137 109L108 143L79 109L75 67Z', iron, ink, 7);
        path('M108 60L130 73L127 103L108 127L89 103L86 73Z', '#293652', light, 5);
        path('M108 74L123 91L108 111L93 91Z', gold);
    } else {
        path('M103 44H113V173H103Z', '#bd6636', ink, 6);
        path('M108 4L122 36L108 52L94 36Z', light, ink, 6);
        path('M108 14L117 35L108 43Z', white, null);
        path('M101 48L117 48L134 72L113 64L104 73Z', red);
        path('M93 86Q108 75 123 86L121 106Q106 116 92 104Z', skin, ink, 6);
    }
    fs.writeFileSync('assets/resources/' + name + '.png', canvas.toBuffer('image/png'));
}
for (const part of ['body', 'shield', 'boot', 'spear']) draw('foot-' + part);
