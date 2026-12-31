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
    const violet = '#573570',
        lilac = '#ce8cff';
    if (name === 'body') {
        path('M57 65L25 151L73 139L146 156L155 86Z', violet, ink, 7);
        path('M59 104L136 94L155 150L86 160Z', '#334962', ink, 7);
        path('M78 132L144 127L144 141L77 148Z', gold);
        path('M45 86Q43 37 92 17Q112 12 142 8L130 30Q166 48 154 99L97 126L51 107Z', violet, ink, 8);
        path('M55 71Q68 29 127 22Q92 33 77 62Z', lilac, null);
        path('M72 70Q98 53 149 63L144 99L108 112L67 95Z', skin, ink, 6);
        path('M85 75L103 82M137 73L124 81', null, ink, 7);
        path('M52 88L116 97L151 86L133 115L96 126Z', violet, ink, 6);
        path('M64 96L113 108L143 94', null, lilac, 6);
        path('M95 46L113 31L125 48L110 64Z', gold);
    } else if (name === 'boot') {
        path('M89 77H126L125 94L139 106L130 115H86Z', violet, ink, 7);
        path('M92 91H122', null, gold, 6);
    } else if (name === 'arc') {
        path('M108 16Q181 96 108 176', null, ink, 19);
        path('M108 16Q181 96 108 176', null, gold, 9);
        path('M128 79H160V113H128Z', violet, ink, 6);
        path('M133 90H155', null, white, 5);
    } else {
        path('M43 96H168', null, ink, 11);
        path('M43 96H168', null, white, 4);
        path('M148 80L186 96L148 112Z', lilac, ink, 5);
        path('M30 80L64 96L30 112Z', gold, ink, 5);
        path('M44 85H69V109H44Z', violet, ink, 5);
    }
    fs.writeFileSync('assets/resources/bow-' + name + '.png', canvas.toBuffer('image/png'));
}
for (const part of ['body', 'boot', 'arc', 'shaft']) draw(part);
