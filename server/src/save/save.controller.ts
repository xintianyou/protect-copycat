import { Controller, Post, HttpCode, Body, Req } from '@nestjs/common';
import { SaveService } from './save.service';
import type { PlayerRequest } from '../auth/request.guard';
@Controller()
export class SaveController {
    constructor(private readonly service: SaveService) {}
    @Post('v1/save')
    @HttpCode(200)
    sync(@Req() req: PlayerRequest, @Body() input: Record<string, unknown>) {
        return this.service.sync(req.player, input);
    }
}
