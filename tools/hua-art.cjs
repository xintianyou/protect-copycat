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
    const jade = '#097875',
        mint = '#69f2ce',
        blue = '#24405e';
    function legs() {
        path('M72 127L132 126L155 158L171 166L169 177H120L101 149L84 177H33L32 165L50 157Z', blue);
        path('M47 157L62 140L85 150L74 165ZM113 148L135 138L152 157L130 163Z', jade);
        path('M39 171L78 171M127 171H165', null, gold, 4);
    }
    function body() {
        path('M86 87Q55 103 14 74L23 97L9 105Q35 127 71 108L30 142L80 129Z', jade);
        path('M20 101Q40 113 70 101', null, mint, 4);
        for (const x of [0, 11, 22]) {
            g.save();
            g.translate(x, 0);
            path('M61 115L20 49L34 55L45 72L38 70L65 111Z', white, ink, 3);
            g.restore();
        }
        path('M65 80H122L140 103L127 119L147 145L115 147L100 128L80 152L46 140L65 116L48 98Z', jade);
        path('M72 88L91 83L123 113L113 121ZM87 118L117 83L130 95L102 121Z', white);
        path('M60 116H128V128H60Z', blue);
        path('M85 122L98 111L113 122L98 134Z', gold);
        path('M64 130L56 139L78 146M121 133L131 142', null, mint, 4);
        path('M72 30Q31 35 38 67L25 62Q24 88 50 90L43 100Q74 96 82 59Z', ink);
        path('M56 54Q53 13 98 14Q149 10 150 54L135 81L73 83Z', ink);
        path('M70 46Q61 83 94 91Q122 100 140 77L141 46Z', skin);
        path('M65 50L74 76L89 46L95 60L110 45L143 60L138 32Z', ink);
        path('M53 40L63 22L92 14L120 21L146 36L144 49L102 40L54 55Z', jade);
        path('M59 46L102 34L142 42', null, mint, 5);
        path('M107 28Q94 1 51 5L63 15L44 13Q57 30 98 34Z', red);
        path('M57 11L101 28', null, '#ffae5b', 3);
        path('M94 34L108 18L123 34L109 49Z', gold);
        path('M104 34L109 28L114 34L109 40Z', jade, null);
        for (const [x, d] of [
            [92, 1],
            [128, -1],
        ]) {
            g.save();
            g.translate(x, 66);
            g.scale(d, 1);
            path('M-13 -5L9 -2Q3 15 -10 5Z', white, ink, 2);
            path('M0 -1V5', null, ink, 7);
            path('M-13 -10L9 -5', null, ink, 4);
            g.restore();
        }
        path('M104 81Q111 85 117 79', null, ink, 3);
        path('M63 60L70 80L62 87L56 71Z', gold);
    }
    function hand() {
        path('M72 85L99 84L110 101L81 111Z', jade);
        path('M88 83L96 82L102 106L92 107Z', gold);
        path('M98 94L104 84L119 87L121 101L111 108L99 105Z', skin);
    }
    function bow() {
        path(
            'M75 29Q105 32 113 76L119 96L113 117Q106 158 75 163Q95 143 99 114L103 96L99 76Q95 50 75 29Z',
            gold,
        );
        path('M88 40Q103 53 105 73M88 152Q103 139 105 119', null, white, 3);
        path('M99 77H116V115H99Z', red);
        hand();
    }
    function arrow() {
        path('M52 93L147 93L146 86L170 96L146 106L147 99L52 99Z', white, ink, 3);
        path('M68 96L54 85H40L47 96L40 107H54Z', red, ink, 3);
        path('M73 96H149', null, gold, 3);
    }
    function at(x, y, fn) {
        g.save();
        g.translate(x - 108, y - 96);
        fn();
        g.restore();
    }
    if (name === 'hua-skill') {
        path('M108 6L199 96L108 186L17 96Z', jade, gold, 8);
        g.translate(108, 96);
        g.rotate(-0.72);
        g.scale(1.37, 1.37);
        g.translate(-108, -96);
        path('M68 75H120M66 117H113', null, mint, 5);
        arrow();
    } else if (name === 'hua-face') {
        g.beginPath();
        g.arc(108, 96, 92, 0, Math.PI * 2);
        g.clip();
        g.translate(108, 96);
        g.scale(1.55, 1.55);
        g.translate(-100, -58);
        body();
    } else if (name === 'hua-body') body();
    else if (name === 'hua-legs') legs();
    else if (name === 'hua-bow') bow();
    else if (name === 'hua-arrow') arrow();
    else if (name === 'hua-hand') hand();
    else {
        legs();
        body();
        path('M129 43L78 110L129 177', null, white, 3);
        at(162, 110, bow);
        at(134, 110, arrow);
        at(78, 110, hand);
    }
    fs.writeFileSync(
        name === 'design' ? 'docs/prod/03-1/hua/design.png' : 'assets/resources/' + name + '.png',
        canvas.toBuffer('image/png'),
    );
    return canvas;
}
module.exports = () => {
    for (const n of ['hua-legs', 'hua-body', 'hua-bow', 'hua-hand', 'hua-arrow', 'hua-skill']) draw(n);
    draw('hua-face', 2);
    draw('design', 4);
    return draw('unit3');
};
if (require.main === module) module.exports();
