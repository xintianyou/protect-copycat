import { Module, DynamicModule } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ProfileModule } from '../profile/profile.module';
import { Sessions } from './sessions';
@Module({ imports: [ProfileModule], controllers: [AuthController], providers: [AuthService] })
export class AuthModule {
    static register(sessions: Sessions): DynamicModule {
        return { module: AuthModule, providers: [{ provide: 'SESSIONS', useValue: sessions }] };
    }
}
