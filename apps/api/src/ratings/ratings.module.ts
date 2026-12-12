import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { StarRatingService } from "./star-rating.service";
import { StarRatingController } from "./star-rating.controller";
import { RbacGuard } from "../admin/rbac.guard";

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [StarRatingController],
  providers: [StarRatingService, RbacGuard],
  exports: [StarRatingService],
})
export class RatingsModule {}
