// Extract individual HUD sprites from the supplied 672 × 1439 reference.
const { createCanvas, loadImage, Path2D } = require('@napi-rs/canvas');
const fs = require('node:fs');
const names = ['sound', 'beam', 'sign', 'build', 'trial', 'reward', 'quests', 'heroes'];
module.exports = names.map((n) => 'ui-home-' + n);
if (require.main === module)
    loadImage(process.argv[2]).then((img) => {
        if (img.width !== 672 || img.height !== 1439) throw Error('Expected 672 × 1439');
        function sprite(name, x, y, w, h, path, finish) {
            const c = createCanvas(w, h),
                g = c.getContext('2d');
            g.translate(-x, -y);
            g.clip(new Path2D(path));
            g.drawImage(img, 0, 0);
            finish?.(g);
            fs.writeFileSync('assets/resources/ui-home-' + name + '.png', c.toBuffer('image/png'));
        }
        sprite('sound', 38, 179, 55, 55, 'M39 206 A26 26 0 1 0 91 206 A26 26 0 1 0 39 206');
        sprite('beam', 7, 431, 95, 60, 'M7 438L42 445L64 441L75 440Q104 424 100 441L94 455L34 458L7 489Z');
        sprite(
            'sign',
            23,
            446,
            82,
            287,
            'M61 447H68V474L90 486L94 499V669L89 681L71 693V696H92Q101 696 101 704V721Q101 730 92 730H36Q27 730 27 721V704Q27 696 36 696H58V692L38 679L35 667V498L40 488L60 475Z',
            (g) => {
                g.fillStyle = '#a04b18';
                g.fillRect(36, 702, 57, 22);
            },
        );
        function badge(name, x, trial) {
            sprite(
                name,
                x - 70,
                873,
                140,
                190,
                `M${x - 69} 927Q${x - 69} 909 ${x - 55} 903L${x - 7} 876Q${x} 872 ${x + 7} 876L${x + 55} 903Q${x + 69} 909 ${x + 69} 927V1014Q${x + 69} 1027 ${x + 55} 1032L${x + 6} 1060Q${x} 1063 ${x - 6} 1060L${x - 56} 1032Q${x - 69} 1027 ${x - 69} 1014Z`,
                (g) => {
                    if (trial) {
                        g.save();
                        g.clip(new Path2D('M488 870H584L488 968Z'));
                        g.translate(2 * x, 0);
                        g.scale(-1, 1);
                        g.drawImage(img, 0, 0);
                        g.restore();
                        g.drawImage(img, 95, 873, 30, 21, 545, 873, 30, 21);
                    }
                    g.fillStyle = '#55311c';
                    g.fillRect(x - 41, 1011, 82, 21);
                },
            );
        }
        badge('build', 110, false);
        badge('trial', 560, true);
        sprite('reward', 487, 874, 92, 93, 'M489 965L489 927L540 876H577Z', (g) => {
            g.fillStyle = '#a93417';
            g.fill(new Path2D('M490 958V930L542 877H571Z'));
        });
        for (const [id, x] of [
            ['quests', 100],
            ['heroes', 344],
        ]) {
            sprite(
                id,
                x,
                1157,
                227,
                62,
                `M${x} 1188L${x + 15} 1163L${x + 24} 1158H${x + 202}L${x + 212} 1164L${x + 226} 1188L${x + 212} 1211L${x + 201} 1217H${x + 24}L${x + 14} 1211Z`,
            );
        }
    });
