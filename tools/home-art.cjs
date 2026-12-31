const { loadImage, createCanvas } = require('@napi-rs/canvas');
loadImage('docs/prod/02-1/source.png').then((img) => {
    const canvas = createCanvas(720, 1680),
        ctx = canvas.getContext('2d');
    // Extend sky and lake beyond the standard viewport for taller screens.
    ctx.fillStyle = '#efaaa1';
    ctx.fillRect(0, 0, 720, 1680);
    ctx.fillStyle = '#062e37';
    ctx.fillRect(0, 1400, 720, 280);
    ctx.drawImage(img, 0, 200, 720, 1280);
    for (const [y, h, color] of [
        [200, 70, '#efaaa1'],
        [1480, -165, '#062e37'],
    ]) {
        const fade = ctx.createLinearGradient(0, y, 0, y + h);
        fade.addColorStop(0, color);
        fade.addColorStop(1, color + '00');
        ctx.fillStyle = fade;
        ctx.fillRect(0, y, 720, h);
    }
    require('node:fs').writeFileSync('assets/resources/lake.jpg', canvas.toBuffer('image/jpeg', 85));
});
