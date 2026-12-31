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
    const bay = '#cb6530',
        mane = '#51253a',
        steel = '#566483';
    if (name === 'mount') {
        path('M151 98Q197 78 208 135L184 123L199 146Q164 145 151 98Z', mane, ink, 6);
        path('M48 97Q96 89 143 92C194 91 184 149 150 152L73 154Q41 142 48 97Z', bay, ink, 7);
        path('M63 129Q104 152 169 129Q152 157 72 148Z', '#843135', null);
        path('M85 93H151L141 137L112 148L88 136Z', red, ink, 6);
        path('M92 128L113 140L137 129', null, gold, 6);
        path('M37 76L36 51L57 67Q91 59 99 118L79 115L85 140L59 137L46 99Z', mane, ink, 6);
        path('M40 73L57 53L58 76Q77 87 77 132L53 139L41 113L22 125Q4 122 11 103Z', bay, ink, 6);
        path('M37 77L46 82L23 117L13 109Z', white, null);
        path('M47 91L41 97', null, ink, 7);
        path('M22 97L39 113L80 105', null, gold, 5);
    } else if (name === 'rider') {
        path('M121 85Q150 81 193 106L162 109L174 123L124 113Z', red, ink, 6);
        path('M88 78H134L147 111L119 116L111 136H91L96 111L77 102Z', steel, ink, 6);
        path('M98 112L121 113L113 135H91Z', mane, ink, 5);
        path('M96 119H115', null, gold, 5);
        path('M76 55Q68 94 107 94Q148 89 141 49Z', skin, ink, 7);
        path('M78 67L91 73M117 72L127 64', null, ink, 6);
        path('M96 38Q99 3 152 12L128 20L138 29L110 40Z', red, ink, 5);
        path('M65 61Q76 22 111 25Q150 26 151 78L131 83L127 59Z', steel, ink, 6);
        path('M74 54L132 52', null, white, 5);
        path('M86 35H110L99 66Z', gold);
    } else if (name === 'leg') {
        path('M94 76H120L114 105L126 119H98L94 105Z', bay, ink, 6);
        path('M96 105H115L126 119H98Z', mane, ink, 5);
    } else {
        path('M38 91H172V101H38Z', bay, ink, 5);
        path('M8 96L41 83L57 96L41 109Z', '#defaff', ink, 5);
        path('M53 97L79 108L60 118Z', red);
        path('M95 85H120V107H95Z', gold, ink, 6);
    }
    fs.writeFileSync('assets/resources/horse-' + name + '.png', canvas.toBuffer('image/png'));
}
for (const part of ['mount', 'rider', 'leg', 'lance']) draw(part);
