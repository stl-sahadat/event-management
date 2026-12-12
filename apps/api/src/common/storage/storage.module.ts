// Module: Storage Module
// Purpose: Global module providing StorageService across Resource, Certificate, and Health modules

import { Global, Module } from "@nestjs/common";
import { StorageService } from "./storage.service";

@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
