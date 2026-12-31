import { Controller, Post, HttpCode, Body, Req } from '@nestjs/common';
import { RankService } from './rank.service';
import type { PlayerRequest } from '../auth/request.guard';
@Controller()
export class RankController {
    constructor(private readonly service: RankService) {}
    @Post('v1/rank')
    @HttpCode(200)
    leaderboard(@Req() req: PlayerRequest, @Body() input: Record<string, unknown>) {
        return this.service.leaderboard(req.player, input);
    }
}
