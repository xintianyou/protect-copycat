import { DatabaseService } from './database/database.module';
import type { PlayerRequest } from './auth/request.guard';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { randomUUID } from 'node:crypto';
import { checkShape } from '../compiled-rules/ConfigFormat';
import {
    BadRequestException,
    ConflictException,
    Controller,
    Get,
    Post,
    Req,
    Body,
    HttpCode,
    NotFoundException,
    Param,
    Query,
} from '@nestjs/common';
import { validate, Rules } from '../compiled-rules/Battle';
import seed = require('./config-69.json');

const schema = 1;
export const maps = [...new Set(seed.stages.map((s) => s.mapId))].map((id) => {
    if (!/^[a-z0-9-]+$/.test(id)) throw Error('Invalid map ID');
    return require('../../assets/resources/maps/' + id + '.json');
});

export function importConfig(value: unknown, version: number) {
    checkShape(value, seed, 'rules');
    const rules = value as Omit<Rules, 'maps'>;
    if (
        !Number.isSafeInteger(version) ||
        version < 69 ||
        rules.version !== version ||
        rules.campaign.length !== 30
    )
        throw Error('Invalid config version or campaign');
    validate({ ...rules, maps });
    return JSON.stringify({ schema, version, rules });
}

const initial = importConfig(seed, 69);
export async function released(db: Pool | PoolConnection, version: number) {
    if (version === 69) return JSON.parse(initial);
    const [rows] = await db.execute<RowDataPacket[]>(
        "SELECT payload FROM config_events WHERE version=? AND action='publish'",
        [version],
    );
    if (!rows.length) throw new NotFoundException();
    return JSON.parse(importConfig(JSON.parse(rows[0].payload), version));
}
export const campaign: string[] = [...seed.campaign];

@Controller('v1/config')
export class ConfigController {
    constructor(private readonly database: DatabaseService) {}
    @Post('start')
    @HttpCode(200)
    async start(@Req() req: PlayerRequest, @Body() input: { level: string; version: number }) {
        if (
            !input ||
            !(campaign.includes(input.level) || input.level === 'endless') ||
            !Number.isSafeInteger(input.version)
        )
            throw new BadRequestException();
        const id = 'b-' + randomUUID().replace(/-/g, '');
        const [result] = await this.database.pool.execute<import('mysql2/promise').ResultSetHeader>(
            'INSERT INTO battle_versions(id,player,level,version) SELECT ?,?,?,version FROM config_head WHERE singleton=1 AND version=? FOR SHARE',
            [id, req.player, input.level, input.version],
        );
        if (!result.affectedRows) throw new ConflictException({});
        return { id, version: input.version };
    }
    @Get(':version')
    async read(@Param('version') key: string, @Query('schema') client?: string) {
        if (client !== undefined && client !== String(schema)) throw new ConflictException({ schema });
        if (key !== 'current' && !/^[1-9]\d{0,8}$/.test(key)) throw new BadRequestException();
        const db = this.database.pool;
        if (key !== 'current') return released(db, Number(key));
        const [rows] = await db.query<RowDataPacket[]>('SELECT version FROM config_head WHERE singleton=1');
        return released(db, rows[0].version);
    }
}
