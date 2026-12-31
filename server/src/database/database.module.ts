import { DynamicModule, Global, Module, Injectable, Inject, OnApplicationShutdown } from '@nestjs/common';
import { Pool } from 'mysql2/promise';

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
    constructor(@Inject('MYSQL_POOL') readonly pool: Pool) {}
    async onApplicationShutdown() {
        await this.pool.end();
    }
}

@Global()
@Module({})
export class DatabaseModule {
    static register(pool: Pool): DynamicModule {
        return {
            module: DatabaseModule,
            providers: [{ provide: 'MYSQL_POOL', useValue: pool }, DatabaseService],
            exports: [DatabaseService],
        };
    }
}
