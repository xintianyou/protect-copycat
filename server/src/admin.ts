import { metrics } from './metrics';
import {
    BadRequestException,
    Body,
    ConflictException,
    Controller,
    ForbiddenException,
    Headers,
    Get,
    Header,
    HttpCode,
    HttpException,
    Param,
    Post,
    UnauthorizedException,
} from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { scrypt, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from './database/database.module';
import { released } from './config';
import { diff, operate } from './releases';

const permissions = new Map([
    ['current', 'view'],
    ['players', 'view'],
    ['ledger', 'view'],
    ['metrics', 'view'],
    ['history', 'view'],
    ['diff', 'view'],
    ['draft', 'edit'],
    ['validate', 'edit'],
    ['simulation', 'edit'],
    ['publish', 'publish'],
    ['rollback', 'rollback'],
]);
type Account = { name: string; digest?: string; salt?: string; hash?: string; permissions: string[] };
function accounts(): Account[] {
    try {
        return parseAccounts();
    } catch {
        // JSON parsing errors may contain credentials. Never log the exception.
        console.error('[admin] Invalid ADMIN_ACCOUNTS. Administrator login disabled.');
        return [];
    }
}

function parseAccounts(): Account[] {
    const list = JSON.parse(process.env.ADMIN_ACCOUNTS || '[]');
    if (
        !Array.isArray(list) ||
        list.some(
            (a) =>
                typeof a?.name !== 'string' ||
                !/^[a-z0-9_-]{1,48}$/.test(a.name) ||
                !(a.digest === undefined
                    ? typeof a.salt === 'string' &&
                      /^[a-f0-9]{32}$/.test(a.salt) &&
                      typeof a.hash === 'string' &&
                      /^[a-f0-9]{128}$/.test(a.hash)
                    : typeof a.digest === 'string' && /^[a-f0-9]{64}$/.test(a.digest)) ||
                !Array.isArray(a.permissions) ||
                a.permissions.some((p: string) => !Array.from(permissions.values()).includes(p)),
        ) ||
        new Set(list.map((a) => a.name)).size !== list.length ||
        new Set(list.map((a) => a.digest ?? a.hash)).size !== list.length
    )
        throw Error('Invalid ADMIN_ACCOUNTS');
    return list;
}

@Controller('v1/admin')
export class AdminController {
    private attempts = 0;
    private resetAt = 0;
    private checking = false;
    private readonly users = accounts();
    private readonly sessions = new Map<string, { user: Account; expires: number }>();
    constructor(private readonly database: DatabaseService) {}

    @Get()
    @Header('Content-Type', 'text/html; charset=utf-8')
    @Header(
        'Content-Security-Policy',
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    )
    page() {
        return readFileSync(__dirname + '/../admin.html', 'utf8');
    }

    @Post(':action')
    @HttpCode(200)
    async run(
        @Param('action') action: string,
        @Headers('authorization') header: string | undefined,
        @Body() body: any,
    ) {
        const token = header?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
        if (action === 'login') {
            let user: Account | undefined;
            if (token) {
                const digest = createHash('sha256').update(token).digest();
                user = this.users.find(
                    (a) => a.digest && timingSafeEqual(digest, Buffer.from(a.digest, 'hex')),
                );
            } else if (
                typeof body?.name === 'string' &&
                typeof body.password === 'string' &&
                body.password.length <= 256
            ) {
                if (Date.now() >= this.resetAt) {
                    this.resetAt = Date.now() + 60000;
                    this.attempts = 0;
                }
                if (this.checking || ++this.attempts > 15) throw new HttpException('稍后重试', 429);
                const account = this.users.find((a) => a.name === body.name && !a.digest);
                this.checking = true;
                try {
                    const derived = await new Promise<Buffer>((resolve, reject) =>
                        scrypt(
                            body.password,
                            account?.salt ?? '0'.repeat(32),
                            64,
                            { N: 131072, maxmem: 192 * 1024 * 1024 },
                            (err, key) => (err ? reject(err) : resolve(key)),
                        ),
                    );
                    if (account?.hash && timingSafeEqual(derived, Buffer.from(account.hash, 'hex')))
                        user = account;
                } finally {
                    this.checking = false;
                }
            }
            if (!user) throw new UnauthorizedException();
            for (const [key, s] of this.sessions) if (s.user === user) this.sessions.delete(key);
            const key = randomBytes(32).toString('hex'),
                expires = Date.now() + 1800000;
            this.sessions.set(key, { user, expires });
            return { token: key, expires, name: user.name, permissions: user.permissions };
        }
        if (!token) throw new UnauthorizedException();
        const session = this.sessions.get(token);
        if (!session || session.expires <= Date.now()) throw new UnauthorizedException();
        if (action === 'logout') return { closed: this.sessions.delete(token) };
        const required = permissions.get(action);
        if (!required || !session.user.permissions.includes(required)) throw new ForbiddenException();
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException();
        const actor = 'admin/' + session.user.name;
        if (action === 'current') {
            const db = this.database.pool;
            const [rows] = await db.query<RowDataPacket[]>(
                'SELECT version,highest FROM config_head WHERE singleton=1',
            );
            const { version, highest } = rows[0];
            return { rules: (await released(db, version)).rules, next: highest + 1 };
        }
        if (action === 'players') {
            const q = body.query;
            if (typeof q !== 'string' || q.length > 64) throw new BadRequestException();
            const [rows] = await this.database.pool.execute<RowDataPacket[]>(
                `SELECT p.id,p.nickname,p.player,a.balance FROM player_profiles p
                 LEFT JOIN silver_accounts a ON p.player=a.player
                 WHERE p.id=? OR LOCATE(?,p.nickname)>0 OR p.player=? ORDER BY p.id DESC LIMIT 30`,
                [/^\d{1,10}$/.test(q) ? Number(q) : 0, q, /^[a-f0-9]{64}$/.test(q) ? q : ''],
            );
            return rows;
        }
        if (action === 'metrics') return metrics(this.database.pool, body);
        if (action === 'ledger') {
            const { player, before } = body;
            if (
                typeof player !== 'string' ||
                !/^[a-f0-9]{64}$/.test(player) ||
                (before !== undefined && (!Number.isSafeInteger(before) || before < 1))
            )
                throw new BadRequestException();
            const [rows] = await this.database.pool.execute<RowDataPacket[]>(
                `SELECT a.balance,l.seq,l.business_id,l.reason,l.version,l.delta,l.balance_before,l.balance_after,l.created_at
                 FROM silver_accounts a LEFT JOIN silver_ledger l ON a.player=l.player AND l.seq<?
                 WHERE a.player=? ORDER BY l.seq DESC LIMIT 51`,
                [before ?? Number.MAX_SAFE_INTEGER, player],
            );
            return {
                balance: rows[0]?.balance ?? null,
                next: rows.length > 50 ? rows[49].seq : null,
                entries: rows
                    .filter((r) => r.seq !== null)
                    .slice(0, 50)
                    .map(({ balance, ...entry }) => entry),
            };
        }
        if (action === 'history') return this.history(body);
        const arg = action === 'draft' ? body.rules : action === 'rollback' ? body.version : body.id;
        if (
            action === 'draft'
                ? !arg || !Number.isSafeInteger(arg.version)
                : !Number.isSafeInteger(arg) || arg < 1
        )
            throw new BadRequestException();
        try {
            return await operate(this.database.pool, action, arg, actor);
        } catch (error) {
            if (error instanceof HttpException || !(error instanceof Error) || 'code' in error) throw error;
            throw new ConflictException('Invalid configuration or stale draft');
        }
    }

    private async history(filters: Record<string, unknown>) {
        const where = ['1=1'],
            args: (string | number)[] = [];
        for (const [key, value] of Object.entries(filters)) {
            if (key === 'actor' && typeof value === 'string') where.push('BINARY e.actor=?');
            else if ((key === 'version' || key === 'beforeId') && Number.isSafeInteger(value))
                where.push(
                    key === 'version'
                        ? "IF(e.action='draft',CAST(JSON_EXTRACT(e.payload,'$.version') AS UNSIGNED),e.version)=?"
                        : 'e.id<?',
                );
            else if ((key === 'from' || key === 'until') && Number.isSafeInteger(value)) {
                where.push('e.created_at ' + (key === 'from' ? '>=' : '<') + ' FROM_UNIXTIME(? / 1000)');
            } else throw new BadRequestException();
            args.push(value as string | number);
        }
        // All writers serialize on config_head. The preceding non-draft event is the live baseline.
        const db = this.database.pool;
        const [rows] = await db.execute<RowDataPacket[]>(
            `SELECT e.id,e.action,e.actor,e.version,e.source_id,e.payload,UNIX_TIMESTAMP(e.created_at)*1000 AS ms,
 COALESCE((SELECT p.version FROM config_events p WHERE p.id<e.id AND p.action<>'draft' ORDER BY p.id DESC LIMIT 1),69) AS base
 FROM config_events e WHERE ${where.join(' AND ')} ORDER BY e.id DESC LIMIT 20`,
            args,
        );
        const result = [];
        for (const { payload, ms, base, ...event } of rows) {
            const before = (await released(db, base)).rules;
            const after =
                event.action === 'rollback' ? (await released(db, event.version)).rules : JSON.parse(payload);
            result.push({
                ...event,
                time: Number(ms),
                base,
                version: after.version,
                changes: diff(before, after),
            });
        }
        return result;
    }
}
