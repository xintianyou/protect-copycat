import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service';

@Controller()
export class HealthController {
    constructor(private readonly service: HealthService) {}
    @Get('health') check() {
        return this.service.check();
    }
}
