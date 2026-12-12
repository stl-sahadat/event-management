// Module: Certificate Module
// Purpose: Encapsulates certificate generation, template management, and verification services

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { CertificateService } from "./certificate.service";
import { CertificateController } from "./certificate.controller";
import { PdfGeneratorService } from "./pdf-generator.service";
import { DeviceSessionModule } from "../trainee/device-session.module";
import { AuditModule } from "../audit/audit.module";

@Module({
  imports: [PrismaModule, DeviceSessionModule, AuditModule],
  controllers: [CertificateController],
  providers: [CertificateService, PdfGeneratorService],
  exports: [CertificateService, PdfGeneratorService],
})
export class CertificateModule {}
