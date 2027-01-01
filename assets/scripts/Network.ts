import type { Progress, Store } from './Progress';

export const endpoints = {
    offline: '',
    local: 'http://127.0.0.1:8787',
    staging: '',
    production: 'https://protect-copycat.lfc.pub',
};
function inDevTools() {
    if (typeof wx === 'undefined') return false;
    try {
        return (wx?.getDeviceInfo?.().platform ?? wx?.getSystemInfoSync?.().platform) === 'devtools';
    } catch {
        return false;
    }
}
const simulator = inDevTools();
function resolveEnvironment(): keyof typeof endpoints {
    if (typeof wx === 'undefined') return 'offline';
    try {
        if (simulator && wx.getStorageSync?.('liangshan.localApi') === true) return 'local';
    } catch {
        // Storage can be unavailable during startup.
    }
    return 'production';
}
export const environment = resolveEnvironment();
export interface Receipt {
    version?: number;
    id: string;
    level: string;
    cleared: number;
    waves?: number;
    durationMs?: number;
    amount: number;
    balance: number;
    result: string;
}
export function validReceipt(r: Receipt) {
    return (
        r &&
        typeof r.id === 'string' &&
        /^[a-z0-9-]{12,80}$/.test(r.id) &&
        typeof r.level === 'string' &&
        /^[a-z0-9-]{1,80}$/.test(r.level) &&
        (r.durationMs === undefined || (Number.isSafeInteger(r.durationMs) && r.durationMs > 0)) &&
        (r.waves === undefined ||
            (r.level === 'endless' &&
                r.result === 'loss' &&
                Number.isSafeInteger(r.waves) &&
                r.waves >= 0)) &&
        ['win', 'loss'].includes(r.result) &&
        [r.amount, r.balance, r.cleared].every((n) => Number.isSafeInteger(n) && n >= 0)
    );
}
declare const wx:
    | undefined
    | {
          getStorageSync?(key: string): unknown;
          getDeviceInfo?(): { platform: string };
          getSystemInfoSync?(): { platform: string };
          login(options: object): void;
          request(options: object): void;
          onNetworkStatusChange?(fn: (s: { isConnected: boolean }) => void): void;
          offNetworkStatusChange?(fn: (s: { isConnected: boolean }) => void): void;
          getNetworkType?(options: object): void;
      };
export function requestConfig() {
    return new Promise<unknown>((resolve, reject) =>
        wx!.request({
            url: endpoints[environment] + '/v1/config/current?schema=1',
            method: 'GET',
            timeout: 5000,
            success: (r: any) => (r.statusCode === 200 ? resolve(r.data) : reject(r.statusCode)),
            fail: reject,
        }),
    );
}
export function settlementPayload(row?: Receipt) {
    if (!row?.version) return row;
    const { id, version, level, result, waves, durationMs } = row;
    return { id, version, level, result, waves, durationMs };
}
export function request(
    base: string,
    row?: Receipt,
    timeout = 5000,
    token = '',
    conflict?: (data: any) => void,
) {
    return new Promise<number>((resolve) => {
        const url = base + (row ? '/v1/settlements' : '/health'),
            method = row ? 'POST' : 'GET';
        const finish = (status: number, data: any) => {
            if (status === 409) conflict?.(data);
            resolve(status === 200 && (row ? data?.id !== row.id : data?.ok !== true) ? 502 : status);
        };
        if (typeof wx !== 'undefined') {
            wx.request({
                url,
                method,
                header: row && token ? { Authorization: 'Bearer ' + token } : {},
                data: settlementPayload(row),
                timeout,
                success: (r: any) => finish(r.statusCode, r.data),
                fail: () => resolve(0),
            });
        } else {
            const x = new XMLHttpRequest();
            x.open(method, url);
            if (row && token) x.setRequestHeader('Authorization', 'Bearer ' + token);
            x.timeout = timeout;
            if (row) x.setRequestHeader('Content-Type', 'application/json');
            x.onload = () => {
                let data;
                try {
                    data = JSON.parse(x.responseText);
                } catch {}
                finish(x.status, data);
            };
            x.onerror = x.ontimeout = x.onabort = () => resolve(0);
            x.send(JSON.stringify(settlementPayload(row)));
        }
    });
}

