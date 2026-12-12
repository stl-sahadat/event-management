// Module: Trainer Module
// Purpose: Feature module for trainers directory and event linkage

import { Module } from "@nestjs/common";
import { TrainerController } from "./trainer.controller";
import { TrainerService } from "./trainer.service";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { AuditModule } from "../audit/audit.module";
import { StorageModule } from "../common/storage/storage.module";

@Module({
  imports: [PrismaModule, AuthModule, AuditModule, StorageModule],
  controllers: [TrainerController],
  providers: [TrainerService],
  exports: [TrainerService],
})
export class TrainerModule {}
