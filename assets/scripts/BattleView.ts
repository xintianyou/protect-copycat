import { maxSilver } from './Growth';
import { duration } from './BattleFlow';
import { phase } from './Quests';
import { Mob, describe, skillText } from './Battle';
import { direction, effectiveReach } from './Targeting';
import { endlessReceipt, nextMilestone, victoryReceipt } from './Progress';

import { ink, ivory, gold, red, teal } from './Paint';
import type { Entry } from './Entry';
import { bondEffect, bondMembers, pendingCount, silverAmount, copperAmount } from './SceneUI';

const fieldHeroScale = 1.15;

// Painted posts may have smaller collision bounds near a road.
function heroRadius(scene: Entry, slot: number) {
    const b = scene.b;
    const post = b.stand(slot);
    const fixed = b.fieldMap.map.heroRadius;
    const base = fixed ?? post.radius;
    let scale = 1;
    // Reserve the full sprite width and the span from its top to the label bottom.
    // Use all posts, including empty ones, so deploying a neighbour never resizes a hero.
    const halfWidth = fieldHeroScale + 0.03;
    const height = 0.41 + fieldHeroScale * (8 / 9) + 0.68 + 0.34 + 0.1;
    for (const other of b.fieldMap.slots) {
        if (other === post) continue;
        const sum = base + (fixed ?? other.radius);
        const horizontal = Math.abs(post.x - other.x) / (halfWidth * sum);
        const vertical = (2 * Math.abs(post.y - other.y)) / (height * sum);
        scale = Math.min(scale, Math.max(horizontal, vertical));
    }
    return base * scale * scene.mapScale;
}

const clock = (t: number) => Math.floor(t / 60) + ':' + ('0' + Math.floor(t % 60)).slice(-2);
// Draw the inset button face without shifting the original touch rectangle.
function command(
    scene: Entry,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    run: () => void,
    bg = red,
    size = 29,
    light = ivory,
    disabled = false,
) {
    const p = scene.p;
    const down = !disabled && scene.touch.pressed(x, y);
    const small = h < 70;
    const cy = y + (down ? (small ? 3 : 5) : 0);
    const skin = label === '迎敌' ? (disabled ? 'off' : 'start') : small ? 'jade' : 'seal';
    p.art('hud-' + skin, x, cy, w * (down ? 0.96 : 1), h * (down ? 0.84 : 0.91));
    if (disabled && label !== '迎敌') p.box(x, cy, w, h, '#28150988', 10);
    if (down) p.box(x, cy - 2, w * 0.91, h * 0.74, '#35180855', 7);
    // Leave room for the bronze studs, including long endless-mode prices.
    const units = label.replace(/[^ -~·]/g, 'XX').length / 2;
    const font = Math.min(size, Math.floor((w - (small ? 18 : 68)) / units));
    p.text(label, x, cy - (small ? 1 : 4), font, disabled ? '#e1d8c7' : light);
    scene.hits.push({ x, y, w, h, run, hud: true });
}
// Clear the board hit list before registering any modal controls.
function battlePanel(
    scene: Entry,
    width: number,
    height: number,
    title: string,
    titleY: number,
    loss = false,
) {
    scene.hits = [];
    const p = scene.p;
    p.box(360, 640, 3000, 3200, '#120e10bf', 0);
    p.box(360, 648, width, height, '#1e110d', 23);
    p.box(360, 640, width, height, '#62351f', 23, '#e5ac57', 4);
    p.box(360, 640, width - 22, height - 22, '#332019', 16, '#9d633a', 3);
    for (const side of [-1, 1]) {
        for (const edge of [-1, 1]) {
            p.box(
                360 + side * (width / 2 - 19),
                640 + edge * (height / 2 - 19),
                12,
                12,
                gold,
                6,
                '#713c1e',
                2,
            );
        }
    }
    p.art('hud-scroll', 360, titleY, width - 64, 84);
    p.text(title, 360, titleY, 40, loss ? '#832414' : '#52240e');
}

// Derive the next action from the board, including taps, direct drags and out-of-order recruits.
function guideTarget(scene: Entry, pairKind: number) {
    const { b, selected } = scene;
    const at = (slot: number, text: string, detail = '') => {
        const size = slot >= b.field ? 132 : Math.round(b.stand(slot).radius * scene.mapScale * 2 + 24);
        return { ...scene.slot(slot), w: size, h: size, text, detail };
    };
    const chosen = b.slots[selected];
    if (pairKind >= 0) {
        const mate = (i: number) => b.slots.findIndex((u, j) => u && b.result(i, j) === 'merge');
        const target = chosen ? mate(selected) : -1;
        if (chosen && target >= 0) {
            const name = b.c.heroes[pairKind].name;
            return at(
                target,
                target < b.field
                    ? '同名同级，再点这里升至' + (chosen.level + 1) + '级'
                    : '再点' + name + '合成，留在储备栏',
            );
        }
        if (!chosen) {
            // Prefer moving a reserve onto a deployed hero so the result can attack.
            let source = b.slots.length - 1;
            while (source >= 0 && !(b.slots[source]?.kind === pairKind && mate(source) >= 0)) source--;
            if (source >= 0)
                return at(source, '合成' + b.c.heroes[pairKind].name, '同名同级，拖到一起或依次点选');
        }
    }
    if (b.mode !== 'ready' || !(scene.guiding || scene.flow.replayGuide)) return;
    const reserve = b.slots.findIndex((u, i) => i >= b.field && u);
    if (chosen && selected >= b.field) {
        const reach = effectiveReach(b.c.heroes[chosen.kind]);
        const free = (i: number) => !b.slots[i] && b.fieldMap.distances[i] <= reach;
        const front = b.fieldMap.slots.findIndex((s, i) => s.slotId === 'post-11' && free(i));
        const post = front >= 0 ? front : b.fieldMap.slots.findIndex((_, i) => free(i));
        if (post >= 0) return at(post, '点这个圆台，或把好汉拖过来');
        return;
    }
    if (chosen) return;
    if (reserve >= 0)
        return at(
            reserve,
            '把' + b.c.heroes[b.slots[reserve]!.kind].name + '拖到圆台',
            '也可先点好汉，再点圆台',
        );
    const deployed = b.slots.some(Boolean);
    if (!b.blocked && (!deployed || (b.recruits === 1 && (scene.learningMerge || scene.flow.replayGuide))))
        return {
            x: 196,
            y: scene.actionY,
            w: 342,
            h: 108,
            text: deployed ? '再召唤一次，试着凑一对' : '先召唤一名好汉',
        };
    if (deployed)
        return {
            x: 544,
            y: scene.actionY,
            w: 298,
            h: 108,
            text: b.blocked ? '点「迎敌」，杀敌赚铜钱' : '点「迎敌」开始守寨',
        };
}

function guide(scene: Entry, pairKind: number) {
    const { b, p } = scene;
    const target = guideTarget(scene, pairKind);
    if (target && !scene.drag) {
        if (
            pairKind >= 0 &&
            scene.learningMerge &&
            (!b.slots[scene.selected] || b.slots[scene.selected]?.kind === pairKind)
        ) {
            scene.trial.showMergeHint();
            if (scene.profile.mergeGuide === 'pending') {
                scene.profile.mergeGuide = 'shown';
                scene.saveProgress();
            }
        }
        const { x, y, w, h, text } = target;
        const top = y - h / 2,
            bottom = y + h / 2,
            left = x - w / 2,
            right = x + w / 2;
        const ready = b.mode === 'ready';
        if (ready) {
            // Visual spotlight only. Native hit areas stay available, including skip and pause.
            const shade = '#08191ed0';
            p.box(360, (top - scene.safeMargin) / 2, 720, top + scene.safeMargin, shade, 0);
            p.box(
                360,
                (bottom + 1280 + scene.safeMargin) / 2,
                720,
                1280 + scene.safeMargin - bottom,
                shade,
                0,
            );
            if (left > 0) p.box(left / 2, y, left, h, shade, 0);
            if (right < 720) p.box((right + 720) / 2, y, 720 - right, h, shade, 0);
        }
        const pulse = (1 + Math.sin((ready ? scene.flow.guideTime : b.elapsed) * 5)) / 2;
        p.box(x, y, w + 8 * pulse, h + 8 * pulse, '#ffffff00', 16, '#ffce56', 5);
        p.box(x, y, w, h, '#ffffff00', 14, ivory, 2);
        const detail = 'detail' in target ? target.detail : ready && scene.ttl > 0 ? scene.message : '';
        const width = Math.min(480, Math.max(text.length * 30, detail.length * 24) + 60);
        const height = detail ? (ready ? 88 : 68) : 64;
        const cx = Math.max(width / 2 + 12, Math.min(708 - width / 2, x));
        const cy = ready ? top - (detail ? 110 : y === scene.slot(b.field).y ? 96 : 84) : 916;
        const bx = ready ? cx : 285;
        p.box(bx, cy + 4, width, height, '#4d260e', 15);
        p.box(bx, cy, width, height, '#fff0bd', 15, '#ffb733', 4);
        if (detail) {
            p.text(text, bx, cy - (ready ? 17 : 15), ready ? 30 : 26, '#532510');
            p.text(detail, bx, cy + (ready ? 18 : 15), 24, '#783f1c');
        } else p.text(text, bx, cy, 29, '#532510');
        if (ready) {
            const tip = top - 9 - pulse * 10;
            for (const side of [-1, 1]) p.beam(x + side * 16, tip - 15, x, tip, '#ffdc60');
            p.box(x, tip - 17, 6, 28, '#ffdc60', 2);
        }
    }
    command(
        scene,
        615,
        917,
        128,
        49,
        '跳过',
        () => {
            scene.cancel();
            if (scene.flow.replayGuide) {
                scene.flow.replayGuide = false;
                return;
            }
            scene.flow.guiding = false;
            scene.trial.skipGuide();
            scene.flow.rememberGuide('skipped');
        },
        teal,
        23,
    );
}
function choicePanel(scene: Entry) {
    const { p, b } = scene;
    scene.hits = [];
    p.box(360, 640, 3000, 3200, '#120e10bf', 0);
    p.art('hud-choice', 360, 605, 708, 983);
    const { enemies, warning } = b.forecast;
    const lines = ['下一波：' + b.fieldMap.map.name, '来敌：' + (enemies || '首领')];
    if (warning) {
        const parts = warning.split(/ · (?=[^ ·]+(?:半血|抵达|每人|蓄力))/);
        for (const part of parts) {
            if (lines.length > 2 && lines[lines.length - 1].length + part.length < 26)
                lines[lines.length - 1] += ' · ' + part;
            else lines.push(part);
        }
    }
    const gap = Math.min(42, 122 / lines.length);
    lines.forEach((line, i) =>
        p.text(
            line,
            360,
            378 + (i - (lines.length - 1) / 2) * gap,
            Math.min(26, Math.floor(500 / line.length), Math.floor(gap * 0.83)),
            i < 2 ? '#482810' : '#922f21',
        ),
    );
}
// These backgrounds include the route, signs, gate and empty circular posts.
const fieldsWithArrows = new Set([
    'ancient',
    'ridge',
    'switchback',
    'crossroads',
    'streams',
    'barricade',
    'ferry',
    'mill',
    'reeds',
    'bridges',
]);

