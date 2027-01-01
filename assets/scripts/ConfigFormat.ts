// Schema 1 keeps the bundled resource IDs, ordering and slot counts.
// Numeric tuning must also pass the same semantic checks as an offline battle.
export function checkShape(value: unknown, base: unknown, path: string) {
    if (path === 'rules' && value && typeof value === 'object' && base && typeof base === 'object') {
        const { tuning, ...rest } = value as Record<string, unknown>;
        const { tuning: previous, ...reference } = base as Record<string, unknown>;
        value = rest;
        base = reference;
    }
    if (/^rules\.stages\.\d+\.waves$/.test(path) && Array.isArray(value) && Array.isArray(base)) {
        if (!value.length || value.length > 100) throw Error(path);
        for (const row of value) {
            if (
                !Array.isArray(row) ||
                row.length > 8 ||
                row.some((n) => !Number.isInteger(n) || n < 0 || n > 500)
            )
                throw Error(path);
        }
        return;
    }
    if (base !== null && typeof base === 'object') {
        if (
            !value ||
            typeof value !== 'object' ||
            Array.isArray(value) !== Array.isArray(base) ||
            Object.keys(value).length !== Object.keys(base).length
        )
            throw Error(path);
        for (const [key, expected] of Object.entries(base)) {
            if (!Object.prototype.hasOwnProperty.call(value, key)) throw Error(path + '.' + key);
            checkShape((value as Record<string, unknown>)[key], expected, path + '.' + key);
        }
        return;
    }
    if (
        typeof base === 'number' &&
        !['rules.reserve', 'rules.cap'].includes(path) &&
        !path.endsWith('.chapter') &&
        !path.endsWith('.size')
    ) {
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 999999)
            throw Error(path);
    } else if (path === 'rules.challenge.start' || path === 'rules.challenge.end') {
        if (typeof value !== 'string') throw Error(path);
    } else if (base !== value) throw Error(path);
}
