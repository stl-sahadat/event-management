// Module: Domain Events Service
// Purpose: Lightweight in-process domain event bus to decouple cross-module side effects without circular imports
// Key Features: Strongly-typed domain event emission and subscription (EventEmitter-backed)

import { Injectable } from "@nestjs/common";
import { EventEmitter } from "events";

export interface ActivitySubmittedEvent {
  id: string;
  profileId: string;
  traineeName: string;
  photoUrl: string | null;
  district: string;
  division: string;
  category: string;
  activityCode: string;
  activityNameBn: string;
  activityNameEn: string;
  pointsAwarded: number;
  currentPoints: number;
  createdAt: string;
  status: string;
  feedHidden: boolean;
}

export const DOMAIN_EVENT_ACTIVITY_SUBMITTED = "activity.submitted" as const;

@Injectable()
export class DomainEventsService {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(50);
  }

  emitActivitySubmitted(payload: ActivitySubmittedEvent): void {
    this.emitter.emit(DOMAIN_EVENT_ACTIVITY_SUBMITTED, payload);
  }

  /**
   * Alias matching the historical broadcaster signature for clean DI migration.
   */
  broadcastSubmission(payload: ActivitySubmittedEvent): void {
    this.emitActivitySubmitted(payload);
  }

  onActivitySubmitted(
    listener: (payload: ActivitySubmittedEvent) => void,
  ): () => void {
    this.emitter.on(DOMAIN_EVENT_ACTIVITY_SUBMITTED, listener);
    return () => {
      this.emitter.off(DOMAIN_EVENT_ACTIVITY_SUBMITTED, listener);
    };
  }
}
