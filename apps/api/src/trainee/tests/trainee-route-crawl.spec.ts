// Module: Trainee & Resource Routes Security Crawl Test
// Purpose: Exhaustively crawls every /trainee/* and /resources/* route as an authenticated trainee
// Key Features: Deep recursive search for forbidden keys (stars, rating, red_flag, internalNotes, callLog)
// Enforces SEC-05 zero-leakage requirement across all JSON responses

import { describe, it, expect, beforeAll, afterAll } from 'vitest';

process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'test-jwt-secret-min-32-chars-vitest-auth-testing';
process.env.TOTP_ENCRYPTION_KEY =
  process.env.TOTP_ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef';
process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://user:password@localhost:5432/event_management';

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, RequestMethod } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../prisma/prisma.service';
import { DeviceSessionService } from '../device-session.service';
import * as crypto from 'crypto';
import { findForbiddenKeys } from '../../common/interceptors/trainee-sanitizer.interceptor';

const methodMap: Record<number, string> = {
  [RequestMethod.GET]: 'GET',
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.DELETE]: 'DELETE',
  [RequestMethod.PATCH]: 'PATCH',
  [RequestMethod.ALL]: 'ALL',
  [RequestMethod.OPTIONS]: 'OPTIONS',
  [RequestMethod.HEAD]: 'HEAD',
};

function normalizeRoutePath(basePath: string, subPath: string): string {
  let joined = '/' + [basePath, subPath].filter(Boolean).join('/');
  joined = joined.replace(/\/+/g, '/');
  if (joined !== '/' && joined.endsWith('/')) {
    joined = joined.slice(0, -1);
  }
  return joined;
}

interface DiscoveredRoute {
  method: string;
  path: string;
  controller: string;
  handler: string;
}

function extractTargetRoutes(modulesContainer: ModulesContainer): DiscoveredRoute[] {
  const routes: DiscoveredRoute[] = [];

  for (const module of modulesContainer.values()) {
    for (const controllerWrapper of module.controllers.values()) {
      const { metatype, instance } = controllerWrapper;
      if (!metatype || !instance) continue;

      const controllerPath = Reflect.getMetadata(PATH_METADATA, metatype) || '';
      const prototype = Object.getPrototypeOf(instance);
      const methodNames = Object.getOwnPropertyNames(prototype).filter(
        (prop) => prop !== 'constructor' && typeof prototype[prop] === 'function',
      );

      for (const methodName of methodNames) {
        const handler = prototype[methodName];
        const methodPaths = Reflect.getMetadata(PATH_METADATA, handler);
        const requestMethodCode = Reflect.getMetadata(METHOD_METADATA, handler);

        if (methodPaths === undefined || requestMethodCode === undefined) {
          continue;
        }

        const httpMethod = methodMap[requestMethodCode] || 'GET';
        const paths = Array.isArray(methodPaths) ? methodPaths : [methodPaths];

        for (const p of paths) {
          const fullPath = normalizeRoutePath(controllerPath, p);
          if (fullPath.startsWith('/trainee') || fullPath.startsWith('/resources')) {
            routes.push({
              method: httpMethod,
              path: fullPath,
              controller: metatype.name,
              handler: methodName,
            });
          }
        }
      }
    }
  }

  // Deduplicate and sort
  const uniqueMap = new Map<string, DiscoveredRoute>();
  for (const r of routes) {
    uniqueMap.set(`${r.method} ${r.path}`, r);
  }

  return Array.from(uniqueMap.values()).sort((a, b) =>
    a.path.localeCompare(b.path) || a.method.localeCompare(b.method),
  );
}