function terrain(scene: Entry) {
    const p = scene.p,
        b = scene.b,
        k = scene.mapScale,
        { map, road } = b.fieldMap;
    p.art(map.backgroundRef, 360, 536, map.size.width * k, map.size.height * k);
    // The pass plate includes the gate, entrance and fixed foundations.
    const ancient = map.mapId === 's-pass' && map.backgroundRef === 'ancient';
    if (ancient) {
        // The fixed plate already marks both shoulders. Keep the apex clear during combat.
        if (b.mode === 'ready')
            for (const node of map.path.nodes) {
                if (node.nodeId !== 'west' && node.nodeId !== 'east') continue;
                const turn = scene.screen(node);
                p.art('pass-turn', turn.x, turn.y, 36 * k, 36 * k, 180);
            }
        for (const [i, x, y] of [
            [0, 53, 80],
            [1, 218, 155],
            [2, 483, 251],
            [3, 716, 97],
            [4, 73, 473],
            [5, 391, 546],
            [6, 714, 644],
        ]) {
            const time = b.elapsed * 0.36 + i * 0.37;
            const t = time - Math.floor(time);
            const leaf = scene.screen({ x: x + 14 * Math.sin(t * 7 + i), y: y + t * 61 });
            const size = (7 + Math.sin(t * Math.PI) * 11) * k;
            p.art('pass-leaf', leaf.x, leaf.y, size, (size * 2) / 3, Math.sin(t * 6 + i) * 65);
        }
        return;
    }
    if (fieldsWithArrows.has(map.backgroundRef)) return;
    // From Reed Cove onward the plate supplies everything except route chevrons.
    if (map.chapterId >= 11) {
        p.road(map.mapId, b.fieldMap.roads, scene.mapOffset.x, scene.mapOffset.y, k);
        return;
    }
    p.road(map.mapId, b.fieldMap.roads, scene.mapOffset.x, scene.mapOffset.y, k, map.path.width);
    const mud = road.mud[0];
    if (mud) {
        const a = scene.screen(mud.start),
            z = scene.screen(mud.end);
        const x = (a.x + z.x) / 2,
            y = (a.y + z.y) / 2;
        const width = (map.path.width - 12) * k;
        p.box(x, y, Math.abs(z.x - a.x) || width, Math.abs(z.y - a.y) || width, '#593820df', 6, '#ffcf80', 3);
        for (const t of [0.1, 0.9]) p.text('﹏﹏', a.x + (z.x - a.x) * t, a.y + (z.y - a.y) * t, 26, gold);
        p.text('泥地', x, y - 32, 25, gold);
        p.text('敌速', x, y, 23, ivory);
        p.text('-' + mud.slowPercent + '%', x, y + 32, 26, ivory);
    }
    for (let i = 0; i < b.fieldMap.entrances; i++) {
        const route = b.fieldMap.roads[i];
        const entry = scene.screen(route.points[0]);
        p.box(entry.x, entry.y, (map.path.loop ? 128 : 93) * k, 46 * k, red, 12, gold);
        p.text(
            map.path.loop
                ? '入口绕' + map.path.loop.laps + '圈'
                : '入口' + (b.fieldMap.entrances > 1 ? i + 1 : ''),
            entry.x,
            entry.y,
            25 * k,
        );
    }
    const gate = scene.screen(road.points[road.points.length - 1]);
    p.art(map.artRefs.gate, gate.x, gate.y - 12 * k, 119 * k, 119 * k);
    p.box(gate.x, gate.y + 39 * k, 88 * k, 34 * k, ink, 9, gold);
    p.text('寨门', gate.x, gate.y + 39 * k, 22 * k, gold);
}
function drawPreview(scene: Entry, slot: number, kind: number) {
    const { origin, attack, target, reach } = scene.b.range(slot, kind);
    const o = scene.screen(origin),
        k = scene.mapScale;
    scene.p.ring(o.x, o.y, reach * k, '#edffed', '#0c837536');
    if (!target) return;
    if (attack.shape === 'strip')
        scene.p.strip(o, direction(origin, target), attack.length * k, attack.width * k, attack.reach * k);
    if (attack.shape === 'area' && attack.center === 'target')
        scene.p.area(o, attack.reach * k, scene.screen(target), attack.radius * k);
}
// Each layer rotates around its own centre (grip, ankle or torso).
function infantry(
    scene: Entry,
    x: number,
    y: number,
    w: number,
    step: number,
    hit: number,
    press: number,
    fall = 0,
) {
    const p = scene.p,
        u = w / 216,
        h = 192 * u;
    const lean = step * 3 - hit * 15 + press * 10 - fall * 68;
    const lift = Math.abs(step) * 8;
    const cx = x + u * (hit * 17 - press * 12),
        cy = y + u * (hit * 8 - lift + press * 5);
    for (const side of [-1, 1]) {
        const swing = side * step;
        p.art(
            'foot-boot',
            x + u * (side * 24 + swing * 13 + fall * 40),
            y + u * (73 - Math.max(0, swing) * 14 - fall * 35),
            w,
            h,
            swing * 15 + lean,
        );
    }
    p.art('foot-body', cx, cy, w, h, lean);
    p.art(
        'foot-spear',
        cx + u * (62 - step * 6 - press * 36 + fall * 30),
        cy + u * (21 + step * 5 + fall * 26),
        w,
        h,
        -15 + step * 9 + press * 85 - hit * 24 - fall * 65,
    );
    p.art(
        'foot-shield',
        cx - u * (53 + step * 6 + press * 16 + fall * 34),
        cy + u * (23 - step * 5 - hit * 15 - fall * 30),
        w,
        h,
        lean + hit * 32 + fall * 115,
    );
}
function armored(
    scene: Entry,
    x: number,
    y: number,
    w: number,
    step: number,
    hit: number,
    press: number,
    fall = 0,
) {
    const u = w / 216,
        h = 192 * u,
        p = scene.p;
    const brace = Math.sin(Math.PI * press),
        slam = Math.max(0, (press - 0.68) / 0.32);
    const lean = step * 2 - hit * 9 - brace * 6 + slam * 12 - fall * 54;
    const cx = x + u * (step * 5 + hit * 10 + brace * 8 - slam * 14),
        cy = y + u * (brace * 9 + hit * 6 - Math.abs(step) * 5 + fall * 13);
    for (const side of [-1, 1]) {
        const swing = side * step;
        p.art(
            'armor-boot',
            x + u * (side * (34 + brace * 6) + swing * 10 + fall * 36),
            y + u * (72 - 10 * Math.max(0, swing) - fall * 48),
            w,
            h,
            swing * 9 - fall * 45,
        );
    }
    p.art('armor-body', cx, cy, w, h, lean);
    p.art(
        'armor-hammer',
        cx + u * (65 - 19 * slam + fall * 36),
        cy + u * (20 + step * 5 - brace * 26 + slam * 15),
        w,
        h,
        -13 - step * 6 - brace * 40 + slam * 78 - hit * 19 - fall * 92,
    );
    p.art(
        'armor-shield',
        cx - u * (37 + step * 4 + slam * 25 + fall * 49),
        cy + u * (30 - step * 4 - hit * 20 - fall * 28),
        w,
        h,
        lean + hit * 22 + fall * 124,
    );
}
function chief(
    scene: Entry,
    e: Pick<Mob, 's' | 'route'>,
    x: number,
    y: number,
    w: number,
    hit: number,
    exit?: { t: number; killed: boolean },
) {
    const road = scene.b.fieldMap.roads[e.route ?? 0],
        mirror = road.sample(e.s + 6).x < road.sample(e.s - 6).x;
    const d = mirror ? -1 : 1,
        t = exit ? 1 - exit.t / duration.exit : 0,
        fall = exit?.killed ? t : 0;
    const charge = exit ? (exit.killed ? 0 : 1) : Math.max(0, 1 - road.remainingDistance(e.s) / 34);
    const wind = Math.sin(Math.PI * charge) * (1 - hit),
        slam = Math.max(0, (charge - 0.72) / 0.28) * (1 - hit);
    const step = Math.sin(e.s / 7) * (1 - charge) * (1 - hit);
    const u = w / 216,
        h = u * 192,
        p = scene.p;
    const cx = x + d * u * (slam * 14 - wind * 8 - hit * 14 - fall * 28),
        cy = y + u * (wind * 5 + slam * 10 - Math.abs(step) * 6 + fall * 24);
    const lean = hit * 14 + wind * 9 - slam * 16 + step * 3 + fall * 63;
    if (!exit)
        p.ring(
            x,
            y + w * 0.21,
            w * (0.43 + 0.035 * Math.sin(scene.b.elapsed * 7)),
            charge ? '#ff6433' : '#ffb442',
            charge ? '#ce371d77' : '#b32b1844',
        );
    p.art(
        'chief-cape',
        cx - d * u * (13 + step * 8),
        cy + u * 6,
        w,
        h,
        d * (lean + step * 8 + wind * 16),
        mirror,
    );
    for (const side of [-1, 1]) {
        const swing = step * side;
        p.art(
            'chief-boot',
            x + d * u * (side * 37 + swing * 12 + fall * 49),
            y + u * (70 - 12 * Math.max(0, swing) - fall * 38),
            w,
            h,
            d * (swing * 13 + fall * 52),
            mirror,
        );
    }
    p.art('chief-body', cx, cy, w, h, d * lean, mirror);
    p.art(
        'chief-axe',
        cx + d * u * (70 + step * 5 - wind * 21 + slam * 9 + fall * 46 - hit * 17),
        cy + u * (27 + step * 6 - wind * 49 + slam * 9 - hit * 12 - fall * 44),
        w,
        h,
        d * (-14 + step * 8 + wind * 58 - slam * 89 + hit * 39 - fall * 124),
        mirror,
    );
    if (hit) p.spark(cx, cy, hit);
}
function drawBlade(
    scene: Entry,
    e: Pick<Mob, 's' | 'route'>,
    x: number,
    y: number,
    w: number,
    fast: boolean,
    hit: number,
    exit?: { t: number; killed: boolean },
) {
    const road = scene.b.fieldMap.roads[e.route ?? 0],
        mirror = road.sample(e.s + 6).x < road.sample(e.s - 6).x;
    const d = mirror ? -1 : 1,
        t = exit ? 1 - exit.t / duration.exit : 0,
        fall = exit?.killed ? t : 0;
    const press = exit
        ? exit.killed
            ? 0
            : 1 - t
        : Math.max(0, 1 - road.remainingDistance(e.s) / 32) * (1 - hit);
    const swing = Math.max(0, (press - 0.5) * 2),
        wind = Math.sin(Math.PI * press);
    const step = Math.sin(e.s / 7) * (1 - press) * (1 - hit),
        run = fast ? 1 : 0;
    const u = w / 216,
        h = u * 192,
        p = scene.p;
    const cx = x + d * u * (run * 8 - hit * 18 + swing * 14 - fall * 28),
        cy = y + u * (run * 6 - Math.abs(step) * 8 + fall * 21);
    const lean = -run * 16 + step * 3 + hit * 21 + wind * 8 - swing * 12 + fall * 72;
    p.art(
        'dash-scarf',
        cx - d * u * (42 + run * 14),
        cy + u * (11 + step * 6),
        w,
        h,
        d * (18 - run * 24 + step * 10 + fall * 80),
        mirror,
    );
    for (const side of [-1, 1]) {
        const stride = side * step;
        p.art(
            'dash-boot',
            x + d * u * (side * 30 + stride * (14 + run * 10) + fall * 44),
            y + u * (69 - 16 * Math.max(0, stride) - fall * 45),
            w,
            h,
            d * (stride * 26 + fall * 60),
            mirror,
        );
    }
    p.art('dash-body', cx, cy, w, h, d * lean, mirror);
    p.art(
        'dash-saber',
        cx + d * u * (35 + step * 10 - hit * 21 + swing * 18 + fall * 40),
        cy + u * (27 + step * 5 - wind * 34 - fall * 44),
        w,
        h,
        d * (step * 9 + hit * 44 + wind * 49 - swing * 90 - run * 21 - fall * 122),
        mirror,
    );
    if (hit) p.spark(cx, cy, hit);
}
function drawArcher(
    scene: Entry,
    x: number,
    y: number,
    w: number,
    step: number,
    hit: number,
    draw: number,
    fall = 0,
) {
    const p = scene.p,
        u = w / 216,
        h = u * 192;
    const cx = x - u * (hit * 13 + draw * 6),
        cy = y + u * (hit * 6 - Math.abs(step) * 7 + fall * 20);
    for (const side of [-1, 1]) {
        const swing = step * side;
        p.art(
            'bow-boot',
            x + u * (side * (26 + draw * 8) + swing * 13 - fall * 41),
            y + u * (68 - 12 * Math.max(0, swing) - fall * 39),
            w,
            h,
            swing * 14 + fall * 51,
        );
    }
    p.art('bow-body', cx, cy, w, h, step * 4 + hit * 16 + draw * 5 + fall * 64);
    // The last straight of Juma Pass points right. Draw the string between the limb tips and nock.
    const bx = cx + u * (29 + draw * 12 + fall * 46),
        by = cy + u * (29 - 13 * draw + step * 4 - fall * 25);
    const angle = step * 7 + hit * 25 - fall * 108;
    const rad = (angle * Math.PI) / 180,
        cos = Math.cos(rad),
        sin = Math.sin(rad);
    const pull = draw * 51;
    const nx = bx - pull * u * cos,
        ny = by + pull * u * sin;
    for (const side of [-1, 1]) p.beam(bx + side * 80 * u * sin, by + side * 80 * u * cos, nx, ny, '#ffdfad');
    p.art('bow-arc', bx, by, w, h, angle);
    if (draw > 0) p.art('bow-shaft', nx + 52 * u * cos, ny - 52 * u * sin, w, h, angle);
}
function ram(
    scene: Entry,
    e: Pick<Mob, 's' | 'route'>,
    x: number,
    y: number,
    w: number,
    hit: number,
    exit?: { t: number; killed: boolean },
) {
    const road = scene.b.fieldMap.roads[e.route ?? 0],
        mirror = road.sample(e.s + 6).x < road.sample(e.s - 6).x;
    const d = mirror ? -1 : 1,
        t = exit ? 1 - exit.t / duration.exit : 0,
        fall = exit?.killed ? t : 0;
    const press = exit ? 0 : Math.max(0, 1 - road.remainingDistance(e.s) / 26);
    const pull = Math.sin(press * Math.PI) * (1 - hit),
        strike = exit ? (exit.killed ? 0 : 1 - t) : Math.max(0, (press - 0.76) / 0.24) * (1 - hit);
    const u = w / 216,
        h = u * 192,
        p = scene.p;
    const cx = x - d * u * (hit * 12 + pull * 7),
        cy = y + u * (Math.sin(e.s / 5) * 3 + fall * 30);
    p.art('ram-cart', cx, cy, w, h, d * (-hit * 10 + fall * 49), mirror);
    p.art(
        'ram-beam',
        cx + d * u * (10 - 32 * pull + 42 * strike - 14 * hit + fall * 42),
        cy + u * (4 + hit * 8 - fall * 48),
        w,
        h,
        d * (hit * 14 - fall * 96),
        mirror,
    );
    for (const side of [-1, 1])
        p.art(
            'ram-wheel',
            x + side * u * (54 + fall * 59),
            y + u * (54 - fall * 24),
            w,
            h,
            (-d * e.s * 216 * 180) / (96 * 34 * Math.PI) + side * fall * 130,
        );
    if (hit) p.spark(cx, cy, hit);
}
function elite(
    scene: Entry,
    x: number,
    y: number,
    w: number,
    step: number,
    hit: number,
    press: number,
    fall = 0,
) {
    const p = scene.p,
        u = w / 216,
        h = u * 192;
    const wind = Math.sin(Math.PI * press),
        slash = Math.max(0, (press - 0.64) / 0.36);
    const lean = step * 3 - hit * 13 - wind * 7 + slash * 14 - fall * 63;
    const cx = x + u * (hit * 14 + wind * 6 - slash * 13),
        cy = y + u * (hit * 6 + wind * 5 - Math.abs(step) * 7 + fall * 14);
    p.art('elite-cape', cx + u * (step * 8 + fall * 36), cy + u * 13, w, h, lean - step * 11 + wind * 20);
    for (const side of [-1, 1]) {
        const swing = side * step;
        p.art(
            'elite-boot',
            x + u * (side * 33 + swing * 12 + fall * 44),
            y + u * (70 - 12 * Math.max(0, swing) - fall * 35),
            w,
            h,
            swing * 12 - fall * 53,
        );
    }
    p.art('elite-body', cx, cy, w, h, lean);
    for (const side of [-1, 1]) {
        const angle = side * (-24 + step * 6 + hit * 61 + wind * 36 - fall * 72) + slash * 88;
        p.art(
            'elite-blade',
            cx + u * (side * (61 - 35 * hit - 19 * wind + fall * 41) - slash * 35),
            cy + u * (29 + side * step * 7 - hit * 13 - wind * 35 + slash * 9 - fall * 37),
            w,
            h,
            angle,
            side < 0,
        );
    }
}
function cavalry(
    scene: Entry,
    e: Pick<Mob, 's' | 'route'>,
    x: number,
    y: number,
    w: number,
    hit: number,
    exit?: { t: number; killed: boolean },
) {
    const road = scene.b.fieldMap.roads[e.route ?? 0];
    const right = road.sample(e.s + 6).x > road.sample(e.s - 6).x;
    const dir = right ? -1 : 1;
    const t = exit ? 1 - exit.t / duration.exit : 0;
    const fall = exit?.killed ? t : 0;
    const charge = exit
        ? exit.killed
            ? 0
            : 1 - t
        : Math.max(0, 1 - road.remainingDistance(e.s) / 38) * (1 - hit);
    const phase = e.s / 6.5,
        stride = Math.sin(phase),
        lift = (1 - Math.cos(phase)) * 0.5;
    const u = w / 216,
        h = (w * 8) / 9;
    const cx = x + dir * u * (hit * 13 - charge * 9 + fall * 28),
        cy = y + u * (hit * 6 - lift * 10 + fall * 23);
    function layer(name: string, dx: number, dy: number, angle: number) {
        scene.p.art(name, cx + dir * u * dx, cy + u * dy, w, h, dir * angle, right);
    }
    for (const pair of [-1, 1]) {
        for (const leg of [-1, 1]) {
            const swing = pair * Math.sin(phase + leg * 0.48);
            layer(
                'horse-leg',
                leg * 39 + swing * 12,
                60 + lift * 5 - 9 * Math.max(0, pair * stride) - fall * 26,
                leg * 11 + swing * 33 - fall * 50,
            );
        }
    }
    layer('horse-mount', 0, 0, stride * 3 - hit * 9 + charge * 5 - fall * 24);
    layer(
        'horse-rider',
        hit * 14 - charge * 10 + fall * 42,
        -lift * 5 - fall * 32,
        4 * stride - hit * 17 + charge * 12 - fall * 75,
    );
    layer(
        'horse-lance',
        -5 + hit * 17 - charge * 21 + fall * 40,
        8 - lift * 5 - hit * 9 + charge * 5,
        24 + stride * 5 + hit * 32 - charge * 24 - fall * 102,
    );
    if (hit) scene.p.spark(cx - dir * w * 0.16, cy, hit);
}
function drawEnemy(scene: Entry, e: Mob, k: number) {
    const p = scene.p,
        data = scene.b.c.enemies[e.kind];
    const { x, y } = scene.screen(e),
        w = data.size * k;
    const impact = (scene.flow.impacts.get(e.id) ?? 0) / duration.hit;
    if (data.enemyId === 'soldier' || data.enemyId === 'armor') {
        const left = scene.b.fieldMap.roads[e.route ?? 0].remainingDistance(e.s);
        if (data.enemyId === 'armor') {
            const press = Math.max(0, 1 - left / 24);
            armored(
                scene,
                x,
                y,
                w,
                Math.sin(e.s / 10 + e.id) * (1 - impact) * (1 - press),
                impact,
                press * (1 - impact),
            );
            if (impact) p.spark(x - w * 0.17, y, impact);
            return;
        }
        const press = Math.max(0, 1 - left / 22) * (1 - impact);
        infantry(scene, x, y, w, Math.sin(e.s / 7 + e.id) * (1 - impact) * (1 - press), impact, press);
        if (impact) p.spark(x - w * 0.22, y, impact);
        return;
    }
    if (data.enemyId === 'elite') {
        const left = scene.b.fieldMap.roads[e.route ?? 0].remainingDistance(e.s);
        const press = Math.max(0, 1 - left / 28);
        elite(
            scene,
            x,
            y,
            w,
            Math.sin(e.s / 8 + e.id) * (1 - press) * (1 - impact),
            impact,
            press * (1 - impact),
        );
        if (impact) p.spark(x, y, impact);
        return;
    }
    if (data.enemyId === 'archer') {
        const aiming = (e.windupLeft ?? 0) > 0;
        const draw = aiming ? (1 - (0.85 * e.windupLeft!) / data.windup!) * (1 - 0.4 * impact) : 0;
        drawArcher(scene, x, y, w, aiming ? 0 : Math.sin(e.s / 8 + e.id) * (1 - impact), impact, draw);
        if (impact) p.spark(x, y, impact);
        return;
    }
    if (data.enemyId === 'blade') return drawBlade(scene, e, x, y, w, scene.b.sprinting(e), impact);
    if (data.enemyId === 'siege') return ram(scene, e, x, y, w, impact);
    if (data.enemyId === 'cavalry') return cavalry(scene, e, x, y, w, impact);
    if (data.enemyId === 'boss') return chief(scene, e, x, y, w, impact);
    p.art(data.sprite, x, y, w, (w * 8) / 9);
}

