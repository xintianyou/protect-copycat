import {
    BadRequestException,
    Body,
    ConflictException,
    Controller,
    HttpCode,
    Post,
    Req,
} from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import type { PlayerRequest } from './auth/request.guard';
import { DatabaseService } from './database/database.module';
import { released } from './config';
import { postLocked, withAccount } from './silver';
import { buildings, upgrade } from '../compiled-rules/Growth';
import { train, ownsHero, Training } from '../compiled-rules/Training';
import type { Rules } from '../compiled-rules/Battle';

@Controller()
export class PurchasesController {
    constructor(private readonly database: DatabaseService) {}
    @Post('v1/purchases')
    @HttpCode(200)
    purchase(@Req() req: PlayerRequest, @Body() input: Record<string, unknown>) {
        const { id, version, kind, target, level, cost } = input ?? {};
        if (
            typeof id !== 'string' ||
            !/^[a-z0-9-]{12,64}$/.test(id) ||
            typeof version !== 'number' ||
            typeof level !== 'number' ||
            typeof cost !== 'number' ||
            ![version, level, cost].every(Number.isSafeInteger) ||
            level < 0 ||
            cost <= 0 ||
            typeof target !== 'string' ||
            (kind !== 'building' && kind !== 'hero' && kind !== 'shock') ||
            Object.keys(input).length !== 6
        )
            throw new BadRequestException();
        const player = req.player;
        const businessId = 'buy:' + id;
        const offer = { id, version, kind, target, level, cost };
        return withAccount(this.database.pool, player, async (tx, balance) => {
            const [[receipt]] = await tx.execute<RowDataPacket[]>(
                'SELECT body FROM player_receipts WHERE player=? AND id=?',
                [player, businessId],
            );
            if (receipt) {
                const prior = JSON.parse(receipt.body);
                if (Object.entries(offer).some(([k, v]) => prior[k] !== v)) throw new ConflictException();
                return { ...prior, duplicate: true };
            }
            const [[head]] = await tx.query<RowDataPacket[]>(
                'SELECT version FROM config_head WHERE singleton=1 FOR SHARE',
            );
            if (head.version !== version) throw new ConflictException();
            const rules: Rules = (await released(tx, version)).rules;
            await tx.execute('INSERT IGNORE INTO battle_progress(player) VALUES (?)', [player]);
            const [[progress]] = await tx.execute<RowDataPacket[]>(
                'SELECT cleared,treasury FROM battle_progress WHERE player=? FOR UPDATE',
                [player],
            );
            const [[row]] = await tx.execute<RowDataPacket[]>('SELECT * FROM player_growth WHERE player=?', [
                player,
            ]);
            const state = {
                silver: balance,
                cleared: progress.cleared,
                treasury: progress.treasury,
                hall: row?.hall ?? 0,
                armory: row?.armory ?? 0,
                training: (row?.training ?? {}) as Training,
                shockLevel: row?.shock ?? 0,
            };
            let reason: string;
            if (kind === 'building') {
                const building = buildings.find((b) => b === target);
                if (!building || state[building] !== level || !upgrade(state, rules.village, building))
                    throw new ConflictException();
                reason = '建筑升级';
            } else {
                const hero = rules.heroes.find((h) => h.heroId === target);
                if (!hero) throw new BadRequestException();
                reason =
                    kind === 'shock' ? '震击专精' : ownsHero(hero, state.training) ? '好汉培养' : '好汉招募';
                if (!train(state, rules, { heroId: target, shock: kind === 'shock', level, cost }))
                    throw new ConflictException();
            }
            const delta = state.silver - balance;
            if (delta !== -cost) throw new ConflictException();
            const result = { ...offer, newLevel: level + 1, balance: state.silver, duplicate: false };
            const posting = await postLocked(tx, balance, {
                player,
                businessId,
                version,
                reason: reason + ':' + target,
                delta,
            });
            if (posting.duplicate) throw new ConflictException();
            await tx.execute('UPDATE battle_progress SET treasury=? WHERE player=?', [
                state.treasury,
                player,
            ]);
            await tx.execute(
                'INSERT INTO player_growth(player,training,shock,hall,armory) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE training=VALUES(training),shock=VALUES(shock),hall=VALUES(hall),armory=VALUES(armory)',
                [player, JSON.stringify(state.training), state.shockLevel, state.hall, state.armory],
            );
            await tx.execute('INSERT INTO player_receipts(player,id,body) VALUES (?,?,?)', [
                player,
                businessId,
                JSON.stringify(result),
            ]);
            return result;
        });
    }
}
