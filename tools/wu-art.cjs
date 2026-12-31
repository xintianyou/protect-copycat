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
    const orange = '#ed701e',
        brown = '#66332a',
        jade = '#168b84';
    function blade(hand = true) {
        path('M85 90H132V102H85Z', brown);
        path('M130 85L176 81Q195 79 203 65Q204 95 176 102L130 105Z', '#92c5dc');
        path('M132 98Q181 100 199 78Q192 101 170 102L132 104Z', white, null);
        path('M128 79L137 82L135 109L125 113Z', gold);
        path('M88 88L96 96L88 104L80 96Z', gold);
        if (hand) {
            path('M94 99L97 86Q110 77 119 88L121 101L111 110L99 108Z', skin);
            path('M101 89L102 94M109 87L110 93', null, '#ad512b', 2);
        }
    }
    function legs() {
        path('M71 127H143L158 159L174 166L172 177H124L106 149L90 177H39L38 165L56 157Z', ink);
        for (const x of [71, 139]) {
            g.save();
            g.translate(x, 149);
            path('M-14 -12L15 -6L13 10L-15 8Z', white);
            path('M-13 -6L13 5M-11 5L10 -5', null, brown, 3);
            g.restore();
        }
        path('M43 172H86M128 172H168', null, gold, 4);
    }
    function body() {
        path('M66 51L37 43L46 61L21 71L49 78L30 104L79 93L155 99L173 71L150 74L163 42Z', ink);
        path('M74 37Q39 35 19 12L25 35L7 40Q29 57 67 51M62 46L18 58L29 67L11 85Q50 77 62 46', red);
        path('M79 84L135 83L167 108L140 119L155 145L112 138L104 125L91 147L50 141L68 116L43 111Z', orange);
        path('M75 86L105 112L132 86L121 120H88Z', skin);
        for (const x of [0, 1]) {
            g.save();
            if (x) {
                g.translate(210, 0);
                g.scale(-1, 1);
            }
            path('M77 87L49 95L42 113L65 121L86 108Z', skin);
            path('M60 101L73 110L66 116L54 110Z', brown, null);
            path('M65 132L81 135L60 138M71 124L86 129', null, ink, 4);
            g.restore();
        }
        path('M66 114L141 111L145 125L66 129Z', jade);
        path('M98 110H117V128H98Z', gold);
        path('M57 49Q53 6 95 14L112 5L111 15Q161 6 158 55L148 80L69 78Z', ink);
        path('M65 49Q62 85 97 93L119 95Q154 88 149 50Z', skin);
        path('M54 36Q98 24 158 33L156 51Q112 44 56 56Z', red);
        path('M60 40Q107 30 152 37', null, '#ff8d38', 3);
        path('M98 33L112 26L128 33L126 47L112 54L99 48Z', gold);
        path('M106 37L118 42M118 36L106 44', null, brown, 3);
        path('M59 52L82 47L70 73ZM139 46L154 49L150 67Z', ink);
        for (const [x, s] of [
            [91, 1],
            [132, -1],
        ]) {
            g.save();
            g.translate(x, 66);
            g.scale(s, 1);
            path('M-13 -6L13 0L6 9Q-12 12 -13 -6Z', white, ink, 2);
            path('M2 0L2 6', null, ink, 8);
            path('M-15 -11L12 -2', null, ink, 6);
            g.restore();
        }
        path('M94 83L120 80L113 89L100 89Z', white, ink, 3);
        path('M78 78L86 80M134 78L141 76', null, '#cc5a30', 3);
    }
    function arm(x, y, angle, hand = true) {
        g.save();
        g.translate(x, y);
        g.rotate((angle * Math.PI) / 180);
        g.translate(-108, -96);
        blade(hand);
        g.restore();
    }
    if (name === 'wu-skill') {
        path('M108 7L197 96L108 185L19 96Z', red, gold, 8);
        arm(84, 126, -49, false);
        arm(132, 126, -131, false);
    } else if (name === 'wu-blade') blade();
    else if (name === 'wu-body') body();
    else if (name === 'wu-legs') legs();
    else if (name === 'wu-face') {
        g.beginPath();
        g.arc(108, 96, 92, 0, 2 * Math.PI);
        g.clip();
        g.translate(108, 96);
        g.scale(1.62, 1.62);
        g.translate(-107, -59);
        body();
    } else {
        legs();
        body();
        arm(54, 112, -100);
        arm(157, 112, -69);
    }
    fs.writeFileSync(
        name === 'design' ? 'docs/prod/03-1/wu/design.png' : 'assets/resources/' + name + '.png',
        canvas.toBuffer('image/png'),
    );
    return canvas;
}
module.exports = () => {
    for (const name of ['wu-legs', 'wu-body', 'wu-blade', 'wu-skill']) draw(name);
    draw('wu-face', 2);
    draw('design', 4);
    return draw('unit2');
};
if (require.main === module) module.exports();
