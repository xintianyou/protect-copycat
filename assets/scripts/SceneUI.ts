import { Rules, percent } from './Battle';
import { Quest, ready } from './Quests';
import { ink, ivory, gold, red } from './Paint';
import type { Entry } from './Entry';

export function silverAmount(amount: number) {
    return amount + ' 两银子';
}

export function copperAmount(amount: number) {
    return amount + ' 铜钱';
}

export function button(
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
) {
    const p = scene.p;
    p.box(x, y + 5, w, h, bg === red ? '#732b1c' : '#081e23', 11);
    p.box(x, y, w, h, bg, 11, bg === red ? gold : '#839a82', 2);
    if (bg === red) {
        p.box(x, y, w - 13, h - 13, '#ffffff00', 7, '#ffbb6288');
        if (w >= 260 && h >= 76) {
            for (const d of [-1, 1]) p.box(x + d * (w / 2 - 17), y, 6, 20, gold, 3);
        }
    }
    p.text(label, x, y - 1, size, light);
    scene.hits.push({ x, y, w, h, run });
}
export function panel(scene: Entry, y: number, w: number, h: number) {
    scene.hits = [];
    const p = scene.p;
    p.box(360, 640, 3000, 3200, '#092329b9', 0);
    p.box(360, y, w, h, ink, 28, gold, 4);
    p.box(360, y, w - 18, h - 18, '#ffffff00', 22, '#64827a', 2);
    for (const d of [-1, 1]) {
        const edge = y + d * (h / 2 - 9);
        p.box(360, edge, 116, 5, gold, 2);
        p.box(360, edge, 38, 14, red, 4, gold, 2);
    }
}
export function bondEffect(bond: Rules['bonds'][number]) {
    if (bond.target === 'attackSpeed') return '攻速 +' + percent(bond.bonus);
    if (bond.target === 'bossDamage') return '对首领伤害 +' + percent(bond.bonus);
    const label = { melee: '近战', ranged: '远程', area: '范围', single: '单体' }[bond.target];
    return label + '伤害 +' + percent(bond.bonus);
}
export function bondMembers(scene: Entry, bond: Rules['bonds'][number]) {
    return bond.members.map((id) => scene.c.heroes.find((h) => h.heroId === id)!.name).join('与');
}
export function pendingCount(scene: Entry, group?: Quest['group']) {
    return scene.c.quests.filter((q) => (!group || q.group === group) && ready(scene.profile, q)).length;
}
