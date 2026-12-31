import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Sessions } from './sessions';
import { ProfileService } from '../profile/profile.service';
@Injectable()
export class AuthService {
    constructor(
        @Inject('SESSIONS') private readonly sessions: Sessions,
        private readonly profiles: ProfileService,
    ) {}
    async login(input: Record<string, unknown>) {
        const result = await this.sessions.login(input?.code);
        if (!result) throw new UnauthorizedException();
        return { ...result, profile: await this.profiles.getOrUpdate(result.player, {}) };
    }
}
