import { AdminController } from './admin';
import { ConfigController } from './config';
import { Module, DynamicModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from './database/database.module';
import { RequestGuard } from './auth/request.guard';
import { Sessions } from './auth/sessions';
import { Pool } from 'mysql2/promise';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { SaveModule } from './save/save.module';
import { ProfileModule } from './profile/profile.module';
import { RankModule } from './rank/rank.module';
import { SettlementsModule } from './settlements/settlements.module';
@Module({
    controllers: [ConfigController, AdminController],
    imports: [HealthModule, SaveModule, ProfileModule, RankModule, SettlementsModule],
})
export class AppModule {
    static register(db: Pool, sessions: Sessions): DynamicModule {
        return {
            module: AppModule,
            imports: [DatabaseModule.register(db), AuthModule.register(sessions)],
            providers: [{ provide: APP_GUARD, useValue: new RequestGuard(sessions) }],
        };
    }
}
