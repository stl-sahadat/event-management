import { Test, TestingModule } from '@nestjs/testing';
import { TemplateService } from './template.service';
import { PrismaService } from '../prisma/prisma.service';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../prisma/prisma.service', () => ({
  PrismaService: class {
    notificationTemplate = {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    };
  },
}));

describe('TemplateService', () => {
  let service: TemplateService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TemplateService,
        {
          provide: PrismaService,
          useValue: {
            notificationTemplate: {
              findUnique: vi.fn(),
              findFirst: vi.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<TemplateService>(TemplateService);
    prisma = module.get<any>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should fetch template by name and version', async () => {
    const mockTemplate = { id: '1', name: 'TEST', version: 1, body: 'Hello {name}' };
    ((prisma as any).notificationTemplate.findUnique as any).mockResolvedValue(mockTemplate);

    const result = await service.getTemplate('TEST', 1);
    expect(result).toEqual(mockTemplate);
    expect((prisma as any).notificationTemplate.findUnique).toHaveBeenCalledWith({
      where: { name_version: { name: 'TEST', version: 1 } },
    });
  });

  it('should fetch latest active template', async () => {
    const mockTemplate = { id: '2', name: 'TEST', version: 2, body: 'Hello {name}', isActive: true };
    ((prisma as any).notificationTemplate.findFirst as any).mockResolvedValue(mockTemplate);

    const result = await service.getLatestActiveTemplate('TEST');
    expect(result).toEqual(mockTemplate);
    expect((prisma as any).notificationTemplate.findFirst).toHaveBeenCalledWith({
      where: { name: 'TEST', isActive: true },
      orderBy: { version: 'desc' },
    });
  });

  it('should preview template with variables', async () => {
    const mockTemplate = { id: '2', name: 'TEST', version: 2, body: 'Hello {name}', isActive: true };
    ((prisma as any).notificationTemplate.findFirst as any).mockResolvedValue(mockTemplate);

    const result = await service.previewTemplate('TEST', { name: 'World' });
    expect(result).toBe('Hello World');
  });

  it('should throw error if template not found during preview', async () => {
    ((prisma as any).notificationTemplate.findFirst as any).mockResolvedValue(null);

    await expect(service.previewTemplate('TEST', { name: 'World' })).rejects.toThrow('Template not found');
  });

  it('should render template with generated smart magic link replacing {link}', async () => {
    const mockTemplate = {
      id: 'tpl-link',
      name: 'KHUTBA_CONFIRM',
      body: 'আস-সালামু আলাইকুম {name}, খুতবা নিশ্চিত করুন: {link}',
      isActive: true,
    };
    ((prisma as any).notificationTemplate.findFirst as any).mockResolvedValue(mockTemplate);

    const mockMagicLinkService = {
      createMagicLink: vi.fn().mockResolvedValue({
        shortUrl: 'https://as-sunnah.org/l/tok-12345',
        rawToken: 'tok-12345',
      }),
    };

    const serviceWithMagic = new TemplateService(prisma as any, mockMagicLinkService as any);

    const result = await serviceWithMagic.renderWithMagicLink(
      'KHUTBA_CONFIRM',
      {
        purpose: 'ACTION',
        scope: 'KHUTBA_CONFIRMATION',
      },
      { name: 'ইমাম সাহেব' },
    );

    expect(result.link).toBe('https://as-sunnah.org/l/tok-12345');
    expect(result.text).toBe(
      'আস-সালামু আলাইকুম ইমাম সাহেব, খুতবা নিশ্চিত করুন: https://as-sunnah.org/l/tok-12345',
    );
    expect(mockMagicLinkService.createMagicLink).toHaveBeenCalledWith({
      purpose: 'ACTION',
      scope: 'KHUTBA_CONFIRMATION',
    });
  });
});