// Resolve overlaps in display space without changing simulation or targeting order.
function drawEnemyStatus(scene: Entry, k: number) {
    const { b, p } = scene;
    let mudCount = 0;
    const bars = b.mobs.map((e) => {
        const data = b.c.enemies[e.kind];
        const inMud = b.road.mud.length > 0 && b.road.inMud(e.s);
        if (inMud) mudCount++;
        const { x, y } = scene.screen(e),
            w = data.size * k;
        const priority =
            data.ability !== 'leak' || ['boss', 'elite', 'siege'].includes(data.enemyId)
                ? 2
                : e.hp < e.max
                  ? 1
                  : 0;
        return { e, data, x, y, w, top: y - w / 2, priority, inMud };
    });
    bars.sort(
        (a, b) =>
            b.priority - a.priority ||
            Number(b.data.enemyId === 'boss') - Number(a.data.enemyId === 'boss') ||
            Number(a.data.enemyId === 'elite') - Number(b.data.enemyId === 'elite') ||
            b.e.s - a.e.s,
    );
    const visible: typeof bars = [];
    for (const bar of bars) {
        const { x, top, w, priority } = bar;
        if (
            (priority < 2 || bar.data.enemyId === 'elite' || bar.data.enemyId === 'siege') &&
            visible.some(
                (other) =>
                    Math.abs(other.x - x) < (other.w + w) * 0.425 + 4 &&
                    (Math.abs(other.top - top) < 14 ||
                        // A following unit's bar can cross the elite's face on vertical roads.
                        (priority < 2 &&
                            (other.data.enemyId === 'elite' ||
                                other.data.enemyId === 'siege' ||
                                other.data.enemyId === 'boss') &&
                            top >= other.top - 37 &&
                            top <= other.y + other.w * 0.4)),
            )
        )
            continue;
        visible.push(bar);
    }
    // Paint named threats last so their warnings stay in front.
    const marked: typeof bars = [];
    for (const bar of visible.reverse()) {
        const { e, data, x, y, top, w, inMud } = bar;
        p.box(x, top, w * 0.85, 11, ink, 4);
        const health = ((w * 0.85 - 4) * e.hp) / e.max;
        p.box(x - w * 0.425 + 2 + health / 2, top, health, 7, e.left > 0 || inMud ? '#85eafa' : '#f25330', 3);
        // Leave the lane clear and share one badge when enemies bunch up.
        if (inMud && !marked.some((m) => Math.abs(m.y - y) < 42 && Math.abs(m.x - x) < 42)) {
            const badgeX = Math.min(696, x + w / 2 + 22);
            p.box(badgeX, y, 38, 38, '#103e42', 12, '#85eafa', 3);
            p.text('慢', badgeX, y, 26, '#adfbff');
            marked.push(bar);
        }
        if (data.enemyId === 'boss') {
            const near = b.fieldMap.roads[e.route ?? 0].remainingDistance(e.s) < 200;
            const labelY = Math.max(208, top - 21);
            const labelX = Math.max(72, Math.min(648, x));
            p.box(labelX, labelY, near ? 138 : 84, 32, '#922310', 9, gold, 3);
            p.text(near ? '首领逼近' : data.name, labelX, labelY, 23, ivory);
        } else if (data.ability === 'sprint') {
            const fast = scene.b.sprinting(e);
            const labelY = Math.max(221, top - 20);
            p.box(x, labelY, 78, 27, fast ? '#a13414' : '#155353', 8);
            p.text(fast ? '疾跑' : data.name, x, labelY, 20, fast ? gold : ivory);
        } else if (data.ability === 'shootGate') {
            const aiming = (e.windupLeft ?? 0) > 0;
            const labelY = Math.max(221, top - 20);
            p.box(x, labelY, 118, 27, aiming ? '#73367e' : '#46356e', 8);
            p.text(
                aiming ? '放箭 ' + (Math.ceil(e.windupLeft! * 10 - 1e-9) / 10).toFixed(1) + '秒' : data.name,
                x,
                labelY,
                20,
                ivory,
            );
            if (aiming) {
                const width = (110 * e.windupLeft!) / data.windup!;
                p.box(x - 55 + width / 2, labelY + 12, width, 3, '#e9a6ff', 1);
            }
        } else if ((data.enemyId === 'elite' || data.enemyId === 'siege') && top >= 219) {
            const labelY = top - 20;
            const siege = data.enemyId === 'siege';
            const close = siege && b.fieldMap.roads[e.route ?? 0].remainingDistance(e.s) < 26;
            p.box(x, labelY, close ? 110 : siege ? 78 : 66, 26, siege ? '#8b2e18' : ink, 9);
            p.text(close ? '撞门 ' + data.hit : data.name, x, labelY, 20, siege ? ivory : gold);
        }
    }
    return mudCount;
}
// Forecast only the pose. Battle.attack still owns target selection, damage and contact.
function prepareSwing(scene: Entry, slot: number) {
    const b = scene.b,
        u = b.slots[slot]!;
    if (b.mode !== 'fight' || u.cd > 0.4) return;
    const { origin, target, reach } = b.range(slot, u.kind);
    if (target) return { x: target.x, y: target.y, left: u.cd };
    let best: { x: number; y: number; left: number } | undefined;
    for (const e of b.mobs) {
        const data = b.c.enemies[e.kind];
        const speed =
            data.speed * (b.sprinting(e) ? data.sprintMultiplier! : 1) * (1 - (e.left > 0 ? e.slow : 0));
        if (e.hp <= 0 || e.windupLeft || Math.hypot(e.x - origin.x, e.y - origin.y) > reach + speed * 0.4)
            continue;
        const road = b.fieldMap.roads[e.route ?? 0];
        for (let step = 1; step <= 12; step++) {
            const left = step / 30;
            if (best && left >= best.left) break;
            const s = road.travel(e.s, speed * left);
            if (s >= road.length) break;
            const p = road.sample(s);
            if (Math.hypot(p.x - origin.x, p.y - origin.y) <= reach) {
                best = { x: p.x, y: p.y, left: Math.max(left, u.cd) };
                break;
            }
        }
    }
    const spawn = b.plan[b.cursor];
    if (spawn && spawn.at - b.time <= 0.4) {
        const p = b.fieldMap.roads[spawn.route ?? 0].sample(0);
        const left = Math.max(u.cd, spawn.at - b.time);
        if ((!best || left < best.left) && Math.hypot(p.x - origin.x, p.y - origin.y) <= reach)
            return { x: p.x, y: p.y, left };
    }
    return best;
}

