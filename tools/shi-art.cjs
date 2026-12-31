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
    const violet = '#753bad',
        lilac = '#ca99ff',
        jade = '#167371';
    function legs() {
        path('M67 126H136L164 157L179 165L176 177H130L103 151L77 177H26L27 165L43 158Z', ink);
        path('M48 150L65 133L91 145L69 161ZM116 145L140 132L159 151L139 160Z', violet);
        path('M36 165L64 171M144 169L171 164', null, gold, 5);
    }
    function body() {
        path('M92 40Q69 20 90 8Q110 1 120 21L112 37Z', ink);
        path('M94 13L101 10L110 17', null, '#50416a', 4);
        path('M87 23L78 36L92 42L119 30L114 19Z', gold);
        path('M81 23Q63 10 22 22L45 28L18 44Q55 45 84 33Z', red);
        path(
            'M71 90L51 91L30 114L50 130L67 121L46 146L88 151L101 136L118 151L154 142L135 118L155 121L171 100L129 84Z',
            violet,
        );
        path('M63 119L44 124L35 108Q37 91 63 90L79 103ZM122 98L139 87Q165 86 168 104L150 123L128 113Z', skin);
        path('M41 109L49 96L61 100L51 106L59 114M140 96L155 98L147 106L156 109', null, jade, 4);
        path('M70 84L101 114L124 85L132 94L109 127L90 126L61 95Z', white);
        path('M62 118H138L142 132L60 135Z', red);
        path('M86 126L101 115L115 126L100 138Z', gold);
        path('M58 139L79 144M118 144L139 138', null, lilac, 4);
        path('M59 68L42 61L58 50L51 37L77 40Q116 14 148 41L160 39L153 52L163 63L148 65L143 85L66 89Z', ink);
        path('M69 52L132 47L145 60Q152 90 118 99Q81 104 68 78Z', skin);
        path('M66 53L81 72L87 50L100 67L103 48L142 61L138 44L103 38Z', ink);
        path('M54 49Q107 31 150 44L152 55Q102 44 58 60Z', violet);
        path('M63 53L80 48M130 48L146 49', null, lilac, 4);
        path('M101 47L111 37L124 47L112 55Z', gold);
        for (const [x, d] of [
            [94, 1],
            [128, -1],
        ]) {
            g.save();
            g.translate(x, 74);
            g.scale(d, 1);
            path('M-13 -7L10 -1Q3 13 -10 7Z', white, ink, 2);
            path('M1 0V6', null, ink, 8);
            path('M-15 -13L11 -4', null, ink, 5);
            g.restore();
        }
        path('M99 90L121 86Q113 98 99 90', white, ink, 3);
        path('M76 78L81 84M80 76L85 82', null, '#a24632', 2);
    }
    function staff() {
        path('M8 89H208V103H8Z', '#ac3321');
        path('M11 93H205', null, '#ff9360', 3);
        for (const x of [9, 183]) {
            g.save();
            g.translate(x, 96);
            path('M-1 -9H24V9H-1Z', gold);
            path('M3 -5H18', null, white, 3);
            path('M9 -7V7M16 -7V7', null, '#99471e', 2);
            g.restore();
        }
    }
    function fist() {
        path('M90 90L101 82L117 85L124 97L114 110L96 108Z', skin);
        path('M99 86L102 93M108 86L110 92', null, '#ad512b', 3);
    }
    function pose(icon = false) {
        g.save();
        g.translate(108, icon ? 96 : 115);
        g.rotate(icon ? -0.77 : -0.32);
        g.translate(-108, -96);
        staff();
        if (!icon)
            for (const d of [-36, 34]) {
                g.save();
                g.translate(d, 0);
                fist();
                g.restore();
            }
        g.restore();
    }
    if (name === 'shi-skill') {
        path('M108 7L196 96L108 185L20 96Z', violet, gold, 8);
        path('M41 125Q39 49 124 31Q63 66 41 125M90 161Q152 144 178 65Q170 153 90 161', white, null);
        pose(true);
    } else if (name === 'shi-face') {
        g.beginPath();
        g.arc(108, 96, 92, 0, Math.PI * 2);
        g.clip();
        g.translate(108, 96);
        g.scale(1.47, 1.47);
        g.translate(-105, -64);
        body();
    } else if (name === 'shi-body') body();
    else if (name === 'shi-legs') legs();
    else if (name === 'shi-staff') staff();
    else if (name === 'shi-fist') fist();
    else {
        legs();
        body();
        pose();
    }
    fs.writeFileSync(
        name === 'design' ? 'docs/prod/03-1/shi/design.png' : 'assets/resources/' + name + '.png',
        canvas.toBuffer('image/png'),
    );
    return canvas;
}
module.exports = () => {
    for (const n of ['shi-legs', 'shi-body', 'shi-fist', 'shi-staff', 'shi-skill']) draw(n);
    draw('shi-face', 2);
    draw('design', 4);
    return draw('unit10');
};
if (require.main === module) module.exports();
