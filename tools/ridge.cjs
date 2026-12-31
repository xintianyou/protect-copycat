// Original terrain and fixed wine stall for 黄泥冈. Entry draws the sign and interactive posts.
const fs = require('node:fs');
const { createCanvas } = require('@napi-rs/canvas');

function paintRidge(loop = false, fork = false, twin = false, juma = false) {
    const {
        size,
        path: lane,
        backgroundRef,
    } = juma
        ? require('../assets/resources/maps/juma-pass.json')
        : twin
          ? require('../assets/resources/maps/twin-pass.json')
          : fork
            ? require('../assets/resources/maps/fork-pass.json')
            : loop
              ? require('../assets/resources/maps/loop-pass.json')
              : require('../assets/resources/maps/yellow-ridge.json');
    const canvas = createCanvas(size.width, size.height);
    const g = canvas.getContext('2d');
    g.lineCap = g.lineJoin = 'round';
    let seed = 204;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    function oval(x, y, w, h, fill) {
        g.beginPath();
        g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
        g.fillStyle = fill;
        g.fill();
    }
    function path(points, fill, stroke, width = 2) {
        g.beginPath();
        for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
        if (fill) {
            g.closePath();
            g.fillStyle = fill;
            g.fill();
        }
        if (stroke) {
            g.lineWidth = width;
            g.strokeStyle = stroke;
            g.stroke();
        }
    }
    function at(x, y, scale, draw) {
        g.save();
        g.translate(x, y);
        g.scale(scale, scale);
        draw();
        g.restore();
    }
    // Late summer grass and warm bands of exposed loess.
    const meadow = g.createRadialGradient(380, 322, 0, 380, 322, 506);
    (juma
        ? ['#d6b977', '#b68e56', '#906746', '#554338', '#292e36']
        : twin
          ? ['#b9ca78', '#7faa61', '#4d855d', '#285450', '#17383e']
          : fork
            ? ['#c7b26a', '#9fa14d', '#777f40', '#395b40', '#223936']
            : loop
              ? ['#c4cc71', '#93ac51', '#587942', '#315744', '#193937']
              : ['#e9bd65', '#cd9949', '#a66b38', '#724730', '#354634']
    ).forEach((color, i) => meadow.addColorStop(i / 4, color));
    g.fillStyle = meadow;
    g.fillRect(0, 0, size.width, size.height);
    for (let i = 0; i < 1000; i++) {
        const x = random() * 760,
            y = random() * 744;
        oval(x, y, 10 + random() * 55, 3 + random() * 16, i % 2 ? '#ffe0780d' : '#5737200c');
    }
    for (let i = 0; i < 1750; i++) {
        const x = random() * 760,
            y = random() * 744;
        const l = 1 + random() * 10;
        oval(x, y, l, l * 0.35, '#64431b35');
        if (i % 4 === 0) {
            path([x - 6, y - 4, x, y, x + 4, y - 8], null, '#60582fb0', 2);
            path([x - 2, y - 2, x - 4, y - 10], null, '#f4ca56', 2);
        } else oval(x, y - 2, l * 0.72, l * 0.2, '#ffdc8542');
    }
    function boulder(x, y, scale) {
        at(x, y, scale, () => {
            oval(4, 2, 35, 11, '#332d2559');
            path(
                [-30, 0, -25, -18, -12, -31, 12, -29, 27, -15, 30, 0, 10, 6, -15, 5],
                '#605840',
                '#3b4233',
                3,
            );
            path([-29, 0, -23, -17, -11, -29, 7, -26, -4, -14, -8, 1], '#998552');
            path([-23, -17, -11, -29, 12, -27, 21, -19, 4, -21, -5, -14], '#c7ac65');
            path([1, -15, 10, -20, 8, -9, 16, -6, 13, 1, 5, -6], '#474837');
        });
    }
    // Wind-bent pines, built up from dark undersides to small sunlit caps.
    function pine(x, y, scale, amber = false) {
        const colors = amber
            ? ['#643f26', '#a15025', '#cf7628', '#ecaa38']
            : ['#243b31', '#2d5540', '#4e753f', '#879645'];
        at(x, y, scale, () => {
            oval(5, 4, 44, 10, '#30291655');
            path([-6, 0, 1, -30, -7, -59, 3, -105], null, '#383021', 10);
            path([-8, -1, -1, -31, -9, -59], null, '#87613b', 3);
            for (const [cx, cy, r] of [
                [-36, -37, 37],
                [36, -50, 32],
                [-18, -70, 34],
                [7, -96, 28],
            ]) {
                path([0, cy + 25, cx, cy + 6, cx, cy - 2], null, '#3c3421', 6);
                oval(cx, cy + 4, r + 4, 13, colors[0]);
                for (let j = 0; j < 3; j++) {
                    for (let k = -3; k <= 3; k++) {
                        const dx = k * r * 0.28;
                        const py = cy + Math.abs(k) * 2 - j * 7 - random() * 6;
                        oval(cx + dx, py, 8 + random() * 6, 6 + random() * 6, colors[j]);
                        if (j === 2) oval(cx + dx - 2, py - 5, 7, 3, colors[3]);
                    }
                }
            }
        });
    }
    if (twin) {
        for (const side of [-1, 1]) {
            const points = [
                381, 130, 350, 169, 344, 250, 287, 300, 228, 293, 174, 274, 108, 288, 50, 277, -10,
            ].map((v, i) => (i % 2 ? v : 380 + side * v));
            for (const [w, c] of [
                [47, '#365847'],
                [40, '#bdbc80'],
                [32, '#246875'],
                [24, '#479e9b'],
                [12, '#70c7b6'],
            ])
                path(points, null, c, w);
            for (let i = 0; i < 22; i++) {
                const j = 2 * (i % 6),
                    t = random();
                const x = points[j] + (points[j + 2] - points[j]) * t + random() * 12 - 6,
                    y = points[j + 1] + (points[j + 3] - points[j + 1]) * t;
                oval(x, y, 3 + random() * 6, 1.3, '#d5fff1aa');
            }
            for (const [dx, y, k] of [
                [342, 50, 1],
                [182, 56, 0.77],
                [106, 128, 0.68],
                [30, 316, 0.54],
                [257, 451, 0.83],
                [158, 448, 0.62],
                [327, 582, 0.84],
                [290, 733, 1],
                [220, 742, 0.85],
                [147, 738, 0.8],
            ]) {
                const x = 380 + side * dx;
                pine(x, y, k, y === 448);
                boulder(x - 17, y + 12, k * 0.75);
                boulder(x + 13, y + 17, k * 0.48);
            }
        }
    } else if (fork) {
        for (const [x, y, k] of [
            [34, 112, 1],
            [94, 87, 0.8],
            [272, 105, 0.85],
            [482, 100, 0.8],
            [713, 130, 1.1],
            [741, 244, 0.85],
            [739, 383, 0.92],
            [733, 522, 0.85],
            [708, 654, 1],
            [660, 747, 0.94],
            [48, 719, 1],
            [30, 615, 0.7],
            [274, 364, 0.9],
            [290, 433, 0.7],
            [455, 385, 0.55],
        ]) {
            pine(x, y, k);
            boulder(x - 19, y + 9, k * 0.8);
            boulder(x + 17, y + 16, k * 0.62);
        }
    } else if (loop) {
        for (const [x, y, k] of [
            [38, 100, 1],
            [120, 87, 0.74],
            [285, 102, 0.96],
            [308, 156, 0.52],
            [704, 125, 1.12],
            [754, 193, 0.84],
            [753, 310, 0.56],
            [753, 469, 0.63],
            [740, 651, 0.85],
            [674, 732, 1],
            [310, 721, 0.87],
            [120, 758, 0.95],
            [31, 745, 0.72],
            [112, 365, 0.56],
        ]) {
            boulder(x - 14, y + 8, k);
            pine(x, y, k);
            boulder(x + 19, y + 14, k * 0.6);
        }
    } else {
        // Border groves leave the two approaches, the inner bend and all posts open.
        for (const x of [0, 760]) {
            const side = x ? -1 : 1;
            for (const y of [18, 88, 312, 547, 740]) {
                for (let i = 0; i < 6; i++)
                    boulder(x + side * random() * 76, y + random() * 40, 0.5 + random() * 0.85);
                pine(x + side * 14, y + 55, 1.03);
                pine(x + side * 61, y + 48, 0.68, y !== 312);
            }
            pine(x + side * 83, 125, 0.73);
            pine(x + side * 77, 595, 0.65);
            pine(x + side * 181, 772, 0.81);
            boulder(x + side * 213, 749, 0.89);
        }
        for (const [x, y, s] of [
            [262, 45, 1],
            [317, 69, 0.8],
            [433, 65, 0.85],
            [484, 39, 1],
            [370, 420, 0.94],
            [362, 452, 0.6],
            [401, 451, 0.45],
        ])
            boulder(x, y, s);
        pine(317, 53, 0.86);
        pine(430, 41, 0.82, true);
        pine(378, 417, 0.7);
    }
    // Sample the same line and quadratic segments as the battle map.

    function sample(nodes) {
        const pts = [nodes[0]];
        for (const n of nodes.slice(1)) {
            const a = pts.at(-1),
                c = n.control;
            if (!c) {
                pts.push(n);
                continue;
            }
            for (let i = 1; i <= 64; i++) {
                const t = i / 64,
                    q = 1 - t;
                pts.push({
                    x: q * q * a.x + 2 * q * t * c.x + t * t * n.x,
                    y: q * q * a.y + 2 * q * t * c.y + t * t * n.y,
                });
            }
        }
        return pts;
    }
    const routes = [sample(lane.nodes)];
    if (twin) routes.push(sample(lane.additionalRoutes[0].nodes));
    if (fork) {
        const node = (id) => lane.nodes.find((n) => n.nodeId === id);
        routes.push(sample([node(lane.branch.fromNodeId), ...lane.branch.via, node(lane.branch.toNodeId)]));
    }
    for (const [width, color] of [
        [6, '#784429'],
        [0, '#bb7641'],
        [-10, '#e5aa5c'],
        [-23, '#efbf77'],
    ])
        for (const route of routes)
            path(
                route.flatMap((p) => [p.x, p.y]),
                null,
                color,
                lane.width + width,
            );
    for (const pts of routes) {
        const edge = (i, off) => {
            const a = pts[Math.max(0, i - 1)],
                b = pts[Math.min(pts.length - 1, i + 1)];
            const angle = Math.atan2(b.y - a.y, b.x - a.x);
            return [pts[i].x - off * Math.sin(angle), pts[i].y + off * Math.cos(angle)];
        };
        const track = (off, w, color) =>
            path(
                pts.flatMap((_, i) => edge(i, off)),
                null,
                color,
                w,
            );
        for (const off of [-24, 24]) {
            track(off, 7, '#cc884e66');
            track(off + 3, 2, '#ffdf95');
        }
        let distance = 0,
            next = fork ? Infinity : 95;
        for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1],
                b = pts[i],
                len = Math.hypot(b.x - a.x, b.y - a.y),
                angle = Math.atan2(b.y - a.y, b.x - a.x);
            at(a.x, a.y, 1, () => {
                g.rotate(angle);
                for (let j = 0; j < len; j += 2) {
                    const y = (random() - 0.5) * 110;
                    oval(
                        j,
                        y,
                        random() * 5 + 1,
                        1 + random() * 2,
                        Math.abs(y) > 42 ? '#77391f55' : '#b2703938',
                    );
                    if (Math.abs(y) > 44) oval(j, y - 2, 3, 1, '#ffdc8daa');
                }
                while (next < distance + len) {
                    const x = next - distance;
                    path([x - 8, -13, x + 5, 0, x - 8, 13], null, '#ffde96', 8);
                    path([x - 8, -13, x + 5, 0, x - 8, 13], null, '#a65729', 5);
                    next += 119;
                }
            });
            distance += len;
        }
    }
    if (fork) {
        for (const [x, y, d] of [
            [290, 190, 2],
            [166, 190, 2],
            [470, 190, 0],
            [568, 190, 0],
            [64, 318, 1],
            [64, 422, 1],
            [640, 318, 1],
            [640, 422, 1],
            [176, 515, 0],
            [290, 515, 0],
            [470, 515, 2],
            [568, 515, 2],
            [380, 568, 1],
        ])
            at(x, y, 1, () => {
                g.rotate((d * Math.PI) / 2);
                for (const [w, c] of [
                    [11, '#ffe19a'],
                    [6, '#994827'],
                ])
                    path([-8, -16, 7, 0, -8, 16], null, c, w);
            });
    } else if (loop) {
        const rule = require('../assets/resources/maps/loop-pass.json').specialRules[0];
        const start = lane.nodes.find((n) => n.nodeId === rule.fromNodeId),
            end = lane.nodes.find((n) => n.nodeId === rule.toNodeId);
        at(start.x, start.y, 1, () => {
            const h = end.y - start.y;
            g.beginPath();
            g.roundRect(-51, 0, 102, h, 10);
            g.fillStyle = '#75462f';
            g.fill();
            g.strokeStyle = '#feb954';
            g.lineWidth = 4;
            g.stroke();
            g.clip();
            for (let i = 0; i < 165; i++) {
                const x = random() * 102 - 51,
                    y = random() * h,
                    w = random() * 19 + 3;
                oval(x, y, w, 6, i % 2 ? '#452c27aa' : '#a3653faa');
                oval(x, y - 3, w * 0.7, 1.4, '#f7ba7166');
            }
            for (const x of [-24, 24]) path([x, 0, x + 4, h / 2, x, h], null, '#35191266', 9);
            for (const y of [23, h - 23]) path([-16, y - 5, 0, y + 6, 16, y - 5], null, '#ffe591', 6);
        });
    } else if (juma) {
        // Crossed stakes flank the gate approach and the upper road.
        for (const [x, y] of [
            [325, 59],
            [475, 59],
            [344, 734],
            [494, 734],
            [54, 300],
            [699, 481],
        ])
            at(x, y, 0.9, () => {
                oval(0, 0, 81, 10, '#33191466');
                for (const i of [-54, 0, 54])
                    at(i, 0, 1, () => {
                        for (const sign of [-1, 1]) {
                            g.save();
                            g.scale(sign, 1);
                            path([-24, 1, 10, -49, 24, -59, 21, -42, -12, 3], '#854329', '#442721', 3);
                            path([10, -49, 24, -59, 21, -42], '#ffdf96');
                            path([-18, -2, 11, -45], null, '#cb7840', 4);
                            g.restore();
                        }
                    });
                path([-79, -24, 79, -24], null, '#45241c', 16);
                path([-78, -26, 78, -26], null, '#b46939', 8);
                for (const i of [-54, 0, 54])
                    for (const d of [-5, 0, 5]) path([i + d - 2, -33, i + d + 2, -16], null, '#f0b960', 3);
            });
    } else if (!twin) {
        // A shaded wine stall in the gap between the first two rows of posts.
        at(380, 213, 1, () => {
            g.scale(0.72, 1);
            oval(0, 10, 71, 15, '#57311766');
            path([-47, -50, 47, -50, 47, 9, -47, 9], '#542b22', '#38251a', 4);
            for (const x of [-45, 45]) path([x, -52, x, 12], null, '#c27834', 7);
            path([-65, -29, -38, -65, 38, -65, 65, -29, 0, -18], '#934326', '#4e281b', 5);
            for (let j = -5; j <= 5; j++) {
                const x = j * 11;
                path([x * 0.65, -60, x, -23 - Math.abs(j)], null, '#eba642', 8);
                path([x * 0.65 - 2, -59, x - 2, -31], null, '#ffdb75', 2);
            }
            path([-44, -65, 44, -65], null, '#69321d', 7);
            path([-52, 0, 52, 0, 48, 14, -48, 14], '#b86a30', '#552d1b', 3);
            for (const x of [-27, 0, 27]) {
                oval(x, -5, 11, 12, '#351e1e');
                oval(x - 2, -6, 7, 8, '#8b5032');
                path([x - 10, -11, x - 7, -18, x + 7, -18, x + 10, -11, x, -8], '#e33719', '#6c2318', 2);
            }
        });
        // Wine vendor's pennant and sealed jars beside the pass.
        at(383, 156, 1, () => {
            path([-21, 0, -21, -112], null, '#422e24', 6);
            path([-26, -104, 19, -110], null, '#402d28', 5);
            path([-17, -101, 16, -106, 17, -47, 0, -37, -15, -43], '#a1371e', '#592e22', 2);
            path([-13, -96, 12, -100, 13, -53, 0, -45, -11, -49], '#f7cd78');
        });
        // Amber leaves blowing in from the outer slopes.
        for (let i = 0; i < 90; i++) {
            const x = i % 2 ? random() * 145 : size.width - random() * 145,
                y = random() * size.height;
            at(x, y, 0.35 + random() * 0.65, () => {
                g.rotate(random() * Math.PI);
                oval(1, 4, 10, 4, '#59392144');
                path([-13, 0, -3, -7, 3, -5, 12, 0, 0, 6], i % 3 ? '#de792c' : '#ffce62', '#954925', 1);
                path([-14, 1, 4, 0], null, '#863921', 1);
            });
        }
    }
    fs.writeFileSync('assets/battlefields/' + backgroundRef + '.jpg', canvas.toBuffer('image/jpeg', 90));
}
module.exports = paintRidge;
if (require.main === module)
    paintRidge(
        process.argv.includes('--loop'),
        process.argv.includes('--fork'),
        process.argv.includes('--twin'),
        process.argv.includes('--juma'),
    );
