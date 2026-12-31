// Original Lin Chong artwork. Shared 216 × 192 registration, spear pivot at canvas centre.
const { createCanvas, Path2D } = require('@napi-rs/canvas');
const fs = require('node:fs');
function draw(name, scale = 1) {
    const canvas = createCanvas(216 * scale, 192 * scale),
        g = canvas.getContext('2d');
    g.scale(scale, scale);
    g.lineCap = g.lineJoin = 'round';
    const ink = '#191c32',
        blue = '#1559a0',
        sky = '#60dffa',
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
    function spear() {
        path('M12 92H176V100H12Z', '#a54328');
        path('M15 94H170', null, gold, 2);
        path('M168 93Q154 78 132 84L145 90L131 97L149 98L136 112Q161 110 168 98Z', red);
        path('M166 96L177 85L210 96L177 107Z', white);
        path('M171 96H204L178 103Z', sky, null);
        path('M160 87H169V105H160Z', gold);
        for (const x of [78, 132]) {
            g.save();
            g.translate(x, 96);
            path('M-11 0Q-12 -14 2 -12Q14 -11 11 3L6 12H-7Z', skin);
            path('M-10 3L8 1', null, '#be623d', 3);
            g.restore();
        }
    }
    if (name === 'lin-skill') {
        path('M108 8L196 96L108 184L20 96Z', blue, gold, 8);
        g.translate(108, 96);
        g.rotate(-0.68);
        g.scale(1.18, 1.18);
        g.translate(-121, -96);
        path('M48 70L150 78M39 120L149 114', null, sky, 6);
        spear();
    } else if (name === 'lin-pike') spear();
    else if (name === 'lin-legs') {
        path('M65 125H126L149 160Q166 161 162 176H117L98 148L78 176H34Q30 166 46 159Z', ink);
        path('M48 159L63 136L84 148L74 164ZM113 145L130 139L145 160L121 163Z', blue);
        path('M41 171H72M123 171H156', null, gold, 4);
    } else {
        if (name === 'lin-face') {
            g.translate(108, 99);
            g.scale(1.52, 1.52);
            g.translate(-97, -64);
        } else if (name !== 'lin-body') {
            const legs = draw('lin-legs');
            g.drawImage(legs, 0, 0, 216, 192);
        }
        path('M89 89Q46 87 15 57L22 83L6 90Q32 116 71 109L28 141Q69 148 94 119Z', red);
        path('M66 84L118 83L144 116L125 126L141 149L111 145L95 129L79 151L44 144L60 122L41 110Z', blue);
        path('M65 95L107 131L121 96L108 87L97 110L78 88Z', white);
        path('M54 119L125 115L127 128L52 132Z', '#632939');
        path('M83 116L99 111L110 123L97 136L81 130Z', gold);
        for (const x of [58, 125]) {
            g.save();
            g.translate(x, 98);
            path('M-23 8Q-20 -18 1 -17L20 -6L23 10L0 17Z', sky);
            path('M-21 5L1 -3L20 4L23 12L0 18Z', blue);
            path('M-20 7L0 13L20 8', null, gold, 4);
            g.restore();
        }
        path('M51 56Q33 21 81 17Q97 0 122 19Q157 24 143 63L133 83L62 87Z', ink);
        path('M60 47Q50 73 74 88Q100 105 130 87Q147 76 137 43Z', skin);
        path('M66 52L79 69L83 44L116 43L127 59L126 41L144 51L137 29L64 31Z', ink);
        path('M48 34Q97 19 144 32L145 46Q103 37 49 51Z', blue);
        path('M52 39Q94 26 140 36', null, sky, 4);
        path('M98 35L111 21L124 35L111 47Z', gold);
        path('M58 37L36 15L39 34L14 29L48 54Z', red);
        for (const [x, s] of [
            [94, 1],
            [125, -1],
        ]) {
            g.save();
            g.translate(x, 65);
            g.scale(s, 1);
            path('M-14 -5L9 0Q3 14 -11 7Z', white, ink, 2);
            path('M-2 0V6', null, ink, 7);
            path('M-15 -10L9 -2', null, ink, 5);
            g.restore();
        }
        path('M98 82Q109 73 121 82M102 91L109 98L116 91', null, ink, 4);
        if (name === 'lin-face') {
            g.setTransform(scale, 0, 0, scale, 0, 0);
            g.globalCompositeOperation = 'destination-in';
            g.beginPath();
            g.arc(108, 96, 91, 0, Math.PI * 2);
            g.fill();
        } else if (name !== 'lin-body') {
            g.save();
            g.translate(110, 113);
            g.rotate(-0.32);
            g.translate(-108, -96);
            spear();
            g.restore();
        }
    }
    fs.writeFileSync(
        name === 'design' ? 'docs/prod/03-1/lin/design.png' : 'assets/resources/' + name + '.png',
        canvas.toBuffer('image/png'),
    );
    return canvas;
}
module.exports = () => {
    for (const n of ['lin-body', 'lin-pike', 'lin-skill']) draw(n);
    draw('lin-face', 2);
    draw('design', 4);
    return draw('unit1');
};
if (require.main === module) module.exports();
