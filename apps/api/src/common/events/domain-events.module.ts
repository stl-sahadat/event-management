// Module: Domain Events Module
// Purpose: Provides and exports DomainEventsService as a shared leaf module for acyclic event-driven communication

import { Global, Module } from "@nestjs/common";
import { DomainEventsService } from "./domain-events.service";

@Global()
@Module({
  providers: [DomainEventsService],
  exports: [DomainEventsService],
})
export class DomainEventsModule {}
