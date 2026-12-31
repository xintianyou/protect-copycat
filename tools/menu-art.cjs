// Authoring only. Atlas regions in pixels, followed by the exported width.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const boards = {
    snow: [16, 107, 503, 840, 380],
    village: [520, 86, 498, 862, 380],
    campaign: [1019, 134, 501, 815, 380],
};
const parts = {
    title: [0, 0, 2172, 724, 600],
    dragon: [54, 214, 916, 204, 530],
    jade: [110, 422, 805, 137, 450],
    ice: [110, 565, 805, 138, 450],
    wood: [110, 708, 805, 126, 320],
    paper: [110, 837, 805, 137, 460],
    card: [110, 978, 805, 141, 440],
    clock: [120, 1130, 240, 188, 112],
    shield: [405, 1130, 205, 188, 104],
    silver: [660, 1160, 220, 147, 76],
    hall: [102, 1320, 264, 215, 135],
    treasury: [392, 1320, 236, 215, 126],
    armory: [642, 1320, 274, 215, 138],
};
const names = Object.keys({ ...boards, ...parts }).map((n) => (n === 'title' ? n : 'ui-' + n));
module.exports = names.concat(require('./home-slices.cjs'));
if (require.main === module) {
    for (const [sheet, rects] of Object.entries({ boards, parts })) {
        for (const [id, [x, y, w, h, width]] of Object.entries(rects)) {
            if (process.argv.includes('--title') && id !== 'title') continue;
            const out = 'assets/resources/' + (id === 'title' ? id : 'ui-' + id) + '.png';
            execFileSync('ffmpeg', [
                '-loglevel',
                'error',
                '-y',
                '-i',
                id === 'title' ? 'branding/title.png' : 'docs/prod/02-4/layout/' + sheet + '.png',
                '-filter_complex',
                'crop=' +
                    [w, h, x, y].join(':') +
                    ',scale=' +
                    width +
                    ':-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:alpha_threshold=110',
                '-frames:v',
                '1',
                out,
            ]);
            console.log(id, fs.statSync(out).size);
        }
    }
}
