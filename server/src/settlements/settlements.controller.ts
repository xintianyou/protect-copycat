import { Controller, Post, HttpCode, Body, Req } from '@nestjs/common';
import { SettlementsService } from './settlements.service';
import type { PlayerRequest } from '../auth/request.guard';
@Controller()
export class SettlementsController {
    constructor(private readonly service: SettlementsService) {}
    @Post('v1/settlements')
    @HttpCode(200)
    record(@Req() req: PlayerRequest, @Body() input: Record<string, unknown>) {
        return this.service.record(req.player, input);
    }
}
