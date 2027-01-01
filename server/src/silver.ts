import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { ConflictException } from '@nestjs/common';

interface Posting {
    player: string;
    businessId: string;
    reason: string;
    version: number;
    delta: number;
}

// Only server-calculated postings. Related writes must use the same connection.
export async function postSilver(
    db: Pool,
    { player, businessId, reason, version, delta }: Posting,
    relatedWrites?: (tx: PoolConnection) => Promise<void>,
) {
    if (
        typeof player !== 'string' ||
        !/^[a-f0-9]{64}$/.test(player) ||
        typeof businessId !== 'string' ||
        !/^[a-zA-Z0-9:._-]{1,128}$/.test(businessId) ||
        typeof reason !== 'string' ||
        !reason.trim() ||
        reason.length > 64 ||
        !Number.isInteger(version) ||
        version < 1 ||
        version > 4294967295 ||
        !Number.isSafeInteger(delta) ||
        delta === 0
    )
        throw new RangeError('Invalid silver posting');

    return withAccount(db, player, (tx, before) =>
        postLocked(tx, before, { player, businessId, reason, version, delta }, relatedWrites),
    );
}

export async function withAccount<T>(
    db: Pool,
    player: string,
    work: (tx: PoolConnection, balance: number) => Promise<T>,
) {
    const tx = await db.getConnection();
    try {
        await tx.beginTransaction();
        // Serialize even the first two concurrent postings for a new player.
        await tx.execute(
            'INSERT INTO silver_accounts (player) VALUES (?) ON DUPLICATE KEY UPDATE balance=balance',
            [player],
        );
        const [[account]] = await tx.execute<RowDataPacket[]>(
            'SELECT balance FROM silver_accounts WHERE player=? FOR UPDATE',
            [player],
        );
        const result = await work(tx, account.balance);
        await tx.commit();
        return result;
    } catch (error) {
        try {
            await tx.rollback();
        } catch {
            tx.destroy();
        }
        throw error;
    } finally {
        tx.release();
    }
}

export async function postLocked(
    tx: PoolConnection,
    before: number,
    { player, businessId, reason, version, delta }: Posting,
    relatedWrites?: (tx: PoolConnection) => Promise<void>,
) {
    const [[prior]] = await tx.execute<RowDataPacket[]>(
        'SELECT reason,version,delta,balance_before,balance_after FROM silver_ledger WHERE player=? AND business_id=?',
        [player, businessId],
    );
    if (prior) {
        if (prior.reason !== reason || prior.version !== version || prior.delta !== delta)
            throw new ConflictException('Silver posting mismatch');

        return { duplicate: true, before: prior.balance_before, after: prior.balance_after };
    }

    const after = before + delta;
    if (after < 0) throw new ConflictException('Insufficient silver');
    if (!Number.isSafeInteger(after)) throw new RangeError('Silver balance overflow');
    await tx.execute('UPDATE silver_accounts SET balance=? WHERE player=?', [after, player]);
    await tx.execute(
        'INSERT INTO silver_ledger (player,business_id,reason,version,delta,balance_before,balance_after) VALUES (?,?,?,?,?,?,?)',
        [player, businessId, reason, version, delta, before, after],
    );
    await relatedWrites?.(tx);
    return { duplicate: false, before, after };
}
