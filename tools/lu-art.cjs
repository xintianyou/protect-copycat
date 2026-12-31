// Original vector layers in the 216 x 192 battle coordinate system.
const { createCanvas, Path2D } = require('@napi-rs/canvas');
const fs = require('node:fs');
const ink = '#241a29',
    gold = '#ffc449',
    light = '#fff1a1',
    red = '#d93921',
    teal = '#125063';
function render(file, scale, bust = false, part = '') {
    const canvas = createCanvas(216 * scale, 192 * scale),
        g = canvas.getContext('2d');
    g.scale(scale, scale);
    g.lineJoin = g.lineCap = 'round';
    function paint(shape, color, line = ink, w = 4) {
        if (color) {
            g.fillStyle = color;
            g.fill(shape);
        }
        if (line) {
            g.strokeStyle = line;
            g.lineWidth = w;
            g.stroke(shape);
        }
    }
    const path = (d, ...args) => paint(new Path2D(d), ...args);
    function oval(x, y, a, b, ...args) {
        const p = new Path2D();
        p.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
        paint(p, ...args);
    }
    function shade(y, h, ...colors) {
        const c = g.createLinearGradient(0, y, 0, y + h);
        colors.forEach((v, i) => c.addColorStop(i / (colors.length - 1), v));
        return c;
    }
    const skin = shade(14, 57, '#fff1ac', '#ffb35e', '#df6435');
    function legs() {
        oval(108, 160, 70, 10, '#10243479', null);
        path('M56 125L142 122L152 154Q168 166 142 165L121 164L102 138L83 163Q28 171 52 150Z', '#30283d');
        path('M49 151L76 148L71 155L46 158M126 148L149 144L153 151L131 155', '#72969a', null);
        path('M44 161Q55 164 79 159M124 159L155 162', null, light, 3);
    }
    function robe() {
        path('M93 103Q33 87 9 121L32 118L20 135Q51 136 93 103Z', red);
        path(
            'M54 63Q98 42 135 61L157 74L128 107L155 135L115 149L101 128L79 151L37 137L67 104Z',
            shade(65, 80, '#ffea79', '#f68a18', '#b53018'),
            ink,
            5,
        );
        path('M128 62L80 107L63 101L105 57M89 113L70 143L43 134L67 108', teal);
        path('M50 133L68 138L83 119M116 141L141 133L132 125', null, gold, 3);
        path('M116 111Q154 118 158 147L143 138L145 151L108 116Z', red);
        path('M63 99Q100 112 133 97L135 111Q95 125 60 111Z', red);
        path('M87 110L101 101L114 111L101 121Z', gold, ink, 3);
    }
    function staff() {
        path('M146 158L176 44', null, ink, 15);
        path('M146 158L176 44', null, '#963e22', 7);
        path('M145 155L174 46', null, gold, 2);
        path(
            'M156 7Q170 48 207 18Q204 54 174 51Q145 46 156 7Z',
            shade(14, 36, '#ffffe2', '#c7fcff', '#4a8da5'),
            ink,
            5,
        );
        path('M157 17Q178 53 203 26Q187 44 170 36Z', '#ffffff', null);
        path('M160 43L188 50L184 60L157 53Z', gold);
        path('M164 58Q157 70 137 65L147 74L134 79Q159 81 170 62Z', red, ink, 3);
        oval(145, 158, 6, 6, gold, ink, 3);
    }
    function face() {
        for (const x of [57, 134]) {
            oval(x, 54, 10, 13, '#ef8448');
            oval(x, 66, 6, 7, gold, ink, 2);
        }
        path('M56 51C44 -7 137 -10 136 43Q138 76 95 78Q63 78 56 51Z', skin, ink, 5);
        path('M60 29Q72 6 102 13Q80 14 71 29Z', '#fffad9', null);
        path('M112 15Q139 36 115 60L133 53Q139 29 112 15', '#d8753a', null);
        for (const x of [80, 90, 100]) oval(x, 26, 2.5, 2.5, '#ac4726', null);
        path(
            'M55 44Q65 56 78 55L91 51L106 56Q125 56 136 40L134 62L140 59L129 75L131 80L112 80L102 90L91 84L77 87L76 81L57 74L61 68L52 61Z',
            ink,
            ink,
            2,
        );
        path('M61 58L72 68L61 65L78 76L74 70L86 76M110 72L125 63L121 69L131 66L117 76', '#514056', null);
        for (const [x, s] of [
            [88, -1],
            [95, 1],
        ]) {
            g.save();
            g.translate(x, 0);
            g.scale(s, 1);
            path('M1 44L22 36Q22 56 6 52Z', '#fffbe5', ink, 2);
            oval(10, 45, 5, 6, ink, null);
            oval(12, 44, 1.6, 1.6, 'white', null);
            path('M0 47L-2 38L28 30L22 39Z', ink, null);
            g.restore();
        }
        path('M85 53L92 48L98 54L90 56Z', '#f48b44', null);
        path('M76 61Q91 64 110 57Q94 79 76 61Z', '#fff9d7', null);
    }
    function beads() {
        for (const [x, y] of [
            [56, 73],
            [136, 73],
            [62, 84],
            [130, 85],
            [73, 92],
            [119, 93],
            [86, 96],
            [105, 97],
            [95, 99],
        ]) {
            oval(x, y, 8, 8, x === 95 ? gold : shade(y - 7, 14, '#bc4c29', '#491d28'), ink, 3);
            oval(x - 2, y - 3, 3, 2, light, null);
        }
    }
    function arms(hands = true) {
        path('M55 62Q25 54 21 91L40 108L65 91Z', gold);
        path('M134 66Q153 63 162 90L146 107L126 94Z', '#fa941b');
        if (hands) for (const x of [40, 153]) fist(x);
    }
    function fist(x) {
        oval(x, 95, 22, 21, teal);
        oval(x, 94, 18, 17, gold, ink, 2);
        path(
            `M${x - 14} 102q-7 -23 6 -23h16q12 0 10 18q-1 14 -25 10Z`,
            shade(79, 28, '#ffe399', '#ef7638'),
            ink,
            4,
        );
        path(`M${x - 10} 92h15m-13 7h10`, null, '#a74229', 2.5);
    }
    if (part === 'skill') {
        path('M108 6L198 96L108 186L18 96Z', teal, gold, 8);
        path('M47 102L69 119L77 108L86 144L55 133L66 131Z', light, ink, 2);
        g.translate(108, 96);
        g.rotate(0.38);
        g.scale(0.88, 0.88);
        g.translate(-163, -88);
        staff();
    } else if (part === 'legs') legs();
    else if (part === 'body') {
        robe();
        arms(false);
        g.save();
        g.translate(10, 9);
        g.scale(0.9, 0.9);
        face();
        g.restore();
        beads();
    } else if (part === 'staff') {
        // Grip is the rotation pivot, centered in the untrimmed frame.
        g.translate(-45, 1);
        staff();
        fist(153);
    } else if (part === 'fist') {
        g.translate(68, 1);
        fist(40);
    } else if (bust) {
        // Recompose shoulders and weapon around a larger face.
        g.translate(8, 8);
        g.scale(0.92, 0.92);
        g.save();
        g.translate(-38, -5);
        g.scale(1.46, 1.46);
        const mask = new Path2D();
        mask.ellipse(98, 57, 71, 71, 0, 0, Math.PI * 2);
        g.clip(mask);
        robe();
        arms();
        face();
        beads();
        g.restore();
        g.translate(27, 52);
        g.scale(0.85, 0.85);
        staff();
    } else {
        legs();
        robe();
        staff();
        arms();
        g.save();
        g.translate(10, 9);
        g.scale(0.9, 0.9);
        face();
        g.restore();
        beads();
    }
    fs.writeFileSync(file, canvas.toBuffer('image/png'));
    return canvas;
}
module.exports = () => {
    render('assets/resources/lu-skill.png', 1, false, 'skill');
    const unit = render('assets/resources/unit0.png', 1);
    render('assets/resources/lu-face.png', 2, true);
    render('docs/prod/01-1/design.png', 4);
    for (const part of ['legs', 'body', 'staff', 'fist'])
        render('assets/resources/lu-' + part + '.png', 1, false, part);
    return unit;
};
if (require.main === module) module.exports();
