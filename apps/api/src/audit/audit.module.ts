// Module: Audit
// Purpose: Audit module configuration
// Key Features: Provides AuditService and read-only AuditController

import { Module, forwardRef } from "@nestjs/common";
import { AuditService } from "./audit.service";
import { AuditController } from "./audit.controller";
import { PrismaService } from "../prisma/prisma.service";
import { RbacGuard } from "../admin/rbac.guard";
import { AuthModule } from "../auth/auth.module";

@Module({
  imports: [forwardRef(() => AuthModule)],
  controllers: [AuditController],
  providers: [AuditService, PrismaService, RbacGuard],
  exports: [AuditService],
})
export class AuditModule {}
