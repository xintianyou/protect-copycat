import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.module';

@Injectable()
export class HealthService {
    constructor(private readonly database: DatabaseService) {}
    async check() {
        await this.database.pool.query('SELECT id FROM player_receipts LIMIT 0');
        return { ok: true };
    }
}
