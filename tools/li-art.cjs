const { createCanvas, Path2D } = require('@napi-rs/canvas');
const fs = require('node:fs');
function draw(name, scale = 1) {
    const canvas = createCanvas(216 * scale, 192 * scale),
        g = canvas.getContext('2d');
    g.scale(scale, scale);
    g.lineCap = g.lineJoin = 'round';
    const ink = '#211724',
        gold = '#ffbc43',
        red = '#dd2935',
        skin = '#d7814a',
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
    const fur = '#503342',
        steel = '#607793',
        amber = '#ff9527';
    function axe() {
        path('M79 90H183V102H79Z', '#993d21');
        path('M86 94H171', null, amber, 3);
        path('M161 77L166 53L184 63L180 84L192 87L190 104Q164 108 158 135Q133 129 129 108L154 99Z', steel);
        path('M131 108Q142 122 159 124L158 135Q132 131 126 110Z', white);
        path('M156 78H182L189 103H154Z', ink);
        path('M162 90L171 82L180 91L171 99Z', gold);
        path('M84 86H94V106H84Z', gold);
        path('M96 104L95 88L111 80L124 90L122 104L106 112Z', skin);
        path('M104 88V95M113 88V95', null, '#733b31', 3);
    }
    function legs() {
        path('M59 128H155L168 157L183 164V177H126L107 150L91 177H32L34 164L48 158Z', ink);
        path('M50 151L88 158L82 167L45 161ZM129 159L165 151L171 161L137 167Z', red);
        path('M39 173H84M132 173H177', null, gold, 4);
    }
    function body(back = false) {
        path(
            'M64 78Q37 78 34 111L60 122L50 147L101 143L107 131L119 144L166 148L153 119L181 108Q174 74 144 78Z',
            skin,
        );
        path('M78 75L110 110L138 74L155 82L138 115L158 143L116 138L104 125L94 141L55 144L71 113L57 82Z', fur);
        path('M61 115L152 112L159 128L58 132Z', red);
        path('M92 115L109 108L125 116L123 132L106 136L92 130Z', gold);
        path('M104 118H114V126H104Z', ink);
        path(
            'M50 52L42 32L59 35L54 16L79 21L96 6L108 16L133 7L138 19L162 14L158 35L176 33L164 58L169 75L151 75L158 100L130 93L115 110L97 102L76 109L64 88L49 94L54 75L41 74Z',
            ink,
        );
        path('M61 30L81 36L97 18M119 25L134 34L151 26', null, fur, 6);
        if (back) {
            path('M61 53Q109 81 156 54L142 80L111 93L71 77Z', fur);
            path('M63 79L145 115M147 79L69 115', null, amber, 7);
            return;
        }
        path('M65 44L92 32L112 40L137 31L156 47L149 73L129 85L93 81L68 70Z', skin);
        for (const [x, side] of [
            [91, 1],
            [132, -1],
        ]) {
            g.save();
            g.translate(x, 57);
            g.scale(side, 1);
            path('M-15 -6L14 2Q9 15 -9 10Z', white, ink, 3);
            path('M1 3V7', null, ink, 8);
            path('M-18 -12L13 -1', null, ink, 8);
            g.restore();
        }
        path('M89 79L110 67L138 78L123 97L108 102L96 95Z', ink);
        path('M93 80L130 79L120 92H103Z', white, ink, 3);
        path('M113 81V86', null, ink, 3);
        path('M79 79L89 93M133 94L146 81', null, fur, 5);
        path('M65 73L59 81L52 74M156 72L164 81L170 72', null, gold, 5);
    }
    function arm(x, y, a, flip = false) {
        g.save();
        g.translate(x, y);
        g.scale(flip ? -1 : 1, 1);
        g.rotate((a * Math.PI) / 180);
        g.translate(-108, -96);
        axe();
        g.restore();
    }
    if (name === 'li-skill') {
        path('M108 7L196 96L108 185L20 96Z', red, gold, 8);
        arm(88, 125, -55);
        arm(128, 125, -55, true);
    } else if (name === 'li-axe') axe();
    else if (name === 'li-body' || name === 'li-back') body(name === 'li-back');
    else if (name === 'li-legs') legs();
    else if (name === 'li-face') {
        g.beginPath();
        g.arc(108, 96, 92, 0, 2 * Math.PI);
        g.clip();
        g.translate(108, 96);
        g.scale(1.53, 1.53);
        g.translate(-108, -60);
        body();
    } else {
        legs();
        body();
        arm(51, 115, -86, true);
        arm(165, 115, -86);
    }
    fs.writeFileSync(
        name === 'design' ? 'docs/prod/03-1/li/design.png' : 'assets/resources/' + name + '.png',
        canvas.toBuffer('image/png'),
    );
    return canvas;
}
module.exports = () => {
    for (const name of ['li-legs', 'li-body', 'li-back', 'li-axe', 'li-skill']) draw(name);
    draw('li-face', 2);
    draw('design', 4);
    return draw('unit4');
};
if (require.main === module) module.exports();
