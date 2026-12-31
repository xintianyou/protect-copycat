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
    const iron = '#383247',
        bronze = '#a74f21';
    if (name === 'body') {
        path('M51 101L108 75L168 101L177 148L108 165L41 149Z', iron, ink, 7);
        path('M44 89L86 112L58 138L14 119L26 93Z M171 89L130 112L158 138L202 119L190 93Z', gold, ink, 7);
        path('M32 99L65 112L52 124L28 114Z M184 99L151 112L164 124L188 114Z', bronze);
        path('M61 132L108 139L153 132L148 149L108 158L68 149Z', red);
        path('M95 145L108 133L121 145L108 158Z', gold);
        path('M54 56Q105 21 162 56L157 100L108 132L58 98Z', skin, ink, 7);
        path('M53 76L76 91L107 85L140 91L163 76L155 107L108 137L58 107Z', ink);
        path('M89 98L108 93L127 98L109 104Z', white, null);
        path('M73 67L96 77M143 67L120 77', null, ink, 9);
        path('M47 69Q54 19 109 20Q162 20 169 69L108 56Z', red, ink, 7);
        path('M98 46L50 31L22 8Q26 56 85 61Z M118 46L166 31L194 8Q190 56 131 61Z', gold, ink, 6);
        path('M78 37L108 8L138 37L108 69Z', gold, ink, 6);
        path('M96 38L108 22L120 38L108 55Z', red);
    } else if (name === 'cape') {
        path('M46 51L154 39L207 149L168 135L184 174L99 145L14 164L39 120L7 131Z', red, ink, 6);
        path('M43 145L92 74L78 133L116 111L167 154L93 138Z', '#87243a', null);
        path('M26 153L98 137L175 164', null, gold, 6);
    } else if (name === 'boot') {
        path('M79 75H130L141 112L76 116Z', iron, ink, 6);
        path('M85 86H128', null, gold, 8);
    } else {
        path('M101 25H115V164H101Z', bronze, ink, 6);
        path('M104 36L58 9Q71 37 45 72L104 55L161 72Q142 39 156 9Z', '#a2bfd1', ink, 7);
        path('M74 28L110 40L143 28L143 52L108 45L68 53Z', iron);
        path('M92 41L108 16L123 41L108 62Z', gold);
        path('M89 83H127V111H89Z', gold, ink, 6);
        path('M95 91H119', null, white, 5);
    }
    fs.writeFileSync('assets/resources/chief-' + name + '.png', canvas.toBuffer('image/png'));
}
for (const part of ['body', 'boot', 'cape', 'axe']) draw(part);
