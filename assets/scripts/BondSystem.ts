export interface Bond {
    id: string;
    name: string;
    members: string[];
    target: 'melee' | 'ranged' | 'area' | 'single' | 'attackSpeed' | 'bossDamage';
    // Config 67 omits scope and applies to all matching attacks.
    scope?: 'all' | 'members';
    bonus: number;
}

// Check against the catalog before a player swaps anyone out.
export function validateBonds(bonds: Bond[], pool: string[], requireCoverage = true) {
    const ids = new Set<string>();
    if (!Array.isArray(bonds) || !bonds.length) throw Error('缺少羁绊配置');
    for (const b of bonds) {
        if (
            typeof b?.id !== 'string' ||
            !b.id.trim() ||
            ids.has(b.id) ||
            typeof b.name !== 'string' ||
            !b.name.trim() ||
            !['melee', 'ranged', 'area', 'single', 'attackSpeed', 'bossDamage'].includes(b.target) ||
            (b.scope !== undefined && b.scope !== 'all' && b.scope !== 'members') ||
            !Number.isFinite(b.bonus) ||
            b.bonus <= 0 ||
            !Array.isArray(b.members) ||
            b.members.length !== 2 ||
            new Set(b.members).size !== b.members.length ||
            b.members.some((id) => !pool.includes(id))
        )
            throw Error('羁绊配置错误');
        ids.add(b.id);
    }
    if (!requireCoverage) return;
    for (const id of pool)
        if (!bonds.some((bond) => bond.members.includes(id))) throw Error('缺少好汉羁绊：' + id);
}

// Membership is evaluated from field slots only. Duplicate units never add stacks.
export function activeBond(
    bond: Bond,
    slots: readonly ({ kind: number } | null)[],
    field: number,
    heroes: readonly { heroId: string }[],
) {
    for (const id of bond.members) {
        let found = false;
        for (let i = 0; i < field; i++) {
            const unit = slots[i];
            if (unit && heroes[unit.kind].heroId === id) {
                found = true;
                break;
            }
        }
        if (!found) return false;
    }
    return true;
}
