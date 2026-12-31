import { Controller, Post, HttpCode, Body } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller()
export class AuthController {
    constructor(private readonly service: AuthService) {}
    @Post('v1/login')
    @HttpCode(200)
    login(@Body() input: Record<string, unknown>) {
        return this.service.login(input);
    }
}
