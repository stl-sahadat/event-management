import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventsProcessor } from './events.processor';
import { EventsService } from './events.service';
import { PrismaService } from '../prisma/prisma.service';
import { EventState } from './events.constants';

describe('EventsProcessor', () => {
  let processor: EventsProcessor;
  let eventsService: EventsService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventsProcessor,
        {
          provide: EventsService,
          useValue: {
            transitionState: vi.fn(),
          },
        },
        {
          provide: PrismaService,
          useValue: {
            event: {
              findMany: vi.fn(),
            },
          },
        },
      ],
    }).compile();

    processor = module.get<EventsProcessor>(EventsProcessor);
    eventsService = module.get<EventsService>(EventsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(processor).toBeDefined();
  });

  it('should process check-transitions', async () => {
    const mockEventsToClose = [{ id: '1', state: EventState.APPLICATIONS_OPEN }];
    const mockEventsToComplete = [{ id: '2', state: EventState.ONGOING }];
    
    vi.spyOn(prisma.event, 'findMany')
      .mockResolvedValueOnce(mockEventsToClose as any)
      .mockResolvedValueOnce(mockEventsToComplete as any);
      
    const transitionSpy = vi.spyOn(eventsService, 'transitionState');

    // @ts-ignore: private method
    await processor['handleCheckTransitions']();

    expect(transitionSpy).toHaveBeenCalledWith('1', EventState.APPLICATIONS_CLOSED);
    expect(transitionSpy).toHaveBeenCalledWith('2', EventState.COMPLETED);
  });
});
