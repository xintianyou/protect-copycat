import type { Point, Road } from './BattleMap';
import {
    Prefab,
    instantiate,
    Node,
    Mask,
    Graphics,
    Color,
    Label,
    Sprite,
    SpriteFrame,
    UITransform,
} from 'cc';
export const ink = '#122f34',
    ivory = '#fff1ca',
    gold = '#ffd37e',
    red = '#c4442b',
    teal = '#23484a';
const colors = new Map<string, Color>();
function color(hex: string) {
    if (!colors.has(hex)) colors.set(hex, Color.fromHEX(new Color(), hex));
    return colors.get(hex)!;
}
type Item = { node: Node; key: string; label?: Label; g?: Graphics; image?: Sprite; content?: Paint };
// A display list for this scene. Redraw paths only when geometry changes.
// Position-only updates reuse graphics, text textures and sprite nodes.
export class Paint {
    private pool: Item[] = [];
    private index = 0;
    actor?: Prefab;
    constructor(
        public root: Node,
        public frames: Record<string, SpriteFrame>,
    ) {}
    clearAssets() {
        // Inactive pooled sprites otherwise keep the old map alive after a same-scene switch.
        for (const item of this.pool) {
            item.content?.clearAssets();
            item.key = '';
            if (item.image?.isValid) item.image.spriteFrame = null;
        }
        this.frames = {};
        this.actor = undefined;
    }
    private pendant: { node: Node; y: number }[] = [];
    private time = 0;
    floating(draw: () => void) {
        const start = this.index;
        draw();
        this.pendant = this.pool.slice(start, this.index).map(({ node }) => ({ node, y: node.position.y }));
        this.floatPendant(0);
    }
    floatPendant(dt: number) {
        this.time += dt;
        const dy = 7 * Math.sin(this.time * 1.75);
        for (const { node, y } of this.pendant) node.setPosition(node.position.x, y + dy);
    }
    avatarStrip(offset: number, draw: (row: Paint) => void) {
        const item = this.next('viewport', 360, 445);
        item.node.getComponent(UITransform)!.setContentSize(540, 180);
        const row = item.content!;
        row.frames = this.frames;
        row.actor = this.actor;
        row.begin();
        draw(row);
        row.end();
        const move = (scroll: number) => row.root.setPosition(-270 - scroll, 0);
        move(offset);
        this.shape(360, 445, 'avatar-fade', (g) => {
            for (let i = 0; i < 36; i++) {
                g.fillColor = color(
                    '#133a3c' +
                        Math.round(155 * (1 - i / 36) ** 2)
                            .toString(16)
                            .padStart(2, '0'),
                );
                g.rect(-270 + i, -90, 1, 180);
                g.rect(269 - i, -90, 1, 180);
                g.fill();
            }
        });
        return move;
    }
    profileIcons() {
        this.shape(451, 758, 'profile-icons', (g) => {
            g.lineCap = Graphics.LineCap.ROUND;
            const path = (points: number[][], tint: string, width = 0) => {
                g.moveTo(points[0][0], points[0][1]);
                for (const [x, y] of points.slice(1)) g.lineTo(x, y);
                if (width) {
                    g.strokeColor = color(tint);
                    g.lineWidth = width;
                    g.stroke();
                } else {
                    g.close();
                    g.fillColor = color(tint);
                    g.fill();
                }
            };
            path(
                [
                    [-8, -6],
                    [9, 12],
                ],
                '#ebcd8d',
                6,
            );
            path(
                [
                    [-13, -13],
                    [-12, -6],
                    [-6, -11],
                ],
                ivory,
            );
            path(
                [
                    [-4, -13],
                    [12, -13],
                ],
                '#c5a572',
                2,
            );
            for (const [r, tint] of [
                [37, '#eac883'],
                [34, '#744225'],
                [31, '#b98143'],
                [29, '#845230'],
            ] as const) {
                g.fillColor = color(tint);
                g.roundRect(90 - r, -r, r * 2, r * 2, 10);
                g.fill();
            }
            path(
                [
                    [65, 14],
                    [90, 26],
                    [115, 14],
                    [90, 2],
                ],
                ivory,
            );
            path(
                [
                    [65, 14],
                    [90, 2],
                    [90, -22],
                    [65, -9],
                ],
                '#edc690',
            );
            path(
                [
                    [115, 14],
                    [90, 2],
                    [90, -22],
                    [115, -9],
                ],
                '#c3915c',
            );
            for (const [x, y] of [
                [90, 14],
                [72, 3],
                [82, -7],
                [97, -10],
                [103, -1],
                [109, 7],
            ]) {
                g.fillColor = color(x === 90 ? red : '#713b22');
                g.ellipse(x, y, x === 90 ? 5 : 3, 3.5);
                g.fill();
            }
        });
    }
    speaker(x: number, y: number, on: boolean) {
        this.shape(x, y, 'speaker' + on, (g) => {
            g.lineCap = Graphics.LineCap.ROUND;
            if (!on) {
                for (const [w, c] of [
                    [8, '#452110'],
                    [4, '#ffe5a8'],
                ] as const) {
                    g.lineWidth = w;
                    g.strokeColor = color(c);
                    g.moveTo(-15, -19);
                    g.lineTo(16, 19);
                    g.stroke();
                }
            }
        });
    }
    begin() {
        this.pendant.length = 0;
        this.index = 0;
    }
    end() {
        for (let i = this.index; i < this.pool.length; i++) this.pool[i].node.active = false;
    }
    private next(type: string, x: number, y: number) {
        let item: Item | undefined = this.pool[this.index];
        if (!item || item.node.name !== type) {
            if (item) {
                const other = this.pool.findIndex((v, i) => i > this.index && v.node.name === type);
                if (other >= 0) {
                    const replace = this.pool[other];
                    this.pool[other] = item;
                    item = replace;
                } else {
                    this.pool.push(item);
                    item = undefined;
                }
            }
            if (!item) {
                const n = type === 'image' ? instantiate(this.actor!) : new Node(type);
                n.name = type;
                n.layer = this.root.layer;
                n.parent = this.root;
                if (type !== 'image') n.addComponent(UITransform);
                item = { node: n, key: '' };
                if (type === 'viewport') {
                    n.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
                    const content = new Node('avatars');
                    content.layer = n.layer;
                    content.parent = n;
                    item.content = new Paint(content, this.frames);
                } else if (type === 'text') {
                    const label = (item.label = n.addComponent(Label));
                    label.isBold = true;
                } else if (type === 'shape') item.g = n.addComponent(Graphics);
                else {
                    item.image = n.getComponent(Sprite)!;
                    item.image.sizeMode = Sprite.SizeMode.CUSTOM;
                    item.image.trim = false;
                }
            }
            this.pool[this.index] = item;
        }
        if (item.node.getSiblingIndex() !== this.index) item.node.setSiblingIndex(this.index);
        this.index++;
        item.node.active = true;
        // Unchanged HUD and map nodes need no transform update on a combat frame.
        const pos = item.node.position;
        if (pos.x !== x || pos.y !== -y) item.node.setPosition(x, -y);
        return item;
    }
    text(value: string, x: number, y: number, size = 28, tint = ivory, angle = 0) {
        const i = this.next('text', x, y),
            l = i.label!;
        if (i.node.angle !== angle) i.node.angle = angle;
        const key = value + ':' + size + tint;
        if (i.key !== key) {
            i.key = key;
            l.fontSize = size;
            l.lineHeight = Math.ceil(size * 1.3);
            l.color = color(tint);
            l.string = value;
        }
    }
    art(name: string, x: number, y: number, w: number, h: number, angle = 0, mirror = false) {
        const i = this.next('image', x, y),
            s = i.image!;
        const key = name + ' ' + w + ' ' + h;
        if (i.key !== key) {
            i.key = key;
            s.spriteFrame = this.frames[name];
            s.node.getComponent(UITransform)!.setContentSize(w, h);
        }
        const sx = mirror ? -1 : 1;
        if (i.node.scale.x !== sx) i.node.setScale(sx, 1, 1);
        if (i.node.angle !== angle) i.node.angle = angle;
    }
    private shape(x: number, y: number, key: string, fn: (g: Graphics) => void) {
        const item = this.next('shape', x, y);
        if (item.key === key) return;
        item.key = key;
        const g = item.g!;
        g.clear();
        g.lineCap = Graphics.LineCap.BUTT;
        g.lineJoin = Graphics.LineJoin.MITER;
        fn(g);
    }
    box(x: number, y: number, w: number, h: number, fill: string, r = 12, border = '', width = 2) {
        this.shape(x, y, [w, h, fill, r, border, width].join(), (g) => {
            if (r > 0) g.roundRect(-w / 2, -h / 2, w, h, Math.min(r, w / 2, h / 2));
            else g.rect(-w / 2, -h / 2, w, h);
            g.fillColor = color(fill);
            g.fill();
            if (border) {
                g.lineWidth = width;
                g.strokeColor = color(border);
                g.stroke();
            }
        });
    }
    spark(x: number, y: number, power: number) {
        const r = Math.round(8 + power * 13),
            d = r * 0.26;
        this.shape(x, y, 'spark' + r, (g) => {
            g.moveTo(0, r);
            g.lineTo(d, d);
            g.lineTo(r, 0);
            g.lineTo(d, -d);
            g.lineTo(0, -r);
            g.lineTo(-d, -d);
            g.lineTo(-r, 0);
            g.lineTo(-d, d);
            g.close();
            g.lineJoin = Graphics.LineJoin.ROUND;
            g.lineWidth = 4;
            g.strokeColor = color('#b43b12');
            g.stroke();
            g.fillColor = color('#fff9aa');
            g.fill();
        });
    }
    ring(x: number, y: number, r: number, stroke: string, fill = '#ffffff16', ry = r) {
        this.shape(x, y, 'o' + r + ',' + ry + stroke + fill, (g) => {
            if (ry === r) g.circle(0, 0, r);
            else g.ellipse(0, 0, r, ry);
            g.fillColor = color(fill);
            g.fill();
            g.strokeColor = color(stroke);
            g.lineWidth = 4;
            g.stroke();
        });
    }
    road(id: string, roads: Road[], x: number, y: number, scale: number, width = 0) {
        this.shape(x, y, 'road:' + id + ':' + scale + ':' + width, (g) => {
            g.lineCap = Graphics.LineCap.ROUND;
            g.lineJoin = Graphics.LineJoin.ROUND;
            for (const [inset, tint] of [
                [0, '#795637'],
                [5, '#b78850'],
                [13, '#e0b672'],
                [24, '#edc986'],
            ] as const) {
                if (inset >= width) break;
                g.lineWidth = (width - inset) * scale;
                g.strokeColor = color(tint);
                for (const road of roads) {
                    g.moveTo(road.points[0].x * scale, -road.points[0].y * scale);
                    for (let i = 1; i < road.points.length; i++)
                        g.lineTo(road.points[i].x * scale, -road.points[i].y * scale);
                }
                g.stroke();
            }
            // A shared segment (merge or repeated lap) only needs one set of arrows.
            const marked: Point[] = [];
            for (const road of roads)
                for (let s = 100; s < road.length - 76; s += 129) {
                    const center = road.sample(s);
                    if (marked.some((p) => Math.hypot(center.x - p.x, center.y - p.y) < 68)) continue;
                    marked.push(center);
                    const a = road.sample(s - 8),
                        b = road.sample(s + 8);
                    const angle = Math.atan2(a.y - b.y, b.x - a.x);
                    const dx = Math.cos(angle) * scale,
                        dy = Math.sin(angle) * scale;
                    const px = center.x * scale,
                        py = -center.y * scale;
                    g.moveTo(px - 6 * dx - 10 * dy, py - 6 * dy + 10 * dx);
                    g.lineTo(px + 6 * dx, py + 6 * dy);
                    g.lineTo(px - 6 * dx + 10 * dy, py - 6 * dy - 10 * dx);
                }
            g.strokeColor = color('#784424');
            g.lineWidth = 5 * scale;
            g.stroke();
        });
    }
    // Intersect the effect with the hero's reach. Both shapes are convex.
    area(o: Point, reach: number, center: Point, radius: number) {
        const dx = center.x - o.x,
            dy = center.y - o.y,
            d = Math.hypot(dx, dy);
        if (d + radius <= reach) return this.ring(center.x, center.y, radius, gold, '#ffd37e34');
        if (d + reach <= radius) return this.ring(o.x, o.y, reach, gold, '#ffd37e34');
        const angle = Math.atan2(dy, dx);
        const alpha = Math.acos((reach * reach + d * d - radius * radius) / (2 * reach * d));
        const beta = Math.acos((radius * radius + d * d - reach * reach) / (2 * radius * d));
        this.shape(o.x, o.y, 'area' + [dx, dy, reach, radius].join(), (g) => {
            g.moveTo(reach * Math.cos(angle - alpha), -reach * Math.sin(angle - alpha));
            for (const [r, theta, arc, x, y] of [
                [reach, angle, alpha, 0, 0],
                [radius, angle + Math.PI, beta, dx, dy],
            ])
                for (let i = 1; i <= 36; i++) {
                    const a = theta + arc * (i / 18 - 1);
                    g.lineTo(x + r * Math.cos(a), -y - r * Math.sin(a));
                }
            this.effect(g);
        });
    }
    strip(o: Point, axis: Point, length: number, width: number, reach: number) {
        const half = Math.min(width / 2, reach);
        this.shape(o.x, o.y, 'strip' + [axis.x, axis.y, length, width, reach].join(), (g) => {
            g.moveTo(half * axis.y, half * axis.x);
            for (let i = 0; i <= 16; i++) {
                const v = half * (i / 8 - 1),
                    u = Math.min(length, Math.sqrt(reach * reach - v * v));
                g.lineTo(axis.x * u - axis.y * v, -axis.y * u - axis.x * v);
            }
            g.lineTo(-half * axis.y, -half * axis.x);
            this.effect(g);
        });
    }
    private effect(g: Graphics) {
        g.close();
        g.fillColor = color('#ffd37e44');
        g.fill();
        g.strokeColor = color(gold);
        g.lineWidth = 3;
        g.stroke();
    }
    // Contact is instantaneous. Retract the tail while keeping the point on the hit.
    weaponTrail(from: Point, to: Point, id: string, phase: number) {
        const dx = to.x - from.x,
            dy = from.y - to.y,
            len = Math.hypot(dx, dy);
        if (len < 1) return;
        const step = Math.round(phase * 10);
        this.shape(to.x, to.y, ['weapon', id, dx, dy, step].join(), (g) => {
            const t = step / 10,
                ux = dx / len,
                uy = dy / len;
            const point = (a: number, b: number) => [ux * a - uy * b, uy * a + ux * b] as const;
            function ribbon(points: number[][], fill: string) {
                g.moveTo(...point(points[0][0], points[0][1]));
                for (const [a, b] of points.slice(1)) g.lineTo(...point(a, b));
                g.close();
                g.fillColor = color(fill);
                g.fill();
            }
            const tail = -len * (1 - t),
                width = 1 - t * 0.75;
            if (id === 'lin' || id === 'hua') {
                const spear = id === 'lin',
                    w = (spear ? 17 : 6) * width;
                if (spear) {
                    // Keep the near end visible while the point crosses the first enemy.
                    const base = -len * (1 - t * t);
                    ribbon(
                        [
                            [base, 0],
                            [base * 0.78, w * 0.74],
                            [-43, w * 0.86],
                            [0, 0],
                            [-43, -w * 0.86],
                            [base * 0.78, -w * 0.74],
                        ],
                        '#36eaff66',
                    );
                    ribbon(
                        [
                            [base, 0],
                            [base * 0.7, w * 0.32],
                            [-32, w * 0.48],
                            [0, 0],
                            [-32, -w * 0.48],
                            [base * 0.7, -w * 0.32],
                        ],
                        '#99faff',
                    );
                }
                ribbon(
                    [
                        [tail, 0],
                        [-24, w * 0.45],
                        [-26, w],
                        [0, 0],
                        [-26, -w],
                        [-24, -w * 0.45],
                    ],
                    spear ? '#39dff9' : '#ffac38',
                );
                ribbon(
                    [
                        [tail, 0],
                        [-21, w * 0.35],
                        [0, 0],
                        [-21, -w * 0.35],
                    ],
                    '#fffbd4',
                );
                if (!spear)
                    for (const side of [-1, 1])
                        ribbon(
                            [
                                [tail, 0],
                                [tail - 12, side * 8],
                                [tail + 6, side * 6],
                                [tail + 15, 0],
                            ],
                            '#ffed90',
                        );
            } else if (id === 'wu-song') {
                // Two tapered cuts cross at the actual single-target impact.
                for (const side of [1, -1]) {
                    if (side < 0 && t < 0.25) continue;
                    const r = width * (side > 0 ? 1 : 1.15);
                    ribbon(
                        [
                            [-54, side * -39],
                            [-8, side * (-6 - 10 * r)],
                            [37, side * 29],
                            [-8, side * (-6 + 10 * r)],
                        ],
                        side > 0 ? '#ff862b' : '#5ffff8',
                    );
                    ribbon(
                        [
                            [-49, side * -36],
                            [-5, side * (-4 - 4 * r)],
                            [34, side * 26],
                            [-5, side * (-4 + 4 * r)],
                        ],
                        '#fff9db',
                    );
                }
            } else if (id === 'li') {
                // A single tapered slash follows the leading axe, well inside the range boundary.
                const outer: number[][] = [],
                    inner: number[][] = [];
                const second = phase >= 0.45;
                const progress = second ? (phase - 0.45) / 0.55 : phase / 0.45;
                for (let j = 0; j <= 14; j++) {
                    const f = j / 14,
                        angle = (1 - f) * 1.25;
                    const r = len * (0.41 + 0.43 * f - 0.14 * progress);
                    const at = (radius: number) => [
                        -len + radius * Math.cos(angle),
                        radius * Math.sin(angle),
                    ];
                    outer.push(at(r));
                    inner.push(at(r - 21 * (1 - 0.75 * progress) * Math.sin(Math.PI * f)));
                }
                ribbon([...outer, ...inner.reverse()], second ? '#ffda62' : '#ff862b');
                ribbon(
                    [
                        ...outer,
                        ...inner.map(([x, y], i) => [(x + outer[14 - i][0]) / 2, (y + outer[14 - i][1]) / 2]),
                    ],
                    '#fff7c9',
                );
            } else if (id === 'shi-jin') {
                const outer: number[][] = [],
                    inner: number[][] = [];
                const fade = Math.max(0, 1 - t / 0.6);
                if (!fade) return;
                const r = Math.min(55, len * 0.45) * fade;
                for (let i = 0; i <= 12; i++) {
                    const f = i / 12,
                        a = (1 - f) * 1.6 - 0.35 * t;
                    const at = (d: number) => [d * Math.cos(a) - r, d * Math.sin(a)];
                    outer.push(at(r));
                    inner.push(at(r - 13 * fade * Math.sin(Math.PI * f)));
                }
                ribbon([...outer, ...inner.reverse()], '#e2baff');
                ribbon([...outer, [-r * 0.28, r * 0.56]], '#fff7c6');
            } else {
                const outer: number[][] = [],
                    inner: number[][] = [];
                for (let j = 0; j <= 10; j++) {
                    const f = j / 10,
                        angle = -1.45 + 2.9 * (f * (1 - t) + t);
                    const x = 36 * (Math.cos(angle) - 0.65),
                        y = 36 * Math.sin(angle);
                    outer.push([x, y]);
                    inner.push([x - 12 * width * Math.sin(Math.PI * f), y]);
                }
                ribbon([...outer, ...inner.reverse()], '#9bfff1');
                ribbon([...outer, [-6 * width, 36 * t]], '#fff9d788');
            }
        });
    }
    beam(x: number, y: number, x2: number, y2: number, c: string) {
        const a = x2 - x,
            b = y - y2;
        this.shape(x, y, 'l' + [a, b, c].join(), (g) => {
            g.moveTo(0, 0);
            g.lineTo(a, b);
            g.lineWidth = 5;
            g.strokeColor = color(c);
            g.stroke();
        });
    }
}