type PublicProfile = { id: number; nickname: string; avatar: string; confirmed: number };
type Standing = {
    durationMs?: number | null;
    place: number;
    nickname: string;
    avatar: string;
    score: number;
    mine: number;
};
export type Rankings = { top: Standing[]; self: Standing | null };
export function requestRank(a: Account, endless: boolean, weekly: boolean) {
    return new Promise<Rankings>((resolve, reject) =>
        wx!.request({
            url: endpoints[environment] + '/v1/rank',
            method: 'POST',
            header: { Authorization: 'Bearer ' + a.token },
            data: { ...(endless ? { mode: 'endless' } : {}), ...(weekly ? { weekly: true } : {}) },
            timeout: 8000,
            success: (r: any) =>
                r.statusCode === 200 && Array.isArray(r.data?.top) ? resolve(r.data) : reject(r.statusCode),
            fail: reject,
        }),
    );
}
export function requestProfile(a: Account, data: object) {
    return new Promise<PublicProfile>((resolve, reject) =>
        wx!.request({
            url: endpoints[environment] + '/v1/profile',
            method: 'POST',
            header: { Authorization: 'Bearer ' + a.token },
            data,
            timeout: 8000,
            success: (r: any) =>
                r.statusCode === 200 && Number.isSafeInteger(r.data?.id)
                    ? resolve(r.data)
                    : reject(r.statusCode),
            fail: reject,
        }),
    );
}
export interface Account {
    profile?: PublicProfile;
    player: string;
    token: string;
}
export function playerStore(store: Store, account?: Account): Store {
    if (!account) return store;
    const prefix = environment + '.' + account.player + '.';
    return {
        getItem: (key) => store.getItem(prefix + key),
        setItem: (key, value) => store.setItem(prefix + key, value),
    };
}
export async function login(base = endpoints[environment]): Promise<Account | undefined> {
    if (!base || typeof wx === 'undefined') return;
    try {
        const code =
            simulator && base === endpoints.local
                ? 'local-simulator'
                : await new Promise<string>((resolve, reject) =>
                      wx!.login({ timeout: 5000, success: (r: any) => resolve(r.code), fail: reject }),
                  );
        if (!code) return;
        const r = await new Promise<any>((resolve, reject) =>
            wx!.request({
                url: base + '/v1/login',
                method: 'POST',
                data: { code },
                timeout: 8000,
                success: resolve,
                fail: reject,
            }),
        );
        const { player, token } = r.data;
        const valid = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
        if (r.statusCode === 200 && valid(player) && valid(token))
            return { player, token, ...(r.data.profile ? { profile: r.data.profile } : {}) };
    } catch {}
    return;
}
export class Network {
    account?: Account;
    changed?: () => void;
    label = '';
    private online = true;
    private retryLockedAt = 0;
    private requiredLevel?: string;
    private busy = false;
    private due = 0;
    private failures = 0;
    private stopped = false;
    constructor(
        private base = endpoints[environment],
        private send = request,
    ) {}
    connect(connected: boolean) {
        this.requiredLevel = undefined;
        this.online = connected;
        this.failures = 0;
        this.due = 0;
        this.label = connected ? '' : '网络已断开 · 本地可玩';
    }
    watch() {
        const change = (s: { isConnected: boolean }) => this.connect(s.isConnected);
        if (typeof wx !== 'undefined') {
            wx.onNetworkStatusChange?.(change);
            wx.getNetworkType?.({ success: (r: any) => this.connect(r.networkType !== 'none') });
            return () => {
                this.stopped = true;
                wx?.offNetworkStatusChange?.(change);
            };
        }
        const check = () => this.connect(navigator.onLine !== false);
        if (typeof window !== 'undefined') {
            check();
            window.addEventListener('online', check);
            window.addEventListener('offline', check);
        }
        return () => {
            this.stopped = true;
            if (typeof window !== 'undefined') {
                window.removeEventListener('online', check);
                window.removeEventListener('offline', check);
            }
        };
    }
    async tick(p: Progress, save: () => void, now = Date.now()) {
        if (!this.base || !this.online || this.busy || this.stopped || now < this.due) return;
        if (this.requiredLevel) {
            // Keep the blocked receipt until its prerequisites have been acknowledged.
            const queue = p.pending;
            const i =
                queue?.findIndex(
                    (r) => r.version !== undefined && r.level === this.requiredLevel && r.result === 'win',
                ) ?? -1;
            if (!queue || i < 0) {
                if (now < this.retryLockedAt) {
                    this.due = this.retryLockedAt;
                    return;
                }
            } else queue.unshift(...queue.splice(i, 1));
            this.requiredLevel = undefined;
        }
        this.busy = true;
        let detail: any;
        const conflict = (data: any) => {
            detail = data;
        };
        const row = this.failures >= 3 ? undefined : p.pending?.[0];
        const account = this.account;
        let status = await this.send(this.base, row, 5000, account?.token, conflict).catch(() => 0);
        if (status === 401 && account && !this.stopped) {
            const fresh = await login(this.base);
            if (this.stopped || account !== this.account) {
                this.busy = false;
                return;
            }
            if (fresh && fresh.player !== account.player) {
                this.busy = false;
                this.changed?.();
                return;
            }
            status = 503;
            if (fresh) {
                account.token = fresh.token;
                status = await this.send(this.base, row, 5000, fresh.token, conflict).catch(() => 0);
                if (status === 401) status = 503;
            }
        }
        this.busy = false;
        if (this.stopped || !this.online || account !== this.account) return;
        if (status === 200) {
            this.failures = 0;
            this.label = '';
            if (row && p.pending?.[0] === row) {
                p.pending.shift();
                save();
            }
            this.due = p.pending?.length ? 0 : now + 30000;
        } else {
            console.warn('[NET-01]', row ? 'settlement' : 'health', status);
            if (
                row &&
                status === 409 &&
                detail?.code === 'LEVEL_LOCKED' &&
                typeof detail.nextLevel === 'string' &&
                detail.nextLevel &&
                detail.nextLevel !== row.level &&
                Number.isSafeInteger(detail.stage)
            ) {
                this.requiredLevel = detail.nextLevel;
                this.label = '结算待同步 · 请先通关第' + detail.stage + '关';
                this.failures = 0;
                this.due = this.retryLockedAt = now + 30000;
                return;
            }
            const permanent = status >= 400 && status < 500 && status !== 429 && status !== 408;
            this.failures++;
            this.label = permanent
                ? status === 409 && detail?.code === 'START_MISMATCH'
                    ? '开局记录不匹配'
                    : status === 409 && detail?.code === 'RECEIPT_MISMATCH'
                      ? '对局已结算 · 数据不一致'
                      : '结算被拒 · HTTP ' + status
                : status
                  ? '服务暂不可用 · 稍后重连'
                  : '连接超时或断开 · 稍后重连';
            this.due = permanent ? Infinity : now + (this.failures >= 3 ? 30000 : this.failures * 2000);
        }
    }
    wake() {
        if (!this.failures) this.due = 0;
    }
}

export function startBattle(token: string, level: string, version: number) {
    return new Promise<string>((resolve, reject) =>
        wx!.request({
            url: endpoints[environment] + '/v1/config/start',
            method: 'POST',
            timeout: 5000,
            header: { Authorization: 'Bearer ' + token },
            data: { level, version },
            success: (r: any) =>
                r.statusCode === 200 && r.data?.version === version && /^b-[a-f0-9]{32}$/.test(r.data.id)
                    ? resolve(r.data.id)
                    : reject(Error('开局版本确认失败')),
            fail: reject,
        }),
    );
}
