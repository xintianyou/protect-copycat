const { createCanvas, loadImage } = require('@napi-rs/canvas');
const fs = require('node:fs');
(async () => {
    const src = await loadImage('docs/prod/01-4/choice/source.png');
    function slice(id, x, y, w, h, paint) {
        const c = createCanvas(w, h),
            g = c.getContext('2d');
        g.translate(-x, -y);
        g.drawImage(src, 0, 0);
        paint(g);
        fs.writeFileSync('assets/resources/hud-' + id + '.png', c.toBuffer('image/png'));
    }
    slice('choice', 4, 268, 656, 910, (g) => {
        g.globalCompositeOperation = 'destination-in';
        g.beginPath();
        for (const [x, y] of [
            [4, 337],
            [49, 337],
            [50, 301],
            [63, 308],
            [128, 309],
            [135, 268],
            [188, 282],
            [475, 282],
            [531, 268],
            [537, 308],
            [600, 309],
            [615, 301],
            [617, 336],
            [660, 336],
            [646, 372],
            [633, 382],
            [644, 440],
            [635, 472],
            [635, 1177],
            [29, 1177],
            [29, 475],
            [20, 444],
            [30, 381],
        ])
            g.lineTo(x, y);
        g.fill();
        g.globalCompositeOperation = 'source-over';
        g.drawImage(src, 150, 457, 42, 109, 193, 457, 289, 109);
        g.drawImage(src, 62, 1064, 540, 63, 62, 594, 540, 469);
    });
    slice('pick', 61, 600, 542, 141, (g) => {
        g.drawImage(src, 500, 614, 23, 112, 179, 614, 344, 112);
        g.drawImage(src, 500, 616, 23, 111, 82, 616, 98, 111);
    });
    for (const [name, y] of [
        ['attack', 619],
        ['money', 778],
        ['guard', 937],
    ])
        slice(name, 81, y, 96, 105, (g) => {
            g.globalCompositeOperation = 'destination-in';
            g.beginPath();
            if (name === 'guard') {
                for (const [x, v] of [
                    [92, 18],
                    [129, 3],
                    [166, 18],
                    [162, 70],
                    [129, 101],
                    [97, 70],
                ])
                    g.lineTo(x, y + v);
            } else g.ellipse(129, y + 49, 47, 48, 0, 0, Math.PI * 2);
            g.fill();
            g.globalCompositeOperation = 'source-over';
            if (name === 'guard') g.drawImage(src, 114, 999, 29, 5, 115, 974, 28, 24);
            else {
                g.fillStyle = '#56311b';
                g.beginPath();
                g.arc(129, y + 87, 13, 0, Math.PI * 2);
                g.fill();
            }
        });
})();
