import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { EventState } from './events.constants';

@Injectable()
export class EventsScheduler implements OnModuleInit {
  constructor(
    @InjectQueue('events') private eventQueue: Queue,
    private prisma: PrismaService,
  ) {}

  async onModuleInit() {
    // Add a recurring job that runs every minute
    if (typeof this.eventQueue.upsertJobScheduler === 'function') {
      await this.eventQueue.upsertJobScheduler('check-transitions', {
        every: 60000,
      });
    }
  }
}