// Each row gives seconds from impact, torso offsets/tilt, grip offsets/tilt and free hand offsets.
// Positive angles here are clockwise in the board's downwards Y coordinates.
const swingKeys = [
    [-0.4, 0, 0, 0, 0, 0, 0, 0, 0],
    [-0.28, -6, 9, -7, -6, 9, -20, 12, 5],
    [-0.13, -7, -6, -10, -8, -48, -48, 22, -16],
    [-0.08, -5, -7, -9, -6, -52, -43, 22, -19],
    [0, 13, 10, 12, 21, 11, 94, 35, 11],
    [0.06, 13, 10, 12, 21, 11, 94, 35, 11],
    [0.17, 8, 6, 7, 17, 7, 73, 23, 7],
    [0.32, -2, -3, -3, -4, -6, -9, -4, -4],
    [0.4, 0, 0, 0, 0, 0, 0, 0, 0],
];
// Each hand leads for half a turn. Keep the other axe close to the shoulder.
function axeStroke(phase: number) {
    const hand = phase < 0.45 ? 1 : -1;
    const progress = hand === 1 ? phase / 0.45 : (phase - 0.45) / 0.55;
    return { hand, angle: (hand === 1 ? 0 : Math.PI) + 0.42 + 1.85 * progress, progress };
}
function drawLi(scene: Entry, slot: number, x: number, y: number, w: number) {
    const b = scene.b,
        u = b.slots[slot]!,
        p = scene.p;
    const hit = scene.fx.find((f) => f.kind === 'attack' && f.unit === u.id && f.slot === slot);
    const prep = hit ? undefined : prepareSwing(scene, slot);
    const origin = b.stand(slot);
    const side = ((hit ?? prep)?.x ?? origin.x) < origin.x ? -1 : 1;
    const wind = prep ? Math.max(0, 1 - prep.left / 0.22) : 0;
    const phase = hit ? 1 - hit.t / duration.sweep : 0;
    const turn = phase * 2 * Math.PI;
    const k = w / 216;
    const layer = (name: string, dx: number, dy: number, angle: number, flip = false) =>
        p.art(name, x + k * dx, y + k * dy, w, (w * 8) / 9, -angle, flip);
    layer('li-legs', 0, 0, 0);
    if (!hit) {
        layer('li-body', -side * wind * 10, wind * 9, -side * wind * 16, side < 0);
        for (const d of [-1, 1])
            layer('li-axe', 57 * d, 19 + wind * d * side * 22, d * (-86 + wind * 32), d < 0);
        return;
    }
    const aim = Math.atan2(hit.y - origin.y, hit.x - origin.x);
    const stroke = axeStroke(phase);
    const angle = aim + stroke.angle;
    const grip = (active: boolean) => {
        const a = active ? angle : angle + Math.PI - 0.65;
        const dx = Math.cos(a),
            dy = Math.sin(a);
        const extension = active ? 1 - 0.38 * stroke.progress : 0;
        const size = w * (0.7 + 0.36 * extension - 0.16 * Math.abs(dy));
        const tilt = (a * 180) / Math.PI - (1 - extension) * 65 * (dx < 0 ? -1 : 1);
        p.art(
            'li-axe',
            x + dx * (43 + 34 * extension) * k,
            y + (6 + dy * 26) * k,
            size,
            (size * 8) / 9,
            -tilt,
        );
    };
    grip(false);
    layer(
        Math.cos(turn) < 0 ? 'li-back' : 'li-body',
        side * 13 * Math.cos(turn),
        -6 + 9 * Math.sin(turn),
        side * 12 * Math.cos(turn),
        side < 0,
    );
    grip(true);
}
function drawQin(scene: Entry, slot: number, x: number, y: number, w: number) {
    const b = scene.b,
        u = b.slots[slot]!,
        p = scene.p;
    const hit = scene.fx.find((f) => f.kind === 'attack' && f.unit === u.id && f.slot === slot);
    const prep = hit ? undefined : prepareSwing(scene, slot);
    const target = hit ?? prep,
        k = w / 216;
    const end = target ? scene.screen(target) : { x: x + w, y };
    const side = end.x < x ? -1 : 1;
    const left = prep?.left ?? 0.4;
    const lift = Math.min(1, (0.4 - left) / 0.23);
    const strike = hit ? 1 : Math.max(0, 1 - left / 0.1) ** 2;
    const phase = hit ? 1 - hit.t / duration.heavy : 0;
    const press = strike * Math.min(1, (1 - phase) / 0.82);
    const brace = lift * (1 - strike);
    const cy = y + (19 - 32 * brace + 10 * press) * k;
    const aim = Math.atan2(end.y - cy, Math.abs(end.x - x));
    const angle = -0.62 - 1.55 * brace + (aim + 0.62) * press;
    const length = (82 + 60 * brace) * k * (1 - press) + Math.hypot(end.x - x, end.y - cy) * press;
    const reach = (d: number) => ({ x: x + side * Math.cos(angle) * d, y: cy + Math.sin(angle) * d });
    const head = reach(length),
        tail = reach(-54 * k);
    const rotation = (-side * angle * 180) / Math.PI;
    p.art('qin-legs', x, y, w, (w * 8) / 9, 0, side < 0);
    p.art(
        'qin-body',
        x + side * k * (21 * press - 11 * brace),
        y + k * (11 * press - 7 * brace),
        w,
        (w * 8) / 9,
        side * (18 * brace - 19 * press),
        side < 0,
    );
    p.art(
        'qin-shaft',
        (head.x + tail.x) / 2,
        (head.y + tail.y) / 2,
        ((length + 54 * k) * 216) / 198,
        (w * 8) / 9,
        rotation,
        side < 0,
    );
    for (const d of [-31, Math.min(40, length / k - 28)]) {
        const fist = reach((d + press * 12) * k);
        p.art('qin-fist', fist.x, fist.y, w, (w * 8) / 9, rotation, side < 0);
    }
    const size = w * (0.87 + 0.5 * brace + 0.41 * press);
    p.art('qin-mace', head.x, head.y, size, (size * 8) / 9, rotation, side < 0);
}
function drawRubble(scene: Entry, point: { x: number; y: number }, phase: number) {
    // Deterministic parabolic paths, independent of gameplay randomness.
    for (let i = 0; i < 6; i++) {
        const t = phase * (1 + (i % 3) * 0.12);
        if (t >= 1) continue;
        const dx = (i % 2 ? 1 : -1) * (12 + (64 + i * 11) * t);
        const dy = (i < 2 ? 48 : 16) * t - 4 * (16 + (i % 3) * 17) * t * (1 - t);
        const size = (21 + (i % 3) * 5) * (1 - t * t);
        scene.p.art('qin-rock', point.x + dx, point.y + dy, size, (size * 8) / 9, dx * 4);
    }
}
function drawShi(scene: Entry, slot: number, x: number, y: number, w: number) {
    const b = scene.b,
        u = b.slots[slot]!,
        p = scene.p;
    const hit = scene.fx.find((f) => f.kind === 'attack' && f.unit === u.id && f.slot === slot);
    const prep = hit ? undefined : prepareSwing(scene, slot);
    const target = hit ?? prep,
        k = w / 216;
    const wind = prep ? Math.max(0, 1 - prep.left / 0.2) : 0;
    const phase = hit ? 1 - hit.t / duration.attack : 0;
    const power = hit ? 1 - phase : 0;
    const follow = Math.sin(Math.PI * phase);
    const cy = y + k * (19 + 7 * wind - 9 * power);
    const end = target ? scene.screen(target) : { x: x + w, y: cy };
    const side = end.x < x ? -1 : 1;
    const aim = Math.atan2(end.y - cy, Math.abs(end.x - x));
    const ready = -0.32;
    const angle = hit ? ready + (aim - ready) * power + 1.25 * follow : ready + (aim - ready - 1.12) * wind;
    const axisX = side * Math.cos(angle),
        axisY = Math.sin(angle);
    p.art('shi-legs', x, y, w, (w * 8) / 9, 0, side < 0);
    p.art(
        'shi-body',
        x + side * k * (16 * power - 10 * wind - 11 * follow),
        y + k * (6 * wind - 4 * power + 4 * follow),
        w,
        (w * 8) / 9,
        side * (15 * wind - 17 * power + 22 * follow),
        side < 0,
    );
    // The gold cap is 100 source pixels from centre. Slide the shaft through
    // both grips so its tip lands on the combat event even at maximum reach.
    const distance = Math.hypot(end.x - x, end.y - cy);
    const tip = 100 * k + (distance - 100 * k) * power * power;
    const half = Math.max(100 * k, (tip + 60 * k) / 2);
    const centre = tip - half;
    p.art(
        'shi-staff',
        x + axisX * centre,
        cy + axisY * centre,
        half * 2.16,
        (w * 8) / 9,
        (-side * angle * 180) / Math.PI,
        side < 0,
    );
    for (const grip of [-36 + 26 * power, 34 + 22 * power]) {
        const a = Math.max(centre - half + 10 * k, Math.min(tip - 8 * k, grip * k));
        p.art(
            'shi-fist',
            x + axisX * a,
            cy + axisY * a,
            w,
            (w * 8) / 9,
            (-side * angle * 180) / Math.PI,
            side < 0,
        );
    }
}
function drawWu(scene: Entry, slot: number, x: number, y: number, w: number) {
    const b = scene.b,
        u = b.slots[slot]!,
        p = scene.p;
    const hit = scene.fx.find((f) => f.kind === 'attack' && f.unit === u.id && f.slot === slot);
    const prep = hit ? undefined : prepareSwing(scene, slot);
    const target = hit ?? prep,
        origin = b.stand(slot);
    const side = target && target.x < origin.x ? -1 : 1;
    const aim = target ? (Math.atan2(target.y - origin.y, Math.abs(target.x - origin.x)) * 180) / Math.PI : 0;
    const wind = prep ? Math.min(1, (0.4 - prep.left) / 0.26) : 0;
    // Both cuts share one attack. The second wrist follows 50 ms after contact.
    const phase = hit ? 1 - hit.t / duration.attack : 0;
    const first = hit ? Math.min(1, hit.t / 0.13) : 0;
    const second = hit ? Math.min(1, phase / 0.3, hit.t / 0.075) : 0;
    const lean = Math.max(first, second);
    const layer = (name: string, dx: number, dy: number, angle: number) =>
        p.art(name, x + (side * dx * w) / 216, y + (dy * w) / 216, w, (w * 8) / 9, -angle * side, side < 0);
    layer('wu-legs', 0, 0, 0);
    layer('wu-body', 20 * lean - 8 * wind, 9 * wind - 6 * lean, 14 * first - 18 * second - 9 * wind);
    const radians = (aim * Math.PI) / 180;
    const reach = (amount: number) => amount * Math.cos(radians);
    const lift = (amount: number) => amount * Math.sin(radians);
    layer(
        'wu-blade',
        49 + reach(27 * first),
        16 + lift(35 * first) - 21 * wind,
        -69 - 32 * wind + (aim + 85) * first,
    );
    layer(
        'wu-blade',
        -54 + second * (74 + reach(20)),
        16 + lift(46 * second) + 12 * wind,
        -100 - 38 * wind + (aim + 84) * second,
    );
}
// Animate during cooldown. Only the combat event can put an arrow on the hit point.
function drawHua(scene: Entry, slot: number, x: number, y: number, w: number) {
    const b = scene.b,
        u = b.slots[slot]!,
        p = scene.p;
    const hit = scene.fx.find((f) => f.kind === 'attack' && f.unit === u.id && f.slot === slot);
    const prep = hit ? undefined : prepareSwing(scene, slot);
    const target = hit ?? prep,
        k = w / 216,
        cy = y + 14 * k;
    const end = target ? scene.screen(target) : { x: x + w, y: cy };
    const dx = end.x - x,
        dy = end.y - cy,
        distance = Math.hypot(dx, dy);
    const side = dx < 0 ? -1 : 1;
    const angle = Math.atan2(dy, Math.abs(dx));
    const cos = Math.cos(angle),
        sin = Math.sin(angle);
    const point = (a: number, h = 0) => ({
        x: x + side * k * (a * cos - h * sin),
        y: cy + k * (a * sin + h * cos),
    });
    const layer = (name: string, a: number) => {
        const pos = point(a);
        p.art(name, pos.x, pos.y, w, (w * 8) / 9, (-side * angle * 180) / Math.PI, side < 0);
    };
    const left = prep?.left ?? 0.4;
    const flight = Math.min(0.16, Math.max(0.085, distance / 1700));
    const draw = Math.min(1, Math.max(0, (0.36 - left) / (0.36 - flight)));
    const released = !!hit || left <= flight;
    const recoil = hit ? hit.t / duration.attack : 0;
    const bow = 54 + 10 * draw - 6 * recoil;
    const string = released ? bow - 34 : bow - 40 - 54 * draw;
    const nock = point(string);
    p.art('hua-legs', x, y, w, (w * 8) / 9, 0, side < 0);
    p.art(
        'hua-body',
        x - side * k * (6 * draw + 15 * recoil),
        y + 3 * k * draw,
        w,
        (w * 8) / 9,
        side * (6 * draw + 12 * recoil),
        side < 0,
    );
    for (const h of [-67, 67]) {
        const tip = point(bow - 33, h);
        p.beam(tip.x, tip.y, nock.x, nock.y, '#fff5cc');
    }
    layer('hua-bow', bow);
    if ((prep && left <= 0.36) || (hit && recoil > 0.76)) {
        const travel = hit ? 1 : Math.min(0.97, Math.max(0, 1 - left / flight));
        const start = released ? -30 : string;
        // The arrow has 56 units behind its pivot and 62 ahead. Leave room for
        // forward travel even when a target passes directly beside the post.
        const length = distance / k;
        const held = Math.min(start + 118, length * 0.76);
        const tip = held + (length - held) * travel;
        if (travel > 0 && !hit && tip > 120) {
            const tail = point(tip - 116);
            const wake = point(Math.max(0, tip - 166));
            p.beam(wake.x, wake.y, tail.x, tail.y, '#ffd46999');
        }
        layer('hua-arrow', tip - 62);
    }
    layer('hua-hand', released ? -30 - 17 * recoil : string);
}
function drawLin(scene: Entry, slot: number, x: number, y: number, w: number) {
    const b = scene.b,
        u = b.slots[slot]!,
        p = scene.p;
    const hit = scene.fx.find((f) => f.kind === 'attack' && f.unit === u.id && f.slot === slot);
    const prep = hit ? undefined : prepareSwing(scene, slot);
    const target = hit ?? prep,
        origin = b.stand(slot);
    const side = target && target.x < origin.x ? -1 : 1;
    const aim = target ? Math.atan2(target.y - origin.y, Math.abs(target.x - origin.x)) : -0.32;
    const wind = prep ? Math.min(1, (0.4 - prep.left) / 0.28) : 0;
    const push = hit ? Math.min(1, hit.t / 0.11) : 0;
    const angle = -0.32 + (aim + 0.32) * (hit ? Math.sqrt(push) : wind);
    const k = w / 216;
    p.art('lin-legs', x, y, w, (w * 8) / 9, 0, side < 0);
    p.art(
        'lin-body',
        x + side * k * (16 * push - 10 * wind),
        y + k * (10 * wind + 5 * push),
        w,
        (w * 8) / 9,
        side * (6 * wind - 11 * push),
        side < 0,
    );
    // Extend along the attack axis only, keeping the resting silhouette unchanged.
    const thrust = 52 * push - 15 * wind;
    p.art(
        'lin-pike',
        x + side * k * (2 + thrust * Math.cos(angle)),
        y + k * (17 + 9 * wind + thrust * Math.sin(angle)),
        w * (1 + 0.42 * push),
        (w * 8) / 9,
        (-side * angle * 180) / Math.PI,
        side < 0,
    );
}
function drawLu(scene: Entry, slot: number, x: number, y: number, w: number) {
    const b = scene.b,
        u = b.slots[slot]!,
        p = scene.p;
    const hit = scene.fx.find((f) => f.kind === 'attack' && f.unit === u.id && f.slot === slot);
    const prep = hit ? undefined : prepareSwing(scene, slot);
    const time = hit ? duration.swing - hit.t : prep ? -Math.max(1 / 30, prep.left) : -0.4;
    const index = swingKeys.findIndex((key, i) => i > 0 && time <= key[0]);
    const a = swingKeys[index - 1],
        z = swingKeys[index];
    const t = (time - a[0]) / (z[0] - a[0]);
    const at = (i: number) => a[i] + (z[i] - a[i]) * t;
    const side = (hit?.x ?? prep?.x ?? b.stand(slot).x) < b.stand(slot).x ? -1 : 1;
    const breath = hit || prep ? 0 : Math.sin(b.elapsed * 5 + slot) * 3;
    const layer = (name: string, dx = 0, dy = 0, angle = 0) =>
        p.art(
            name,
            x + (side * dx * w) / 216,
            y + (dy * w) / 216,
            w,
            (w * 8) / 9,
            -side * angle || 0,
            side < 0,
        );
    if (time >= -0.08 && time < 0.09) {
        // A tapered trail follows the crescent, behind the hands and face.
        const arc = (at(6) * Math.PI) / 180;
        const radius = w * 0.38;
        const cx = x + (side * (45 + at(4)) * w) / 216,
            cy = y + ((at(5) - 1) * w) / 216;
        for (let j = 0; j < 6; j++) {
            const angle = arc + 0.31 - j * 0.23;
            p.beam(
                cx + side * radius * Math.sin(angle),
                cy - radius * Math.cos(angle),
                cx + side * radius * Math.sin(angle - 0.23),
                cy - radius * Math.cos(angle - 0.23),
                ['#fff8d9', '#ffeb9c', '#ffcf61', '#ffbe4199', '#ffad3255', '#ffad3222'][j],
            );
        }
    }
    layer('lu-legs');
    layer('lu-body', at(1), at(2) + breath, at(3));
    layer('lu-fist', -68 + at(7), -1 + at(8) + breath);
    layer('lu-staff', 45 + at(4), -1 + at(5) + breath, at(6));
}
export function board(scene: Entry) {
    const p = scene.p,
        b = scene.b,
        c = b.c;
    terrain(scene);
    const k = scene.mapScale;
    const sel = b.slots[scene.selected];
    const target = scene.touch.target;
    const dest = target ? scene.at(target) : -1;
    const preview =
        dest >= 0 && dest < b.field && b.result(scene.selected, dest) !== 'cancel' ? dest : scene.selected;
    const burst = sel && b.result(scene.selected, dest) === 'merge' ? b.burstAt(dest) : undefined;
    if (burst) {
        const center = scene.slot(dest);
        p.ring(center.x, center.y, burst.radius * k, '#ffb160', '#ff652e44');
    } else if (sel && preview < b.field) drawPreview(scene, preview, sel.kind);
    for (const f of scene.fx) {
        if (f.kind === 'merge') {
            if (f.radius) p.ring(f.x, f.y, f.radius * k, '#ffb160', '#ff652e44');
            continue;
        }
        if (f.kind === 'arrow') {
            const from = scene.screen(f);
            const gate = scene.screen(b.road.points[b.road.points.length - 1]);
            p.beam(from.x, from.y, gate.x, gate.y, '#f1a6ff');
            p.spark(gate.x, gate.y, f.t / 0.3);
            continue;
        }
        const pos = scene.slot(f.slot),
            end = scene.screen(f),
            h = c.heroes[f.hero];
        if (h.shape === 'area') {
            const point = h.center === 'self' ? pos : end;
            if (h.heroId === 'lu') {
                const phase = 1 - f.t / duration.swing;
                const radius = h.radius * k * Math.min(1, 0.1 + phase * 1.55);
                p.area(pos, h.reach * k, point, radius);
                if (phase < 0.35) {
                    const r = heroRadius(scene, f.slot);
                    const tip = pos.x + Math.sign(end.x - pos.x || 1) * 1.27 * r * fieldHeroScale;
                    p.beam(tip, pos.y + 0.13 * r, end.x, end.y, '#ffdc78');
                    p.ring(tip, pos.y + 0.13 * r, 6 + phase * 48, '#fff4b2', '#ffae3355');
                    p.ring(end.x, end.y, 8 + phase * 60, '#fff4b2', '#ffae3355');
                }
            } else if (h.heroId === 'li') {
                const phase = 1 - f.t / duration.sweep;
                const angle = Math.atan2(end.y - pos.y, end.x - pos.x) + axeStroke(phase).angle;
                const r = h.radius * k;
                p.weaponTrail(
                    pos,
                    { x: pos.x + r * Math.cos(angle), y: pos.y + r * Math.sin(angle) },
                    h.heroId,
                    phase,
                );
            } else p.area(pos, h.reach * k, point, h.radius * k * (1 - f.t * 4));
        } else if (h.shape === 'strip') {
            const axis = direction(pos, end),
                length = k * Math.min(h.length, h.reach);
            p.weaponTrail(
                pos,
                { x: pos.x + axis.x * length, y: pos.y + axis.y * length },
                h.heroId,
                1 - f.t / duration.attack,
            );
        } else if (!h.melee) {
            const distance = Math.hypot(end.x - pos.x, end.y - pos.y);
            const fraction = h.heroId === 'hua' ? Math.min(1, 56 / Math.max(1, distance)) : 1;
            p.weaponTrail(
                { x: end.x + (pos.x - end.x) * fraction, y: end.y + (pos.y - end.y) * fraction },
                end,
                h.heroId,
                1 - f.t / duration.attack,
            );
        }
    }
    const { enemies, boss, hudWarning: warning, archer, blade } = b.forecast;
    const forecast = (boss ? '首领到门即败  ·  ' : '来敌  ·  ') + enemies;
    const wide = forecast.length > 23;
    p.art('hud-scroll', 360, 162, 720, 49);
    if (!wide) p.text(b.fieldMap.map.name, 102, 162, 22, '#872d17');
    p.text(
        forecast,
        wide ? 360 : 439,
        162,
        wide ? Math.min(21, Math.floor(630 / forecast.length)) : 21,
        warning ? '#952718' : '#40251a',
    );
    const extra = scene.safeMargin;
    const headerY = 35 - extra,
        hpY = 84 - extra;
    p.art('hud-wood', 360, -extra - 189, 720, 382);
    p.art('hud-wood', 360, 70 - extra / 2, 720, 140 + extra);
    p.art('hud-head', 360, 70 - extra, 720, 142);
    if (scene.flow.flash > 0) p.box(360, 70 - extra, 720, 140, '#8d382855', 0);
    p.text(b.level.name, 98, headerY, 25);
    const adviser = c.advisers[scene.battleAdviser];
    p.text(adviser.name + '随行     ·     ' + describe(adviser), 360, 125 - extra, 23, '#f1ce96');
    p.text(
        b.endless
            ? (scene.eventId ? '挑战 ' : '第 ') + (b.wave + 1) + ' 波'
            : '第 ' + (b.wave + 1) + ' / ' + b.level.waves.length + ' 波',
        252,
        headerY,
        23,
        gold,
    );
    p.text(clock(b.elapsed), 394, headerY, 23);
    const speed = scene.flow.speed;
    command(
        scene,
        514,
        headerY,
        116,
        56,
        speed + '倍速',
        () => {
            if (b.active) scene.flow.speed = speed === 3 ? 1 : speed + 1;
        },
        teal,
        24,
        speed === 1 ? ivory : gold,
    );
    p.text('本波 ' + b.cursor + '/' + b.plan.length, 454, hpY - 1, 19, ivory);
    command(
        scene,
        643,
        headerY,
        115,
        56,
        '暂停',
        () => {
            if (b.active) {
                scene.cancel();
                scene.bondOffset = 0;
                b.paused = true;
            }
        },
        teal,
        23,
    );
    const lost = 270 * (1 - b.gate / c.gate);
    if (lost > 0) p.box(344 - lost / 2, hpY, lost, 24, '#321f19', 3);
    if (b.gate <= 300 && lost < 270) p.box(74 + (270 - lost) / 2, hpY, 270 - lost, 24, red, 3);
    p.text(
        '寨门  ' + b.gate + ' / ' + c.gate + (b.shield ? '   盾 ' + b.shield : ''),
        209,
        hpY - 1,
        b.shield ? 17 : 21,
    );
    p.art('hud-coin', 549, hpY, 39, 39);
    p.text(
        String(b.coins),
        623,
        hpY - 1,
        b.coins > 99999 ? 21 : 27,
        b.blocked === '铜钱不足' ? '#ffad76' : gold,
    );
    p.art('hud-wood', 360, 1440 + extra, 720, 322);
    p.art('hud-foot', 360, 1084 + extra / 2, 720, 392 + extra);

    let pairKind = -1;
    for (let i = 0; i < b.slots.length; i++) {
        const { x, y } = scene.slot(i),
            u = b.slots[i],
            reserve = i >= b.field;
        const postRadius = reserve ? 55 : b.stand(i).radius * k;
        if (!reserve && b.fieldMap.map.chapterId < 11 && !fieldsWithArrows.has(b.fieldMap.map.backgroundRef))
            p.art(b.fieldMap.map.artRefs.slot, x, y, postRadius * 2, postRadius * 2);
        const pair = !!u && b.slots.some((other, j) => other && b.result(j, i) === 'merge');
        if (pair && (pairKind < 0 || i === scene.selected)) pairKind = u.kind;
        const result = b.result(scene.selected, i);
        if (reserve) {
            p.art('hud-slot', x, y, 122, 125);
            if (pair) p.box(x, y, 117, 119, '#ffd36d20', 13, gold, 4);
            if (!u) p.text('储备', x, y, 22, '#efd6a6');
            else {
                const hero = c.heroes[u.kind];
                p.box(x, y - 10, 105, 85, hero.melee ? '#713b23' : '#1b5050', 12);
            }
        }
        if (sel && (i === scene.selected || result === 'merge' || i === dest || (!u && !reserve))) {
            const fill = i === dest ? '#fcda6d88' : '#ffe67b25',
                edge = result === 'merge' ? '#83ffac' : gold;
            if (reserve) p.box(x, y, 117, 120, fill, 13, edge, i === scene.selected ? 7 : 5);
            else {
                // Match the visible deck, excluding the legs and railings.
                const flat = ['bamboo', 'cliff', 'cable', 'eagle', 'slit', 'red', 'pass'].includes(
                    b.fieldMap.map.backgroundRef,
                );
                p.ring(x, y, postRadius, edge, fill, postRadius * (flat ? 0.68 : 0.82));
            }
        }
        if (!u) continue;

        let dy = 0,
            scale = 1;
        for (const pop of scene.fx) {
            if (pop.kind !== 'merge' || pop.slot !== i || pop.unit !== u.id) continue;
            const lift = Math.sin(Math.PI * (1 - pop.t / duration.merge));
            scale += 0.18 * lift;
            dy -= 18 * lift;
        }
        const r = reserve ? postRadius : heroRadius(scene, i);
        const w = (reserve ? 100 : r * 2 * fieldHeroScale) * scale;
        // Lift the larger sprite to keep its feet above the nameplate.
        const heroY = y - (reserve ? 11 : r * 0.41) + dy;
        if (!reserve && c.heroes[u.kind].heroId === 'qin-ming' && b.mode !== 'ready')
            drawQin(scene, i, x, heroY, w);
        else if (!reserve && c.heroes[u.kind].heroId === 'shi-jin' && b.mode !== 'ready')
            drawShi(scene, i, x, heroY, w);
        else if (!reserve && c.heroes[u.kind].heroId === 'hua' && b.mode !== 'ready')
            drawHua(scene, i, x, heroY, w);
        else if (!reserve && c.heroes[u.kind].heroId === 'li' && b.mode !== 'ready')
            drawLi(scene, i, x, heroY, w);
        else if (!reserve && c.heroes[u.kind].heroId === 'wu-song' && b.mode !== 'ready')
            drawWu(scene, i, x, heroY, w);
        else if (!reserve && c.heroes[u.kind].heroId === 'lin' && b.mode !== 'ready')
            drawLin(scene, i, x, heroY, w);
        else if (!reserve && c.heroes[u.kind].heroId === 'lu' && b.mode !== 'ready')
            drawLu(scene, i, x, heroY, w);
        else p.art(c.heroes[u.kind].sprite, x, heroY, w, (w * 8) / 9);
        if (reserve) {
            const hero = c.heroes[u.kind];
            const badge = pair ? '合' : hero.melee ? '近' : '远';
            p.box(x - 39, y - 40, 33, 33, pair ? red : ink, 8, gold);
            p.text(badge, x - 39, y - 40, 21, ivory);
        }
        const labelY = y + (reserve ? 40 : r * 0.68);
        p.box(
            x,
            labelY,
            reserve ? 113 : r * 2,
            reserve ? 36 : r * 0.68,
            i === scene.selected ? red : ink,
            10,
            pair ? gold : '#477272',
            pair ? 3 : 2,
        );
        p.text(
            c.heroes[u.kind].name + ' ' + u.level + (reserve ? '级' : ''),
            x,
            labelY,
            reserve ? 20 : r * 0.43,
            pair ? gold : ivory,
        );
    }
    for (const r of scene.rewards) {
        const y = Math.max(213, r.y - 70 + 65 * r.t);
        p.box(r.x, y, 72, 34, ink, 13);
        p.text('+' + r.gold, r.x, y, 21, gold);
    }
    for (const f of scene.fx)
        if (f.kind === 'merge') {
            const t = 1 - f.t / duration.merge;
            p.ring(f.x, f.y, Math.round(98 - 118 * f.t), gold, '#ffc34a18');
            for (const side of [-1, 1]) p.spark(f.x + side * (28 + 28 * t), f.y - 68 * t, 1 - t);
            const unit = b.slots[f.slot];
            if (unit?.id === f.unit) {
                const top = Math.max(210, f.y - 58 - 30 * t);
                p.box(f.x, top, 86, 32, '#753519', 9, gold);
                p.text('升至' + unit.level + '级', f.x, top, 20, ivory);
            }
        }
    for (const exit of scene.flow.exits) {
        const { x, y } = scene.screen(exit);
        const power = exit.t / duration.exit;
        const data = c.enemies[exit.kind];
        const exitSize = data.size * k;
        if (data.enemyId === 'boss') {
            const t = 1 - power;
            chief(scene, exit, x, y + 12 * t, exitSize * (1 - t * t), 0, exit);
            if (power > 0.5) p.spark(x, y, power);
            continue;
        }
        if (data.enemyId === 'blade') {
            const t = 1 - power;
            drawBlade(
                scene,
                exit,
                x,
                y + (exit.killed ? 12 : -15) * t,
                exitSize * (1 - t * t),
                exit.fast,
                0,
                exit,
            );
            if (power > 0.5) p.spark(x, y, power);
            continue;
        }
        if (data.enemyId === 'archer') {
            const t = 1 - power;
            drawArcher(
                scene,
                x,
                y + (exit.killed ? 12 : -15) * t,
                exitSize * (1 - t * t),
                0,
                0,
                0,
                exit.killed ? t : 0,
            );
            if (power > 0.5) p.spark(x, y, power);
            continue;
        }
        if (data.enemyId === 'siege') {
            const t = 1 - power;
            ram(scene, exit, x, y - (exit.killed ? 0 : 15 * t), exitSize * (1 - t * t), 0, exit);
            if (power > 0.5) p.spark(x + (exit.killed ? 0 : exitSize * 0.44), y, power);
            continue;
        }
        if (data.enemyId === 'cavalry') {
            const t = 1 - power;
            cavalry(scene, exit, x, y + (exit.killed ? 12 * t : -18 * t), exitSize * (1 - t * t), 0, exit);
            if (power > 0.5) p.spark(x, y, power);
            continue;
        }
        if (data.enemyId === 'soldier' || data.enemyId === 'armor' || data.enemyId === 'elite') {
            const t = 1 - power,
                size = exitSize;
            const arc = Math.sin(Math.PI * t);
            const draw = data.enemyId === 'elite' ? elite : data.enemyId === 'armor' ? armored : infantry;
            draw(
                scene,
                x + (exit.killed ? 18 * t : 0),
                y + (exit.killed ? 16 * t - 14 * arc : -18 * t),
                size * (1 - t * t),
                0,
                0,
                exit.killed ? 0 : power,
                exit.killed ? t : 0,
            );
            if (power > 0.5) p.spark(x, y, power);
            continue;
        }
        const w = exitSize * power;
        p.art(
            data.sprite,
            x + (exit.killed ? 16 * (1 - power) : 0),
            y + (exit.killed ? 18 * (1 - power) - 20 * Math.sin(Math.PI * power) : -16 * (1 - power)),
            w,
            (w * 8) / 9,
            exit.killed ? 65 * (1 - power) : 0,
        );
        if (exit.killed && power > 0.5) p.spark(x, y, power);
    }
    // Keep special threats visible in dense waves.
    const emphasized = (e: Mob) => ['siege', 'archer', 'blade', 'boss'].includes(c.enemies[e.kind].enemyId);
    for (const e of b.mobs
        .filter((e) => !emphasized(e) && c.enemies[e.kind].enemyId !== 'elite')
        .sort((a, b) => a.y - b.y || a.s - b.s))
        drawEnemy(scene, e, k);
    for (const e of b.mobs) if (c.enemies[e.kind].enemyId === 'elite') drawEnemy(scene, e, k);
    for (const e of b.mobs) if (emphasized(e) && c.enemies[e.kind].enemyId !== 'boss') drawEnemy(scene, e, k);
    for (const e of b.mobs) if (c.enemies[e.kind].enemyId === 'boss') drawEnemy(scene, e, k);
    // Short melee arcs sit above bodies, below all health bars and warning labels.
    for (const f of scene.fx) {
        if (f.kind !== 'attack') continue;
        const h = c.heroes[f.hero];
        if (h.heroId === 'qin-ming') drawRubble(scene, scene.screen(f), 1 - f.t / duration.heavy);
        else if (h.melee && h.heroId !== 'lu' && h.heroId !== 'li' && h.shape !== 'strip')
            p.weaponTrail(scene.slot(f.slot), scene.screen(f), h.heroId, 1 - f.t / duration.attack);
    }
    const mudCount = drawEnemyStatus(scene, k);
    if (scene.flow.leakTime > 0) {
        const gate = scene.screen(b.road.points[b.road.points.length - 1]);
        const t = 1 - scene.flow.leakTime / 0.72;
        p.ring(gate.x, gate.y, 30 + 32 * t, '#ff4926', '#ef441633');
        p.box(gate.x, gate.y + 36, 104, 35, '#a12815', 9, gold, 3);
        p.text('漏怪！', gate.x, gate.y + 36, 24, ivory);
    }
    const teachMerge =
        (scene.learningMerge || scene.flow.replayGuide) &&
        pairKind >= 0 &&
        b.firstMerge < 0 &&
        b.mode !== 'break' &&
        scene.ttl <= 0 &&
        !scene.confirm;
    const guiding =
        b.active &&
        !scene.confirm &&
        (scene.ttl <= 0 || scene.message.startsWith('羁绊激活')) &&
        (teachMerge || (b.mode === 'ready' && (scene.guiding || scene.flow.replayGuide)));
    // The top scroll lists the enemies. Let long alerts use both rows below the field.
    const split = warning.length > 32 ? warning.indexOf(' · ') : -1;
    const countdown = Math.ceil(b.countdown) + ' 秒后进攻  ·  ';
    if (split > 0 && (b.mode === 'break' || (b.mode === 'fight' && scene.ttl <= 0))) {
        const first = (b.mode === 'break' ? countdown : '') + warning.slice(0, split);
        p.text(first, 360, 905, 21, gold);
        p.text(warning.slice(split + 3), 360, 935, 21, '#ffab87');
    } else if (b.mode === 'break') {
        p.text(countdown + enemies, 360, 905, 23, gold);
        p.text(warning || '可调整站位或召唤增援', 360, 935, 21, warning ? '#ffab87' : ivory);
    } else if (scene.ttl > 0 && !guiding) p.text(scene.message, 360, 918, 25, gold);
    else if (!guiding) {
        if (b.mode === 'fight' && (archer || blade)) p.text(warning, 360, 919, 21, '#ffab87');
        else if (sel && c.heroes[sel.kind].trainingLevel) {
            const h = c.heroes[sel.kind];
            p.text(
                h.shockLevel && h.shape === 'area'
                    ? h.name + '  ·  攻击 ' + h.damage + '  ·  震击半径 ' + h.radius
                    : h.name + '   ·   培养 ' + h.trainingLevel + ' 级   ·   基础攻击 ' + h.damage,
                360,
                919,
                24,
                gold,
            );
        } else if (b.canReinforce && !sel)
            p.text('点选好汉可召唤同名同级并合成，满员也可用', 360, 919, 22, gold);
        else if (b.road.mud.length) {
            const percent = b.road.mud[0].slowPercent + '%';
            if (mudCount)
                p.text('泥地减速 ' + percent + '  ·  ' + mudCount + ' 名敌军受影响', 360, 919, 25, '#85eafa');
            else p.text('敌军在泥地减速 ' + percent + '，离开后恢复原速', 360, 919, 23, gold);
        } else p.text('敌军沿箭头行进  ·  在圆台布阵守住寨门', 360, 919, 22, '#efd6a6');
    }
    let hint = '守住寨门，随时可召唤和换位';
    if (b.mode === 'ready') {
        const deployed = b.slots.slice(0, b.field).some(Boolean);
        if (teachMerge) {
            hint = deployed ? '合成后留在目标格，也可直接迎敌' : '合成后，把好汉放到路旁圆台再迎敌';
        } else if (scene.guiding) {
            hint = !b.slots.some(Boolean) ? '首波来敌  ·  ' + b.forecast.enemies : '储备栏里的好汉不会攻击';
        } else {
            hint = !b.slots.some(Boolean)
                ? '召唤好汉，放到路旁圆台，再点迎敌'
                : deployed
                  ? '准备好后点迎敌，战斗中也能召唤'
                  : '拖到上方圆台，优先防守回弯处';
        }
    }
    const price = b.recruitPrice;
    const blocked = b.blocked;
    if (b.buffs.length)
        hint = b.buffs
            .map((i) => {
                const buff = c.buffs[i];
                return buff.effect === 'freeRecruit' && price > 0 ? '集结已用' : buff.name;
            })
            .join('  ·  ');
    const active = c.bonds.filter((bond) => b.hasBond(bond.id));
    if (active.length && !b.buffs.length)
        hint =
            active.length +
            '组羁绊生效  ·  ' +
            (active.length <= 3 ? active.map((g) => g.name).join('、') : '暂停查看详情');
    if (scene.guiding && b.mode === 'fight' && b.wave === 0 && b.elapsed < 8)
        hint = '好汉会自动攻击，留意来敌路线';
    else if (scene.learningMerge && b.mode === 'fight' && !b.buffs.length && !b.blocked && pairKind < 0)
        hint = '铜钱够了，点「召唤」试着凑一对';
    if (teachMerge && b.mode === 'fight') hint = '合成后留在目标格，储备栏里的好汉不会攻击';
    const stuck = b.active && pairKind < 0 && !b.slots.includes(null);
    if (stuck && !sel)
        hint = b.canReinforce
            ? (price === 0 ? '免费机会保留' : '无可合成组合') + ' · 点选任一好汉可召唤合成'
            : price === 0
              ? '免费机会保留 · 点选储备好汉可遣返'
              : '无可合成组合 · 点选储备好汉可遣返';
    if (sel)
        hint =
            skillText(c.heroes[sel.kind]) +
            '    ' +
            (dest >= 0
                ? { cancel: '原位', merge: '松手合成', swap: '松手换位', move: '松手布阵' }[
                      b.result(scene.selected, dest)
                  ]
                : '点击目标或拖动换位');
    const reinforceSlot = scene.selected;
    const cost = sel && b.canReinforce ? b.reinforcementPrice(sel) : 0;
    if (sel && cost && !scene.drag)
        hint =
            '召唤' +
            sel.level +
            '级' +
            c.heroes[sel.kind].name +
            '，原地合成至' +
            (sel.level + 1) +
            '级' +
            (cost > b.coins ? ' · 铜钱不足' : price === 0 ? ' · 免费保留' : ' · ' + c.heroes[sel.kind].skill);
    // The destination determines whether a merged hero can fight.
    if (scene.drag && sel) {
        const action = b.result(scene.selected, dest);
        if (dest < 0 || action === 'cancel') hint = '松手取消，拖到圆台或储备格再松手';
        else if (dest >= b.field) {
            if (action === 'merge') hint = '松手合成后留在储备栏，无法攻击';
            else if (scene.selected < b.field)
                hint = action === 'swap' ? '松手换位，当前好汉退回储备栏' : '松手退回储备栏，无法攻击';
            else hint = action === 'swap' ? '松手换位' : '松手移到另一储备格';
        } else if (action === 'merge')
            hint = '松手合成 · ' + c.heroes[sel.kind].name + '升至 ' + (sel.level + 1) + ' 级，留在圆台';
    }
    if (burst) hint = '松手合成 · 圈内敌人受到 ' + burst.value + ' 基础伤害';
    if (!guiding || scene.drag || sel || b.mode === 'fight')
        p.text(
            b.mode === 'break' && scene.ttl > 0 && !scene.drag ? scene.message : hint,
            360,
            1126 + extra * 0.75,
            24,
            gold,
        );
    const askDismiss = (slot: number, id: number) => {
        scene.confirm = { slot, id };
        scene.cancel();
    };
    if (sel && cost) {
        const affordable = b.coins >= cost;
        command(
            scene,
            196,
            scene.actionY,
            327,
            96,
            '召唤合成 · ' + copperAmount(cost),
            () => {
                if (!affordable && cost > b.coins)
                    scene.notify('铜钱不足，还差 ' + copperAmount(cost - b.coins));
                if (affordable && scene.selected === reinforceSlot)
                    scene.flow.reinforce(reinforceSlot, sel.id);
            },
            affordable ? red : teal,
            26,
            ivory,
            !affordable,
        );
    } else if (stuck && !sel) {
        // Suggest the lowest-level reserve only. Removal still needs explicit confirmation.
        let slot = b.field;
        for (let i = slot + 1; i < b.slots.length; i++)
            if (b.slots[i]!.level < b.slots[slot]!.level) slot = i;
        const unit = b.slots[slot]!;
        command(scene, 196, scene.actionY, 327, 96, '储备已满 · 遣返', () => askDismiss(slot, unit.id));
    } else
        command(
            scene,
            196,
            scene.actionY,
            327,
            96,
            price === 0
                ? blocked
                    ? '储备满 · 免费保留'
                    : '免费召唤'
                : blocked || '召唤  ·  ' + copperAmount(price),
            () => {
                if (blocked === '铜钱不足' && b.coins < price)
                    scene.notify('铜钱不足，还差 ' + copperAmount(price - b.coins));
                if (!blocked && price === b.recruitPrice && b.recruit()) {
                    scene.trial.action();
                    scene.touch.selected = -1;
                    scene.ttl = 0;
                    scene.sound('recruit');
                }
            },
            blocked ? teal : red,
            31,
            ivory,
            !!blocked,
        );
    if (sel && scene.selected >= b.field) {
        command(
            scene,
            544,
            scene.actionY,
            283,
            96,
            '遣返  +' + copperAmount(c.refund),
            () => askDismiss(scene.selected, sel.id),
            teal,
        );
    } else if (b.mode === 'ready') {
        const ok = b.slots.slice(0, b.field).some(Boolean);
        command(
            scene,
            544,
            scene.actionY,
            283,
            96,
            '迎敌',
            () => scene.flow.start(),
            ok ? red : teal,
            34,
            ivory,
            !ok,
        );
    } else
        command(
            scene,
            544,
            scene.actionY,
            283,
            96,
            '战况 · 羁绊 ' + active.length + '/' + c.bonds.length,
            () => {
                scene.cancel();
                scene.bondOffset = 0;
                b.paused = true;
            },
            teal,
            26,
        );
    if (guiding) guide(scene, teachMerge ? pairKind : -1);
    if (scene.drag && sel) {
        const { x, y } = scene.drag;
        // Occupied slots already show the hero and the highlighted card or platform.
        if (dest >= 0 ? !b.slots[dest] : y >= 225 && y <= 882) {
            p.art(c.heroes[sel.kind].sprite, x, y - 38, 90, 80);
            p.ring(x, y, 8, ivory, dest >= 0 ? gold : red);
        }
    }
    const abandon = () => {
        scene.trial.write(scene.store);
        scene.home();
    };
    const request = scene.confirm;
    if (request) {
        battlePanel(scene, 588, 430, '遣返好汉', 487);
        const unit = b.slots[request.slot]!;
        p.text('确认遣返' + c.heroes[unit.kind].name + '（' + unit.level + '级）？', 360, 562, 30);
        p.text('移除该好汉并返还 ' + copperAmount(c.refund), 360, 618, 26, gold);
        command(
            scene,
            235,
            715,
            204,
            80,
            '取消',
            () => {
                if (scene.confirm === request) scene.confirm = undefined;
            },
            teal,
        );
        command(scene, 485, 715, 204, 80, '遣返', () => {
            if (scene.confirm !== request) return;
            scene.confirm = undefined;
            if (!b.active || b.slots[request.slot]?.id !== request.id) return;
            if (b.dismiss(request.slot)) scene.trial.action();
            else scene.notify('请至少留下一名好汉');
        });
    } else if (b.paused && b.reinforceGuide === 'showing') {
        battlePanel(scene, 616, 464, '满员也能升级', 477);
        p.text('没有同名同级的好汉？不用先遣返。', 360, 550, 28);
        p.text('点选战场或储备栏里的任一好汉', 360, 607, 28);
        p.text('再点左下角「召唤合成」，原地升一级', 360, 651, 28, gold);
        p.text('比普通召唤更费铜钱，等级越高越贵', 360, 706, 25);
        command(scene, 360, 788, 280, 80, '继续战斗', () => {
            b.reinforceGuide = 'done';
            b.paused = false;
        });
    } else if (b.paused && b.confirmingAbandon) {
        battlePanel(scene, 588, 430, '放弃本局', 487);
        p.text('确认放弃本局无尽挑战？', 360, 562, 30);
        p.text('返回后将无法继续本局', 360, 618, 26, gold);
        command(
            scene,
            235,
            715,
            204,
            80,
            '取消',
            () => {
                b.confirmingAbandon = false;
            },
            teal,
        );
        command(scene, 485, 715, 204, 80, '确认放弃', abandon, undefined, 26);
    } else if (b.paused) {
        battlePanel(scene, 620, 746, '暂歇整军', 336);
        if (
            !scene.endless &&
            scene.stage === 0 &&
            b.mode === 'ready' &&
            !scene.guiding &&
            !scene.flow.replayGuide
        ) {
            command(
                scene,
                360,
                947,
                300,
                65,
                '重看引导',
                () => {
                    scene.flow.replayGuide = true;
                    scene.ttl = 0;
                    b.paused = false;
                    scene.skip = true;
                },
                teal,
                25,
            );
        } else
            p.text(
                b.level.name + '  ·  第 ' + (b.wave + 1) + ' 波  ·  ' + clock(b.elapsed),
                360,
                949,
                24,
                gold,
            );
        p.text(adviser.name + '  ·  ' + describe(adviser), 360, 405, 28);
        const field = new Set(b.slots.slice(0, b.field).map((u) => u && c.heroes[u.kind].heroId));
        const rows = c.bonds
            .map((bond) => {
                const missing = bond.members.some((id) => !c.recruitPool.includes(id));
                const rank = active.includes(bond)
                    ? 0
                    : missing
                      ? 3
                      : bond.members.some((id) => field.has(id))
                        ? 1
                        : 2;
                return { bond, rank };
            })
            .sort((a, b) => a.rank - b.rank);
        const start = scene.bondOffset;
        const visible = 3;
        p.text(
            '羁绊 ' +
                active.length +
                '/' +
                rows.length +
                ' 已激活    ·    召唤 ' +
                b.recruits +
                ' 次    击杀 ' +
                b.kills +
                ' 人',
            360,
            449,
            23,
        );
        rows.slice(start, start + visible).forEach(({ bond, rank }, i) => {
            const y = 502 + i * 55;
            p.box(360, y, 538, 49, rank === 0 ? '#185747' : '#492f21', 11);
            p.text(bondMembers(scene, bond), 198, y, 23);
            p.text(bondEffect(bond), 383, y, 21, rank === 0 ? gold : '#bbe4cf');
            p.text(
                ['已激活', '差一人', '未上阵', '未招募'][rank],
                554,
                y,
                23,
                [gold, '#93efbc', ivory, '#ffab87'][rank],
            );
        });
        if (rows.length > visible) {
            p.text(
                '上下滑动   ·   ' + (start + 1) + '–' + (start + visible) + ' / ' + rows.length,
                360,
                662,
                21,
                gold,
            );
            scene.hits.push({
                x: 360,
                y: 570,
                w: 556,
                h: 210,
                run: () => {},
                swipe: (dy) => {
                    const next = Math.max(0, Math.min(rows.length - visible, start + Math.round(dy / 55)));
                    if (next !== scene.bondOffset) {
                        scene.bondOffset = next;
                        scene.render();
                    }
                },
            });
        }
        command(scene, 360, 742, 403, 92, '继续守寨', () => {
            b.paused = false;
            scene.skip = true;
        });
        command(
            scene,
            360,
            865,
            403,
            81,
            '放弃本局并返回',
            () => {
                if (b.endless) b.confirmingAbandon = true;
                else abandon();
            },
            teal,
            26,
        );
    } else if (b.mode === 'choice') {
        choicePanel(scene);
        b.options.forEach((id, i) => {
            const y = 548 + i * 173,
                a = c.buffs[id];
            const cy = y + (scene.touch.pressed(360, y) ? 5 : 0);
            p.art('hud-pick', 360, cy, 586, 152);
            const icon =
                a.effect === 'shield'
                    ? 'guard'
                    : a.effect === 'gold' || a.effect === 'freeRecruit'
                      ? 'money'
                      : 'attack';
            p.art('hud-' + icon, 141, cy, 104, 113);
            p.text(
                ['壹', '贰', '叁'][i],
                141,
                cy + (icon === 'guard' ? -4 : 37),
                icon === 'guard' ? 26 : 18,
                ivory,
            );
            scene.hits.push({
                x: 360,
                y,
                w: 590,
                h: 146,
                hud: true,
                run: () => {
                    if (b.choose(id)) {
                        scene.notify(a.name + ' · 已生效');
                        scene.sound('skill');
                        scene.skip = true;
                    }
                },
            });
            const lines = describe(a).split('\n');
            p.text(a.name, 365, cy - (lines.length === 1 ? 24 : 40), 34, gold);
            lines.forEach((line, n) =>
                p.text(
                    line,
                    365,
                    cy + (lines.length === 1 ? 29 : 5 + 34 * n),
                    Math.min(24, Math.floor(366 / line.length)),
                ),
            );
        });
    } else if (b.over) {
        battlePanel(scene, 634, 882, b.mode === 'win' ? '守寨大捷' : '寨门失守', 298, b.mode === 'loss');
        p.box(360, 482, 544, 126, '#231714', 14, '#926239', 2);
        p.box(360, 482, 466, 2, '#7d5130', 0);
        p.text(b.level.name + '     ' + clock(b.elapsed), 360, 386, 29);
        p.text(
            '击杀 ' + b.kills + ' 人     斩获 ' + copperAmount(b.earned),
            360,
            453,
            b.earned >= 100000 ? 23 : 27,
        );
        p.text('好汉最高 ' + b.highest + ' 级     召唤 ' + b.recruits + ' 次', 360, 513, 26);
        const reward = victoryReceipt(b);
        if (reward) {
            const reason = reward.first ? '首胜' : '重玩';
            const note =
                reward.amount < reward.base + reward.bonus
                    ? '已达上限'
                    : '现有 ' + scene.profile.silver + ' 两';
            p.box(360, 595, 528, 72, teal, 14);
            p.text(reason + '奖励  +' + silverAmount(reward.amount) + ' · ' + note, 360, 595, 25, gold);
        } else if (b.endless) {
            const r = endlessReceipt(b)!;
            p.text('守住 ' + b.wave + ' 波   ·   第 ' + (b.wave + 1) + ' 波失守', 360, 595, 30, gold);
            const record =
                r.best > r.previous
                    ? '新纪录'
                    : r.previous > 0 && r.defended === r.previous
                      ? '追平纪录'
                      : '最高纪录';
            p.text(record + '  ' + r.best + ' 波', 360, 650, 28, gold);
            const note = r.balance === maxSilver ? '银两已达上限' : '现有 ' + r.balance + ' 两';
            p.box(360, 714, 528, 68, teal, 14);
            const rewardText =
                r.base || r.balance === maxSilver
                    ? '试炼奖励  +' + silverAmount(r.amount) + ' · ' + note
                    : '本局无奖励   ·   首次守住 ' + nextMilestone(r.best).wave + ' 波可领奖';
            p.text(rewardText, 360, 714, 24, gold);
        } else {
            p.box(360, 597, 530, 68, '#622d20', 12, '#c67948');
            p.text('第 ' + (b.wave + 1) + ' 波失守  ·  通关可得银两', 360, 597, 27, ivory);
        }
        const more = b.mode === 'win' && scene.stage + 1 < c.stages.length;
        if (b.endless) p.text(settlementMessage(scene, false), 360, 1021, 23, ivory);
        else p.text(settlementMessage(scene, more), 360, 675, 30, gold);
        if (more)
            command(scene, 360, 780, 425, 83, '下一关', () => {
                scene.stage++;
                scene.navigate('levels');
            });
        command(
            scene,
            360,
            more ? 887 : 819,
            425,
            83,
            '重新挑战',
            () => {
                if (scene.eventId && scene.c.challenge && phase(scene.c.challenge) !== '进行中') {
                    scene.home();
                    return;
                }
                scene.trial.write(scene.store, true);
                scene.newGame();
            },
            more ? teal : red,
        );
        const count = pendingCount(scene);
        command(
            scene,
            360,
            more ? 984 : 944,
            425,
            68,
            count ? '返回主页   ·   ' + count + ' 项可领' : '返回主页',
            () => scene.home(),
            teal,
            24,
        );
    }
}
function settlementMessage(scene: Entry, more: boolean) {
    if (scene.eventId && scene.c.challenge) {
        if (phase(scene.c.challenge) !== '进行中') return '挑战已结束';
        return scene.profile.challenges?.[scene.eventId] === 'ready'
            ? '挑战达成，回主页领取奖励'
            : '挑战未达成，需守住 ' + scene.c.challenge.waves + ' 波';
    }
    if (scene.b.mode === 'loss')
        return scene.b.bossReached ? '首领抵达寨门，守寨失败' : '寨门耐久耗尽，留意来敌路线';
    if (!victoryReceipt(scene.b)?.first)
        return more ? '再次通关，可继续挑战下一关' : '再次通关，已守住全部关隘';
    return more ? '解锁「' + scene.c.stages[scene.stage + 1].name + '」' : '首次通关，已守住全部关隘';
}
