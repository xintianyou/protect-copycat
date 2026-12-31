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
    const jade = '#19746c',
        mint = '#69ebc1';
    if (name === 'body') {
        path('M59 94L150 95L157 150L104 165L48 149Z', jade, ink, 7);
        path('M70 103L148 142M145 100L65 143', null, ink, 12);
        path('M54 137L150 129L148 145L52 151Z', gold);
        path('M58 74Q60 14 111 22Q165 21 166 76L148 112L86 114Z', ink, ink, 6);
        path('M69 57L38 24L93 36L79 10L133 30L166 20L155 55Z', jade, ink, 6);
        path('M67 65L159 60L152 94L82 99Z', skin);
        path('M89 72L108 80M151 70L134 79', null, ink, 7);
        path('M57 50L158 43L171 63L55 71Z', mint, ink, 6);
        path('M107 43L128 39L134 65L110 68Z', gold);
        path('M65 83L125 96L164 83L143 118L91 122Z', jade, ink, 6);
        path('M77 98L131 110', null, mint, 5);
    } else if (name === 'scarf') {
        path('M180 84L116 69L17 82L50 96L9 115L109 106L170 122Z', red, ink, 7);
        path('M62 85L119 78L163 93Z', gold, null);
    } else if (name === 'boot') {
        path('M89 75H125V94L142 110L86 112Z', ink);
        path('M90 88H125', null, mint, 7);
    } else {
        path('M102 99L140 70Q175 55 198 18Q196 78 122 111Z', white, ink, 7);
        path('M134 92L186 48Q177 77 134 92Z', mint, null);
        path('M76 118L119 84', null, ink, 16);
        path('M106 72L138 110', null, gold, 10);
        path('M90 86H116V111H90Z', jade, ink, 6);
    }
    fs.writeFileSync('assets/resources/dash-' + name + '.png', canvas.toBuffer('image/png'));
}
for (const part of ['body', 'boot', 'scarf', 'saber']) draw(part);