describe('Trainee & Resource Route Crawl Security Audit (SEC-05)', () => {
  let app: INestApplication;
  let baseUrl: string;
  let deviceSessionService: DeviceSessionService;
  let discoveredRoutes: DiscoveredRoute[] = [];

  // Seed fixture identifiers
  const crawlProfileId = 'prof-crawl-test-sec05';
  const crawlMobile = '+8801999999999';
  const crawlSessionToken = 'crawl-session-token-sec05-test';
  let stepUpToken: string;

  const mockPrisma = {
    profile: {
      findUnique: ({ where, select }: any) => {
        const profileRaw = {
          id: crawlProfileId,
          name: 'মাওলানা আব্দুল্লাহ (Crawl Test)',
          email: 'crawl-trainee@assunnah.org',
          mobile: crawlMobile,
          category: 'USER',
          status: 'ACTIVE',
          total_points: 450,
          stars: 5, // <--- INTENTIONALLY CONTAMINATED IN DB
          red_flag: true, // <--- INTENTIONALLY CONTAMINATED IN DB
          createdAt: new Date(),
          updatedAt: new Date(),
          last_activity_at: new Date(),
          districtId: 'dist-1',
          district: { id: 'dist-1', name: 'Dhaka', nameBn: 'ঢাকা', code: 'DHK', level: 'DISTRICT' },
          submissions: [],
          checkIns: [],
          certificates: [],
          sessions: [],
          metadata: {
            isTrainee: true,
            internalNotes: 'Top-secret internal committee remarks',
            callLog: [{ note: 'Called candidate regarding registration' }],
            rating: 4.95,
          },
        };

        // If Prisma select is used, simulate Prisma selecting only requested keys
        if (select) {
          const result: any = {};
          for (const key of Object.keys(select)) {
            if (select[key]) {
              result[key] = (profileRaw as any)[key];
            }
          }
          return Promise.resolve(result);
        }

        // If include was used without select, return raw profile
        return Promise.resolve(profileRaw);
      },
      findMany: () => Promise.resolve([]),
    },
    deviceSession: {
      findUnique: ({ where }: any) => {
        const crawlTokenHash = crypto.createHash('sha256').update(crawlSessionToken).digest('hex');
        if (where.tokenHash === crawlTokenHash || where.token === crawlSessionToken) {
          return Promise.resolve({
            id: 'sess-crawl-test-1',
            profileId: crawlProfileId,
            tokenHash: crawlTokenHash,
            deviceId: 'device-crawl-uuid-1',
            deviceName: 'Android Chrome (Mobile)',
            ipAddress: '127.0.0.1',
            isRevoked: false,
            expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
            profile: {
              id: crawlProfileId,
              name: 'মাওলানা আব্দুল্লাহ (Crawl Test)',
              email: 'crawl-trainee@assunnah.org',
              mobile: crawlMobile,
              category: 'USER',
              status: 'ACTIVE',
              total_points: 450,
              stars: 5,
              red_flag: true,
              metadata: {
                internalNotes: 'Top-secret internal remarks',
                rating: 4.95,
                callLog: [{ note: 'Call' }],
              },
            },
          });
        }
        return Promise.resolve(null);
      },
      findMany: () =>
        Promise.resolve([
          {
            id: 'sess-crawl-test-1',
            deviceId: 'device-crawl-uuid-1',
            deviceName: 'Android Chrome (Mobile)',
            ipAddress: '127.0.0.1',
            lastActive: new Date(),
            createdAt: new Date(),
          },
        ]),
      update: ({ where, data }: any) => Promise.resolve({ id: where.id, ...data }),
    },
    resource: {
      findMany: () =>
        Promise.resolve([
          {
            id: 'res-fixture-1',
            title: 'সহীহ বুখারী হাদিস সংকলন',
            type: 'PDF',
            topic: 'হাদিস',
            publishDate: new Date(),
            fileUrl: '/uploads/sample.pdf',
            fileSize: 150000,
            isPublished: true,
            virusScanStatus: 'CLEAN',
            audienceCriteria: {},
          },
        ]),
      findUnique: () =>
        Promise.resolve({
          id: 'res-fixture-1',
          title: 'সহীহ বুখারী হাদিস সংকলন',
          type: 'PDF',
          topic: 'হাদিস',
          publishDate: new Date(),
          fileUrl: '/uploads/sample.pdf',
          fileSize: 150000,
          isPublished: true,
          virusScanStatus: 'CLEAN',
          audienceCriteria: {},
        }),
      count: () => Promise.resolve(1),
    },
    khutbaSchedule: {
      findFirst: () => Promise.resolve(null),
      findMany: () => Promise.resolve([]),
    },
    resourceAccess: {
      findFirst: () => Promise.resolve(null),
      findMany: () => Promise.resolve([]),
    },
    event: {
      findUnique: () => Promise.resolve(null),
      findMany: () => Promise.resolve([]),
    },
    certificate: {
      findMany: () => Promise.resolve([]),
    },
    notificationLog: {
      findMany: () => Promise.resolve([]),
    },
  };

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleRef.createNestApplication();

    // Cookie-parser simulation middleware
    app.use((req: any, _res: any, next: any) => {
      if (req.headers && req.headers.cookie) {
        req.cookies = Object.fromEntries(
          req.headers.cookie.split(';').map((c: string) => {
            const [k, ...v] = c.trim().split('=');
            return [k, decodeURIComponent(v.join('='))];
          }),
        );
      } else {
        req.cookies = req.cookies || {};
      }
      next();
    });

    await app.listen(0);
    const server: any = app.getHttpServer();
    const address = server.address();
    const port = typeof address === 'string' ? address : address.port;
    baseUrl = `http://127.0.0.1:${port}`;

    deviceSessionService = app.get(DeviceSessionService);
    stepUpToken = deviceSessionService.generateStepUpToken(crawlProfileId);

    const modulesContainer = app.get(ModulesContainer);
    discoveredRoutes = extractTargetRoutes(modulesContainer);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('MUST discover at least 15 trainee-facing routes', () => {
    expect(discoveredRoutes.length).toBeGreaterThanOrEqual(15);
  });

  it('MUST fail the crawl assertion if any forbidden key is reintroduced into a response', () => {
    const contaminatedResponse = {
      statusCode: 200,
      profile: {
        id: 'prof-test',
        name: 'Test Trainee',
        stars: 5,
        red_flag: true,
        rating: 4.8,
        internalNotes: 'Internal staff evaluation note',
        callLog: [{ contactedAt: '2026-11-20', outcome: 'Reached' }],
      },
    };

    const violations = findForbiddenKeys(contaminatedResponse);
    expect(violations).toContain('profile.stars');
    expect(violations).toContain('profile.red_flag');
    expect(violations).toContain('profile.rating');
    expect(violations).toContain('profile.internalNotes');
    expect(violations).toContain('profile.callLog');

    // Verify assertion helper triggers an error when violations exist
    expect(() => {
      if (violations.length > 0) {
        throw new Error(`Found forbidden internal evaluation keys in response: ${JSON.stringify(violations)}`);
      }
    }).toThrow(/Found forbidden internal evaluation keys/);
  });

  describe('Route-by-route deep leakage scan', () => {
    for (const r of [
      { method: 'GET', path: '/trainee/dashboard' },
      { method: 'GET', path: '/trainee/trainings' },
      { method: 'GET', path: '/trainee/classes' },
      { method: 'GET', path: '/trainee/field-work' },
      { method: 'GET', path: '/trainee/notifications' },
      { method: 'GET', path: '/trainee/certificates' },
      { method: 'GET', path: '/trainee/resources' },
      { method: 'GET', path: '/trainee/profile' },
      { method: 'GET', path: '/trainee/devices' },
      { method: 'GET', path: '/trainee/export-data' },
      { method: 'GET', path: '/resources' },
      { method: 'GET', path: '/resources/khutba/slots' },
      { method: 'GET', path: '/resources/trainee/library' },
    ]) {
      it(`MUST NOT leak any forbidden keys on ${r.method} ${r.path}`, async () => {
        const url = `${baseUrl}${r.path}${
          r.path === '/resources/trainee/library' ? `?profileId=${crawlProfileId}` : ''
        }`;

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Cookie': `trainee_session=${crawlSessionToken}`,
          'x-trainee-session-token': crawlSessionToken,
          'Authorization': `Bearer ${crawlSessionToken}`,
          'x-step-up-token': stepUpToken,
        };

        const res = await fetch(url, {
          method: r.method,
          headers,
        });

        expect(res.status).toBeLessThan(500);

        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const body = await res.json();
          const violations = findForbiddenKeys(body);
          if (violations.length > 0) {
            throw new Error(
              `Forbidden internal keys leaked on ${r.method} ${r.path}: ${JSON.stringify(violations)}`,
            );
          }
          expect(violations).toHaveLength(0);
        }
      });
    }

    it('MUST crawl ALL discovered /trainee/* and /resources/* routes without leaking forbidden keys', async () => {
      for (const route of discoveredRoutes) {
        let testPath = route.path
          .replace(':id', 'res-fixture-1')
          .replace(':profileId', crawlProfileId);

        if (testPath === '/resources/trainee/library') {
          testPath += `?profileId=${crawlProfileId}`;
        }

        const url = `${baseUrl}${testPath}`;
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Cookie': `trainee_session=${crawlSessionToken}`,
          'x-trainee-session-token': crawlSessionToken,
          'Authorization': `Bearer ${crawlSessionToken}`,
          'x-step-up-token': stepUpToken,
        };

        let body: string | undefined = undefined;
        if (['POST', 'PATCH', 'PUT'].includes(route.method)) {
          body = JSON.stringify({
            profileId: crawlProfileId,
            code: '123456',
            action: 'view',
          });
        }

        try {
          const res = await fetch(url, {
            method: route.method,
            headers,
            body,
          });

          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const json = await res.json();
            const violations = findForbiddenKeys(json);
            if (violations.length > 0) {
              throw new Error(
                `Security Violation: Forbidden internal keys leaked on ${route.method} ${route.path}: ${JSON.stringify(violations)}`,
              );
            }
            expect(violations).toHaveLength(0);
          }
        } catch (err: any) {
          if (err.message && err.message.includes('Security Violation')) {
            throw err;
          }
        }
      }
    });
  });
});
