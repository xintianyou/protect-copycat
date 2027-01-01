import { createHash } from 'node:crypto';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { pool } from './database/pool';
import { postLocked, withAccount } from './silver';
import { released } from './config';
import { claimKey } from './rewards';
import type { Rules } from '../compiled-rules/Battle';
import { validEstate } from '../compiled-rules/Growth';
import { validTraining, validShock } from '../compiled-rules/Training';
import { phase, validChallenges, validQuests } from '../compiled-rules/Quests';

const hash = (s: string) => createHash('sha256').update(s).digest('hex');

// Operator only. Pin the inspected revision so a concurrent upload cannot replace the source.
export function legacy(db: Pool, player: string, revision: number, action: string) {
    if (
        !/^[a-f0-9]{64}$/.test(player) ||
        !Number.isSafeInteger(revision) ||
        revision < 1 ||
        !['import', 'restore'].includes(action)
    )
        throw Error('Expected import|restore player sourceRevision');
    return withAccount(db, player, async (tx, balance) => {
        const row = async (sql: string) => (await tx.execute<RowDataPacket[]>(sql, [player]))[0][0];
        const save = await row('SELECT * FROM player_saves WHERE player=? FOR UPDATE');
        const prior = await row(
            'SELECT * FROM legacy_imports WHERE player=? ORDER BY revision DESC LIMIT 1 FOR UPDATE',
        );
        const count = async (table: string) =>
            (await row('SELECT COUNT(*) AS n FROM ' + table + ' WHERE player=?')).n;
        const receipts = await count('player_receipts'),
            postings = await count('silver_ledger');
        if (prior?.revision === revision && Boolean(prior.restored) === (action === 'restore'))
            return 'duplicate';
        if (action === 'restore') {
            if (
                !prior ||
                prior.restored ||
                prior.revision !== revision ||
                save?.revision !== revision + 1 ||
                hash(prior.body) !== prior.digest ||
                receipts !== prior.receipts ||
                postings !== prior.postings ||
                balance !== JSON.parse(prior.body).silver
            )
                throw Error('Unsafe restore');
            if (balance)
                await postLocked(tx, balance, {
                    player,
                    businessId: 'restore:' + revision,
                    reason: '旧档回滚',
                    version: prior.version,
                    delta: -balance,
                });
            for (const id of prior.claims)
                await tx.execute('DELETE FROM player_receipts WHERE player=? AND id=?', [player, id]);
            for (const table of ['battle_progress', 'player_growth', 'reward_progress'])
                await tx.execute('DELETE FROM ' + table + ' WHERE player=?', [player]);
            await tx.execute(
                'UPDATE player_saves SET body=?,mirror=?,digest=?,revision=revision+1 WHERE player=?',
                [prior.body, prior.body, prior.digest, player],
            );
            await tx.execute('UPDATE legacy_imports SET restored=1 WHERE player=? AND revision=?', [
                player,
                revision,
            ]);
            return 'restored';
        }
        if (
            save?.revision !== revision ||
            balance ||
            (prior && !prior.restored) ||
            postings !== (prior ? prior.postings + Number(JSON.parse(prior.body).silver > 0) : 0)
        )
            throw Error('Revision or account conflict');
        const body = [save.body, save.mirror].find((s) => hash(s) === save.digest);
        if (!body) throw Error('Corrupt save');
        const p = JSON.parse(body);
        const [[{ version }]] = await tx.query<RowDataPacket[]>(
            'SELECT version FROM config_head WHERE singleton=1 FOR SHARE',
        );
        const rules: Rules = (await released(tx, version)).rules;
        const best = p.endlessBest ?? 0;
        if (
            p.version !== 5 ||
            !Number.isInteger(p.cleared) ||
            p.cleared < 0 ||
            p.cleared > rules.campaign.length ||
            !Array.isArray(p.unlocked) ||
            p.unlocked.length < Math.max(1, p.cleared) ||
            p.unlocked.length > p.cleared + 1 ||
            p.unlocked.some((id: string, i: number) => id !== rules.campaign[i]) ||
            !validEstate(p) ||
            !validTraining(
                p.training,
                rules.heroes.map((h) => h.heroId),
            ) ||
            !validShock(p) ||
            !validQuests(p.quests, rules.quests) ||
            !validChallenges(p.challenges) ||
            !Number.isInteger(best) ||
            best < 0 ||
            best > 4294967295
        )
            throw Error('Invalid legacy progress');
        await tx.execute('INSERT INTO battle_progress(player,cleared,treasury,best) VALUES(?,?,?,?)', [
            player,
            p.cleared,
            p.treasury,
            best,
        ]);
        await tx.execute('INSERT INTO player_growth(player,training,shock,hall,armory) VALUES(?,?,?,?,?)', [
            player,
            JSON.stringify(p.training),
            p.shockLevel ?? 0,
            p.hall,
            p.armory ?? 0,
        ]);
        const counters: Record<string, number> = {},
            claims: string[] = [];
        async function mark(kind: string, target: string) {
            const id = claimKey(kind, target);
            await tx.execute('INSERT INTO player_receipts(player,id,body) VALUES(?,?,?)', [
                player,
                id,
                JSON.stringify({ kind, target, amount: 0, balance: p.silver, version, legacy: true }),
            ]);
            claims.push(id);
        }
        for (const q of rules.quests) {
            const state = p.quests[q.questId];
            if (!state) continue;
            counters[q.metric] = Math.max(counters[q.metric] ?? 0, state.progress);
            if (state.claimed) await mark('quest', q.questId);
        }
        const challenges: Record<string, number> = {};
        for (const [id, state] of Object.entries(p.challenges ?? {})) {
            if (state === 'claimed') await mark('challenge', id);
            else if (id === rules.challenge?.id && phase(rules.challenge) === '进行中')
                challenges[id] = Date.now();
        }
        await tx.execute('INSERT INTO reward_progress(player,counters,challenges) VALUES(?,?,?)', [
            player,
            JSON.stringify(counters),
            JSON.stringify(challenges),
        ]);
        if (p.silver)
            await postLocked(tx, 0, {
                player,
                businessId: 'legacy:' + revision,
                reason: '旧档迁移',
                version,
                delta: p.silver,
            });
        await tx.execute(
            'INSERT INTO legacy_imports(player,revision,body,digest,version,claims,receipts,postings) VALUES(?,?,?,?,?,?,?,?)',
            [
                player,
                revision,
                body,
                save.digest,
                version,
                JSON.stringify(claims),
                receipts + claims.length,
                postings + Number(p.silver > 0),
            ],
        );
        await tx.execute('UPDATE player_saves SET body=?,mirror=?,revision=revision+1 WHERE player=?', [
            body,
            body,
            player,
        ]);
        return 'imported';
    });
}

if (require.main === module) {
    const db = pool();
    legacy(db, process.argv[3], Number(process.argv[4]), process.argv[2])
        .then(console.log)
        .catch((e) => {
            console.error(e.message);
            process.exitCode = 1;
        })
        .finally(() => db.end());
}
