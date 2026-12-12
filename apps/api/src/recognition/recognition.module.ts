// Module: Recognition Module
// Purpose: Encapsulates recognition services, controllers, and database access

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { RecognitionService } from "./recognition.service";
import {
  AdminRecognitionController,
  PublicRecognitionController,
} from "./recognition.controller";

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [AdminRecognitionController, PublicRecognitionController],
  providers: [RecognitionService],
  exports: [RecognitionService],
})
export class RecognitionModule {}
