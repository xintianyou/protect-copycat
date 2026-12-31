const fieldFile = require('../tools/field-file.cjs');
const assert = require('node:assert/strict');
const { loadImage, createCanvas } = require('@napi-rs/canvas');

// Sample the supplied artwork in the same logical coordinates used by BattleView.
module.exports = async ({ map, slots, roads }) => {
    const img = await loadImage('assets/' + (map.backgroundBundle ?? 'battlefields') + '/' + fieldFile(map));
    assert.deepEqual(
        [img.width, img.height],
        [
            'dragon-sluice',
            'cliff-stairs',
            'cable-crossing',
            'eagle-rock',
            'sky-cleft',
            'red-cliff',
            'heaven-pass',
        ].includes(map.mapId)
            ? [1024, 1024]
            : [
                    'double-bridge',
                    'reed-cove',
                    'camp-road',
                    'muster-road',
                    'beacon-road',
                    'slope-road',
                    'stockade-road',
                    'hall-road',
                ].includes(map.mapId)
              ? [1013, 992]
              : [672, 658],
    );
    const { width, height } = map.size;
    const ctx = createCanvas(width, height).getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);
    for (const { x, y, slotId } of slots) {
        const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
        if (
            [
                'bamboo-trail',
                'gorge-bridge',
                'maple-hollow',
                'pine-trail',
                'tiger-forest',
                'cliff-stairs',
                'cable-crossing',
                'eagle-rock',
                'sky-cleft',
                'red-cliff',
                'heaven-pass',
                'muster-road',
                'beacon-road',
                'slope-road',
                'camp-road',
            ].includes(map.mapId)
        ) {
            // The carved crosses are darker than the surrounding surface in each quadrant.
            const offset = ['camp-road', 'muster-road', 'beacon-road', 'slope-road'].includes(map.mapId)
                ? 9
                : 10;
            for (const dx of [-offset, offset])
                for (const dy of [-7, 7]) {
                    const wood = ctx.getImageData(x + dx, y + dy, 1, 1).data;
                    assert.ok(
                        wood[0] >
                            r +
                                ([
                                    'cliff-stairs',
                                    'cable-crossing',
                                    'eagle-rock',
                                    'sky-cleft',
                                    'red-cliff',
                                    'heaven-pass',
                                    'muster-road',
                                    'beacon-road',
                                    'slope-road',
                                    'camp-road',
                                ].includes(map.mapId)
                                    ? 20
                                    : 30) && wood[1] > g + 20,
                        slotId + ' carved plus',
                    );
                }
            continue;
        }
        assert.ok(r > 210 && g > 160 && b > 90, slotId + ' plus ' + [r, g, b]);
    }
    // Ignore the two endpoint signs. Probe either side of painted arrows.
    // Wooden bridges on Twin Pass also interrupt the sand.
    for (const road of roads) {
        let sand = 0,
            total = 0;
        const sandy = (x, y) => {
            const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
            if (
                map.mapId === 'double-bridge' &&
                (Math.abs(x - 84) < 20 || Math.abs(x - 676) < 20) &&
                y >= 350 &&
                y <= 465
            )
                return r > 115 && r > g && g > b;
            // The timber steps and gorge bridge are darker than sand.
            if (
                ['bamboo-trail', 'gorge-bridge', 'maple-hollow', 'pine-trail', 'tiger-forest'].includes(
                    map.mapId,
                )
            )
                return r > 115 && r > g + 15 && g > b + 15;
            // Dark seams between planks on the two long suspension bridges.
            if (
                map.mapId === 'cable-crossing' &&
                y >= 187 &&
                y <= 499 &&
                (Math.abs(x - 202) < 20 || Math.abs(x - 566) < 20)
            )
                return r > 70 && r > g + 10 && g > b + 10;
            if (
                [
                    'cliff-stairs',
                    'cable-crossing',
                    'eagle-rock',
                    'sky-cleft',
                    'red-cliff',
                    'heaven-pass',
                ].includes(map.mapId)
            )
                return r > 110 && r > g && g > b + 10;
            // Planks are darker than either sand approach.
            if (map.mapId === 'mill-bend' && Math.abs(x - 365) < 20 && y >= 344 && y <= 428)
                return r > 130 && r > g && g > b;
            if (map.mapId === 'lake-pass' && x >= 120 && x <= 630 && Math.abs(y - 361) < 20)
                return r > 130 && r > g && g > b;
            if (map.mapId === 'dragon-sluice' && x >= 450 && x <= 595 && Math.abs(y - 641) < 20)
                return r > 140 && r > g && g > b;
            return r > 190 && g > 145;
        };
        for (let s = 55; s < road.length - 65; s += 5) {
            if (road.inMud(s)) continue;
            const { x, y } = road.sample(s);
            if ([0, -14, 14].some((d) => sandy(x + d, y) || sandy(x, y + d))) sand++;
            total++;
        }
        assert.ok(sand >= total * (map.mapId === 'twin-pass' ? 0.94 : 0.99), JSON.stringify({ sand, total }));
    }
    return ctx;
};
