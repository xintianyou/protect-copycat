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
    const iron = '#45516a',
        fire = '#fa601e',
        bronze = '#99402a';
    function legs() {
        path('M51 130H143L163 157L182 166L181 178H126L98 149L79 178H20L23 164L44 156Z', ink);
        path('M43 149L78 157L72 166L38 160ZM121 157L151 148L161 160L130 165Z', bronze);
        path('M27 173H73M133 173H177', null, gold, 4);
    }
    function body() {
        path('M87 82Q61 99 10 77L27 107L10 128L40 126L27 149L87 132Z', red);
        path('M59 85H130L149 115L139 128L153 149L116 145L100 134L83 150L39 144L56 124L39 114Z', iron);
        path('M70 88L97 111L123 86L137 98L103 126L62 101Z', gold);
        path('M53 120H139L143 134H50Z', bronze);
        path('M85 128L100 115L115 128L100 139Z', gold);
        for (const x of [50, 139]) {
            g.save();
            g.translate(x, 106);
            path('M-24 11L-19 -12L2 -20L22 -10L28 7L6 15Z', gold);
            path('M-18 5L1 -10L20 4L6 10Z', red);
            g.restore();
        }
        path('M86 28Q54 29 41 12L43 24L15 13Q19 35 40 37L28 43Q64 53 86 28Z', fire);
        path('M54 18L78 22L95 39L58 29Z', red);
        path('M52 63Q50 22 94 22Q141 13 149 52L159 85L137 95L62 91L40 81Z', iron);
        path('M65 53L137 45L138 69Q135 96 104 99Q66 91 65 53Z', skin);
        path(
            'M46 47L66 31L84 28L87 17L103 10L117 21L116 27L135 32L151 48L143 62L114 52L106 63L94 54L55 64Z',
            gold,
        );
        path('M56 47L83 33L96 48L67 54ZM117 48L123 32L145 47L141 54Z', bronze);
        path('M92 29L102 17L113 28L105 48Z', red);
        path('M55 65L60 83M147 61L151 80', null, gold, 5);
        for (const [x, d] of [
            [87, 1],
            [125, -1],
        ]) {
            g.save();
            g.translate(x, 69);
            g.scale(d, 1);
            path('M-13 -4L11 0L7 8L-9 8Z', white, ink, 2);
            path('M2 0V6', null, ink, 7);
            path('M-15 -9L12 -3', null, ink, 6);
            g.restore();
        }
        path('M68 77L87 85L106 79L123 84L139 74L135 98L119 96L110 113L91 99L73 100Z', bronze);
        path('M87 91L106 85L125 90M97 96L108 103', null, fire, 4);
    }
    function mace() {
        path('M74 79L83 71H135L144 81V111L134 121H80L71 110Z', iron);
        for (const y of [-1, 1]) {
            g.save();
            g.translate(0, 96);
            g.scale(1, y);
            for (const x of [86, 108, 130]) {
                g.save();
                g.translate(x, 0);
                path('M-8 -20L1 -36L8 -20Z', white, ink, 3);
                g.restore();
            }
            g.restore();
        }
        path('M139 86L155 96L139 106Z', white);
        path('M74 72H84V120H74ZM128 72H138V120H128Z', gold);
        path('M89 96L106 80L122 96L106 112Z', ink);
        path('M96 96L106 86L116 96L106 106Z', fire);
        path('M70 81H77V111H70Z', bronze);
    }
    function shaft() {
        path('M9 89H207V103H9Z', bronze);
        path('M12 93H203', null, gold, 3);
    }
    function fist() {
        path('M91 97L97 82L113 81L125 94L118 109L100 111Z', skin);
        path('M101 87L102 94M110 86L111 93', null, bronze, 3);
    }
    function at(x, y, a, fn, scale = 1) {
        g.save();
        g.translate(x, y);
        g.rotate(a);
        g.scale(scale, scale);
        g.translate(-108, -96);
        fn();
        g.restore();
    }
    if (name === 'qin-skill') {
        path('M108 6L198 96L108 186L18 96Z', red, gold, 8);
        path('M66 147L106 99', null, ink, 18);
        path('M66 147L106 99', null, gold, 8);
        at(120, 83, -0.85, mace, 1.12);
    } else if (name === 'qin-face') {
        g.beginPath();
        g.arc(108, 96, 92, 0, Math.PI * 2);
        g.clip();
        at(114, 148, 0, body, 1.49);
    } else if (name === 'qin-body') body();
    else if (name === 'qin-legs') legs();
    else if (name === 'qin-mace') mace();
    else if (name === 'qin-shaft') shaft();
    else if (name === 'qin-fist') fist();
    else if (name === 'qin-rock') {
        path('M50 74L111 30L164 60L178 116L131 160L60 137Z', '#966446', ink, 12);
        path('M55 76L111 38L159 63L110 91Z', '#ffd07f', null);
        path('M110 96L166 75L170 112L130 149Z', '#583644', null);
    } else {
        legs();
        body();
        at(111, 113, -0.62, shaft, 0.65);
        at(175, 72, -0.62, mace, 0.87);
        at(85, 131, 0, fist);
        at(129, 100, 0, fist);
    }
    fs.writeFileSync(
        name === 'design' ? 'docs/prod/03-1/qin/design.png' : 'assets/resources/' + name + '.png',
        canvas.toBuffer('image/png'),
    );
    return canvas;
}
module.exports = () => {
    for (const n of ['qin-legs', 'qin-body', 'qin-fist', 'qin-mace', 'qin-shaft', 'qin-rock', 'qin-skill'])
        draw(n);
    draw('qin-face', 2);
    draw('design', 4);
    return draw('unit13');
};
if (require.main === module) module.exports();
