import { Controller, Post, HttpCode, Body, Req } from '@nestjs/common';
import { ProfileService } from './profile.service';
import type { PlayerRequest } from '../auth/request.guard';
@Controller()
export class ProfileController {
    constructor(private readonly service: ProfileService) {}
    @Post('v1/profile')
    @HttpCode(200)
    getOrUpdate(@Req() req: PlayerRequest, @Body() input: Record<string, unknown>) {
        return this.service.getOrUpdate(req.player, input);
    }
}
