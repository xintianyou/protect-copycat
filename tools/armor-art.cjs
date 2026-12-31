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
    const steel = '#484258',
        bronze = '#bc672e',
        rim = '#ffe09a';
    if (name === 'body') {
        path('M44 93L78 76H139L173 97L162 155L108 171L50 156Z', steel, ink, 8);
        for (const y of [112, 133, 154]) path('M63 ' + (y - 10) + 'l45 10 44 -10', null, bronze, 7);
        path('M35 91L68 80L80 114L29 124Z M181 91L148 80L136 114L187 124Z', bronze, ink, 7);
        path('M55 54Q108 0 161 54L166 98L141 118L108 132L75 118L50 98Z', ink, ink, 7);
        path('M66 74L101 84L97 94L73 88Z M150 74L115 84L119 94L143 88Z', rim, null);
        path('M70 98L108 90L146 98L108 126Z', steel);
        path('M108 95V116M92 99V108M124 99V108', null, bronze, 6);
        path('M45 74Q55 21 108 21Q161 21 171 74L108 62Z', steel, ink, 8);
        path('M52 66L108 53L164 66', null, gold, 7);
        path('M91 27Q102 0 140 12L121 31Z', red, ink, 5);
        path('M87 31L108 42L129 31L108 84Z', gold, ink, 5);
        path('M100 45L108 49L108 66Z', white, null);
    } else if (name === 'shield') {
        path('M53 43L108 31L163 43V135L108 162L53 135Z', bronze, ink, 8);
        path('M64 53L108 43L152 53V126L108 148L64 126Z', steel, rim, 5);
        path('M75 66L108 81L141 66L126 112L108 133L90 112Z', gold, ink, 6);
        path('M88 87L102 94L95 101Z M128 87L114 94L121 101Z', ink, null);
        path('M108 93L118 112L108 121L98 112Z', red);
    } else if (name === 'hammer') {
        path('M101 47H115V148H101Z', bronze, ink, 6);
        path('M68 18H148V61H68Z', steel, ink, 8);
        path('M77 18V61M139 18V61', null, gold, 9);
        path('M108 21L124 39L108 55L92 39Z', bronze);
        path('M89 84H127V110H89Z', steel, ink, 7);
        path('M94 90H122', null, rim, 5);
    } else {
        path('M87 75H130L136 113H79L80 98L88 93Z', steel, ink, 7);
        path('M90 87H128', null, gold, 6);
    }
    fs.writeFileSync('assets/resources/armor-' + name + '.png', canvas.toBuffer('image/png'));
}
for (const part of ['body', 'shield', 'hammer', 'boot']) draw(part);
