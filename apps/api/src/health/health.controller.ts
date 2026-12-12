// Controller: Health Controller
// Purpose: Provide lightweight HTTP health probe endpoint for Docker and orchestrator uptime checks
// Key Features: Unauthenticated public access, uptime and status timestamp

import {
  Controller,
  Get,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { StorageService } from "../common/storage/storage.service";
import { Public } from "../auth/public.decorator";

@Public()
@Controller("health")
export class HealthController {
  constructor(@Optional() private readonly storageService?: StorageService) {}

  @Get()
  async check() {
    const storage = this.storageService
      ? await this.storageService.healthCheck()
      : { healthy: true, driver: "local" as const, detail: "not-injected" };

    return {
      status: storage.healthy ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      storage,
    };
  }

  @Get("storage")
  async checkStorage() {
    const storage = this.storageService
      ? await this.storageService.healthCheck()
      : { healthy: true, driver: "local" as const, detail: "not-injected" };

    if (!storage.healthy) {
      throw new ServiceUnavailableException(storage);
    }

    return storage;
  }
}
