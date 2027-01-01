import { RewardsController } from '../rewards';
import { PurchasesController } from '../purchases';
import { Module } from '@nestjs/common';
import { SettlementsController } from './settlements.controller';
import { SettlementsService } from './settlements.service';

@Module({
    controllers: [RewardsController, SettlementsController, PurchasesController],
    providers: [SettlementsService],
    exports: [SettlementsService],
})
export class SettlementsModule {}
