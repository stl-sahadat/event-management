import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { EventsService } from './events.service';
import { PrismaService } from '../prisma/prisma.service';
import { EventState } from './events.constants';

@Processor('events')
export class EventsProcessor extends WorkerHost {
  constructor(
    private eventsService: EventsService,
    private prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job): Promise<any> {
    const { eventId, action, newState } = job.data;
    if (action === 'TRANSITION') {
        await this.eventsService.transitionState(eventId, newState);
    } else if (job.name === 'check-transitions') {
        await this.handleCheckTransitions();
    }
  }

  private async handleCheckTransitions() {
    const now = new Date();

    // 1. Applications Closing
    const eventsToCloseApplications = await this.prisma.event.findMany({
      where: {
        state: EventState.APPLICATIONS_OPEN,
        applicationWindowEnd: { lt: now },
      },
    });

    for (const event of eventsToCloseApplications) {
      await this.eventsService.transitionState(event.id, EventState.APPLICATIONS_CLOSED);
    }

    // 2. Events Completing
    const eventsToComplete = await this.prisma.event.findMany({
      where: {
        state: EventState.ONGOING,
        scheduleEnd: { lt: now },
      },
    });

    for (const event of eventsToComplete) {
      await this.eventsService.transitionState(event.id, EventState.COMPLETED);
    }
  }
}
