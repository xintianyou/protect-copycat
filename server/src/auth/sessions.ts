import { randomBytes, createHash } from 'node:crypto';

async function exchange(code: string) {
    const { WX_APPID: appid, WX_SECRET: secret } = process.env;
    if (!appid || !secret) throw Error('Missing WeChat configuration');
    const query = new URLSearchParams({ appid, secret, js_code: code, grant_type: 'authorization_code' });
    const response = await fetch('https://api.weixin.qq.com/sns/jscode2session?' + query, {
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw Error('WeChat unavailable');
    const data = await response.json();
    if (data.errcode || typeof data.openid !== 'string' || !data.openid || !data.session_key) return;
    return appid + '/' + data.openid;
}

export function sessions(verify = exchange, now = Date.now) {
    const active = new Map<string, { player: string; until: number }>();
    function prune() {
        for (const [token, session] of active) {
            if (session.until > now()) break;
            active.delete(token);
        }
    }
    return {
        async login(code: unknown) {
            if (typeof code !== 'string' || !code || code.length > 256) return;
            const identity = await verify(code);
            if (!identity) return;
            prune();
            const player = createHash('sha256').update(identity).digest('hex');
            const token = randomBytes(32).toString('hex');
            active.set(token, { player, until: now() + 7200000 });
            return { player, token };
        },
        owner(header?: string) {
            prune();
            return active.get(/^Bearer ([a-f0-9]{64})$/.exec(header ?? '')?.[1] ?? '')?.player;
        },
    };
}

export type Sessions = ReturnType<typeof sessions>;
