import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import type { Request, Response, NextFunction } from 'express';
import { AppModule } from './app.module';
import { pool } from './database/pool';
import { sessions } from './auth/sessions';

@Catch()
class ApiErrorFilter implements ExceptionFilter {
    catch(error: unknown, host: ArgumentsHost) {
        const status = error instanceof HttpException ? error.getStatus() : 503;
        if (status >= 500)
            console.error('[NET-01] unavailable', host.switchToHttp().getRequest<Request>().path);
        const data = error instanceof HttpException ? error.getResponse() : {};
        host.switchToHttp()
            .getResponse<Response>()
            .status(status)
            .json(status === 409 ? data : {});
    }
}

export async function createApp(db = pool(), accounts = sessions()) {
    const app = await NestFactory.create(AppModule.register(db, accounts), {
        bodyParser: false,
        logger: ['error', 'warn'],
    });
    app.use((_req: Request, res: Response, next: NextFunction) => {
        res.setHeader('cache-control', 'no-store');
        next();
    });
    app.enableCors({ methods: 'GET,POST,OPTIONS', allowedHeaders: 'content-type, authorization' });
    app.useGlobalFilters(new ApiErrorFilter());
    return app;
}

if (require.main === module) {
    createApp().then(async (app) => {
        app.enableShutdownHooks();
        await app.listen(Number(process.env.PORT || 8787), '127.0.0.1');
        console.log('NestJS listening at', await app.getUrl());
    });
}
