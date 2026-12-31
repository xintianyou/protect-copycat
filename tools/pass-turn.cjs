// Twin ochre chevrons point along the downward tangent at both bends.
const { createCanvas, Path2D } = require('@napi-rs/canvas');
const c = createCanvas(96, 96),
    g = c.getContext('2d');
g.lineJoin = 'round';
for (const y of [10, 44]) {
    g.save();
    g.translate(0, y);
    const path = new Path2D('M9 0L48 18L87 0L87 16L48 40L9 16Z');
    g.lineWidth = 9;
    g.strokeStyle = '#fff1ba';
    g.stroke(path);
    g.fillStyle = '#99431d';
    g.fill(path);
    g.restore();
}
require('node:fs').writeFileSync('assets/resources/pass-turn.png', c.toBuffer('image/png'));
