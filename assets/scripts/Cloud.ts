import type { Rules } from './Battle';
import { Account, endpoints, environment } from './Network';
import { Progress, Store, read, save } from './Progress';

declare const wx: { request(o: object): void; showModal(o: object): void };
type Snapshot = { revision: number; body: string | null };
type Journal = { revision: number; dirty?: string; flight?: string };
const key = 'ls.cloud.1';
function exchange(a: Account, data: object) {
    return new Promise<Snapshot>((resolve, reject) =>
        wx.request({
            url: endpoints[environment] + '/v1/save',
            method: 'POST',
            header: { Authorization: 'Bearer ' + a.token },
            data,
            timeout: 8000,
            success: (r: any) => {
                const s = r.data;
                if (
                    [200, 409].includes(r.statusCode) &&
                    Number.isSafeInteger(s?.revision) &&
                    (s.revision === 0 ? s.body === null : s.revision > 0 && typeof s.body === 'string')
                )
                    resolve(s);
                else reject(r.statusCode);
            },
            fail: reject,
        }),
    );
}
function confirmImport(p: Progress) {
    return new Promise<boolean>((resolve, reject) =>
        wx.showModal({
            title: '绑定本机旧档？',
            content:
                '已通关 ' +
                p.cleared +
                ' 关，银两 ' +
                p.silver +
                '。导入到当前微信账号后，其他账号无法再次导入。',
            confirmText: '导入',
            cancelText: '新开局',
            success: (r: any) => resolve(!!r.confirm),
            fail: reject,
        }),
    );
}
function encode(p: Progress) {
    return JSON.stringify({ ...p, pending: undefined, pendingEnv: undefined });
}
function decode(body: string, c: Rules) {
    const p = read(
        { getItem: (k) => (k === 'ls.progress.5' ? body : null), setItem() {} },
        c.campaign,
        c,
        c.quests,
    );
    if (!body || !p || JSON.parse(body)?.version !== 5) throw Error('云档校验失败');
    return p;
}
function exists(s: Store) {
    return [5, 4, 3, 2, 1].some((v) => ['', '.backup'].some((ext) => s.getItem('ls.progress.' + v + ext)));
}
export class Cloud {
    label = '';
    expired = false;
    conflict = false;
    private last = '';
    private busy = false;
    private due = 0;
    private journal: Journal = { revision: 0 };
    private stopped = false;
    constructor(
        private store: Store,
        private send = exchange,
    ) {}
    stop() {
        this.stopped = true;
    }
    private commit(j: Journal) {
        this.store.setItem(key, JSON.stringify(j));
        this.journal = j;
    }
    async open(a: Account, device: Store, c: Rules) {
        const local = read(this.store, c.campaign, c, c.quests);
        const raw = this.store.getItem(key);
        const j: Journal = raw ? JSON.parse(raw) : { revision: 0 };
        let remote = await this.send(a, {});
        if (this.stopped) throw Error('已切换账号');
        if (!remote.revision) {
            if (j.revision || !local) throw Error('缺少有效存档');
            let source = j.dirty ? decode(j.dirty, c) : local;
            const owner = environment + '.ls.owner';
            if (!j.dirty && !exists(this.store) && exists(device) && !device.getItem(owner)) {
                const old = read(device, c.campaign, c, c.quests);
                if (!old) throw Error('旧档损坏');
                if (await confirmImport(old)) {
                    device.setItem(owner, a.player);
                    source = old;
                }
            }
            const body = encode(source);
            this.commit({ revision: 0, dirty: body, flight: body });
            remote = await this.send(a, { revision: 0, body });
            j.dirty = body;
        }
        if (this.stopped || !remote.body || remote.revision < j.revision) throw Error('云档版本异常');
        let p = decode(remote.body, c);
        const resume =
            j.dirty &&
            j.dirty !== remote.body &&
            (j.revision === remote.revision || j.flight === remote.body);
        if (resume) p = decode(j.dirty!, c);
        else if (
            (j.dirty && j.dirty !== remote.body) ||
            (!raw && exists(this.store) && local && encode(local) !== remote.body)
        ) {
            this.store.setItem('ls.conflict.' + Date.now(), j.dirty || encode(local!));
            this.label = '已读取云档 · 本机冲突档已备份';
        }
        if (local?.pending) {
            p.pending = local.pending;
            p.pendingEnv = local.pendingEnv;
        }
        if (!save(this.store, p, c, c.quests)) throw Error('无法保存云档');
        this.commit({ revision: remote.revision, dirty: resume ? j.dirty : undefined });
        this.last = encode(p);
        return p;
    }
    queue(p: Progress) {
        const body = encode(p);
        if (body === this.last) return;
        this.commit({ ...this.journal, dirty: body });
        this.last = body;
    }
    async tick(a: Account) {
        if (this.stopped || this.busy || !this.journal.dirty || Date.now() < this.due) return;
        this.busy = true;
        const { revision } = this.journal;
        const body = this.journal.flight || this.journal.dirty;
        try {
            this.commit({ ...this.journal, flight: body });
            const remote = await this.send(a, { revision, body });
            if (this.stopped) return;
            if (remote.body !== body) {
                this.conflict = true;
                this.label = '云档冲突';
                this.stop();
                return;
            }
            this.commit({
                revision: remote.revision,
                dirty: this.journal.dirty === body ? undefined : this.journal.dirty,
            });
            this.label = '';
        } catch (e) {
            this.expired = e === 401;
            this.label = '云档待同步 · 自动重试';
            this.due = Date.now() + 5000;
        } finally {
            this.busy = false;
        }
    }
}
