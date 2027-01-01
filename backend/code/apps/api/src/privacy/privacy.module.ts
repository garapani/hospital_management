import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { PrivacyService } from './privacy.service.js';
import { PrivacyController } from './privacy.controller.js';
import { PrivacyConfigController } from './privacy-config.controller.js';
import { RetentionService } from './retention.service.js';
import { BreachContactsService } from './breach-contacts.service.js';

@Module({
  imports: [DatabaseModule],
  controllers: [PrivacyController, PrivacyConfigController],
  providers: [PrivacyService, RetentionService, BreachContactsService],
  exports: [PrivacyService, RetentionService, BreachContactsService],
})
export class PrivacyModule {}
