import {
    CanActivate,
    ExecutionContext,
    UnauthorizedException,
    PayloadTooLargeException,
    BadRequestException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Sessions } from './sessions';

export interface PlayerRequest extends Request {
    player: string;
}

export class RequestGuard implements CanActivate {
    constructor(private readonly sessions: Sessions) {}
    async canActivate(context: ExecutionContext) {
        const req = context.switchToHttp().getRequest<PlayerRequest>();
        if (req.method === 'GET' || req.method === 'HEAD') return true;
        const path = req.route.path;
        const admin = path === '/v1/admin/:action';
        if (!admin && path !== '/v1/login') {
            const player = this.sessions.owner(req.headers.authorization);
            if (!player) throw new UnauthorizedException();
            req.player = player;
        }
        // Some game clients send JSON as plain text. Limit it before parsing.
        const limit =
            admin && req.params.action === 'draft'
                ? 262144
                : path === '/v1/save'
                  ? 131072
                  : path === '/v1/settlements'
                    ? 32768
                    : 2048;
        let body = '';
        req.setEncoding('utf8');
        for await (const chunk of req.iterator({ destroyOnReturn: false })) {
            body += chunk;
            if (body.length > limit) {
                req.resume();
                throw new PayloadTooLargeException();
            }
        }
        try {
            req.body = JSON.parse(body);
        } catch {
            throw new BadRequestException();
        }
        return true;
    }
}
