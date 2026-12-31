// Pass the five original screenshots in campaign order (stages 2–6).
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const fs = require('node:fs');
const names = ['ridge', 'switchback', 'crossroads', 'streams', 'barricade'];
async function extract(files) {
    if (files.length !== names.length) throw Error('Expected five screenshots');
    const images = await Promise.all(files.map((file) => loadImage(file)));
    if (images.some((img) => img.width !== 672 || img.height !== 1464)) throw Error('Expected 672×1464');
    images.forEach((img, i) => {
        const c = createCanvas(672, 658);
        c.getContext('2d').drawImage(img, 0, -359);
        fs.writeFileSync('assets/battlefields/' + names[i] + '.jpg', c.toBuffer('image/jpeg', 90));
    });
}
extract(process.argv.slice(2));
