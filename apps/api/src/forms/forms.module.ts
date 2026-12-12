import { Module } from '@nestjs/common';
import { FormsService } from './forms.service';
import { FormsController } from './forms.controller';
import { FormValidationService } from './form-validation.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationModule } from '../notification/notification.module';
import { ProfileModule } from '../profile/profile.module';

@Module({
  imports: [PrismaModule, AuditModule, NotificationModule, ProfileModule],
  controllers: [FormsController],
  providers: [FormsService, FormValidationService],
  exports: [FormsService, FormValidationService],
})
export class FormsModule {}
