// Module: Health Module
// Purpose: Encapsulate health check probe endpoint
// Key Features: Registers HealthController

import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";

@Module({
  controllers: [HealthController],
  exports: [],
})
export class HealthModule {}
