import { Rules, validateCatalog, validateStage } from './Battle';
import { checkShape } from './ConfigFormat';
import { requestConfig } from './Network';
import type { Store } from './Progress';

function decode(data: unknown, bundled: Rules) {
    const packet = data as { schema: number; version: number; rules: Omit<Rules, 'maps'> };
    if (
        packet?.schema !== 1 ||
        !Number.isSafeInteger(packet.version) ||
        packet.version < 69 ||
        packet.version !== packet.rules?.version
    )
        throw Error('配置版本不兼容');
    const { maps, ...base } = bundled;
    checkShape(packet.rules, base, 'rules');
    const rules = validateCatalog(packet.rules);
    for (const stage of rules.stages) validateStage(rules, stage);
    return rules;
}

// One instance follows the account across Cocos scenes. Never retain loaded maps.
export class OnlineConfig {
    private latest?: string;
    private readonly key = 'ls.config.1';

    async load(bundled: Rules, store: Store, refresh: boolean, current: () => boolean) {
        if (refresh) {
            try {
                const data = await requestConfig();
                if (!current()) return;
                const rules = decode(data, bundled);
                this.latest = JSON.stringify(data);
                try {
                    store.setItem(this.key, this.latest);
                } catch {
                    /* keep the session copy */
                }
                return rules;
            } catch {
                /* Revalidate the previous response against this client build. */
            }
        }
        if (!current()) return;
        try {
            const raw = this.latest || store.getItem(this.key);
            if (!raw) return;
            const rules = decode(JSON.parse(raw), bundled);
            this.latest = raw;
            return rules;
        } catch {
            return;
        }
    }
}
