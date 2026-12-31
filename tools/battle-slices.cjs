// Slice the supplied art. Stretch blank strips behind live labels.
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const fs = require('node:fs');
module.exports = async function slices(pass) {
    const src = await loadImage(pass ? 'docs/prod/01-ascent/source.png' : 'docs/prod/01-4/refit/source.png');
    let c, g;
    function crop(x, y, w, h) {
        c = createCanvas(w, h);
        g = c.getContext('2d');
        g.drawImage(src, x, y, w, h, 0, 0, w, h);
    }
    function strip(x, y, w, h, s, t, n = 3) {
        g.drawImage(src, s, t, n, h, x, y, w, h);
    }
    function save(id) {
        fs.writeFileSync(
            id ? 'assets/resources/hud-' + id + '.png' : 'assets/battlefields/ancient.jpg',
            id ? c.toBuffer('image/png') : c.toBuffer('image/jpeg', 95),
        );
    }
    if (pass) {
        // Fixed terrain, signs and foundations share the s-pass coordinate system.
        crop(0, 0, src.width, src.height);
        save();
        return;
    }
    crop(5, 3, 490, 149);
    save('wood');
    crop(4, 159, 661, 131);
    strip(39, 20, 101, 27, 38, 179);
    strip(172, 10, 471, 46, 297, 169, 29);
    strip(87, 68, 190, 21, 279, 227, 16);
    strip(379, 65, 80, 27, 383, 224, 2);
    strip(529, 65, 88, 27, 540, 224, 8);
    strip(170, 104, 322, 24, 171, 263, 8);
    save('head');
    crop(4, 981, 661, 353);
    strip(143, 12, 375, 31, 134, 993, 11);
    strip(139, 203, 388, 31, 92, 1184, 48);
    strip(24, 70, 613, 123, 23, 1051, 3);
    strip(25, 249, 614, 90, 26, 1230, 2);
    save('foot');
    crop(31, 1056, 114, 116);
    strip(28, 44, 61, 31, 54, 1100, 6);
    save('slot');
    crop(5, 290, 659, 41);
    strip(46, 8, 553, 27, 191, 298, 100);
    save('scroll');
    crop(490, 218, 36, 36);
    save('coin');
    crop(424, 169, 105, 45);
    strip(16, 10, 74, 24, 438, 179);
    save('jade');
    crop(34, 1235, 299, 82);
    strip(49, 20, 202, 42, 82, 1255, 8);
    save('seal');
    crop(373, 1235, 260, 82);
    strip(93, 18, 82, 44, 462, 1253, 7);
    save('start');
    g.fillStyle = '#30190942';
    g.fillRect(0, 0, 260, 82);
    save('off');
};
