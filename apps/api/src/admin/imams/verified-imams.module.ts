import { Module } from "@nestjs/common";
import { PrismaModule } from "../../prisma/prisma.module";
import { VerifiedImamsService } from "./verified-imams.service";
import { VerifiedImamsController } from "./verified-imams.controller";

@Module({
  imports: [PrismaModule],
  controllers: [VerifiedImamsController],
  providers: [VerifiedImamsService],
  exports: [VerifiedImamsService],
})
export class VerifiedImamsModule {}
