import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { PrivacyService } from './privacy.service.js';
import { PrivacyController } from './privacy.controller.js';

@Module({
  imports: [DatabaseModule],
  controllers: [PrivacyController],
  providers: [PrivacyService],
  exports: [PrivacyService],
})
export class PrivacyModule {}
