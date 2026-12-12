import { Test } from "@nestjs/testing";
import { BadRequestException } from "@nestjs/common";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import sharp from "sharp";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { ActivitySubmissionService } from "../activity-submission.service";
import { ImageVerificationService } from "../image-verification.service";
import { PrismaService } from "../../prisma/prisma.service";
import { StorageService } from "../../common/storage/storage.service";

async function createJpegWithGpsExif(): Promise<Buffer> {
  // Build a 200x200 non-uniform RGB image so entropy check passes
  const width = 200;
  const height = 200;
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 3;
      raw[idx] = (x * 3 + y) % 256;
      raw[idx + 1] = (y * 5 + x) % 256;
      raw[idx + 2] = ((x + y) * 7) % 256;
    }
  }
  return sharp(raw, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 85 })
    .withExif({
      IFD0: { Make: "SecretPhone", Model: "ModelX" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "23/1 48/1 0/1",
        GPSLongitudeRef: "E",
        GPSLongitude: "90/1 24/1 0/1",
      },
    })
    .toBuffer();
}

describe("NEW-04: Field-work photo EXIF/GPS stripping, validation, random filename", () => {
  let tmpDir: string;
  let storageService: StorageService;
  let service: ActivitySubmissionService;
  let createdPhotoUrls: string[];

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "new04-photos-"));
    storageService = new StorageService({
      driver: "local",
      localBaseDir: tmpDir,
    });
    createdPhotoUrls = [];

    const mockPrisma: any = {
      profile: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: "prof-1", name: "Test Trainee" }),
      },
      activityTypeConfig: {
        findUnique: vi.fn().mockResolvedValue({
          id: "act-1",
          code: "CLEANUP_CAMPAIGN",
          titleBn: "পরিচ্ছন্নতা",
          titleEn: "Cleanup",
          points: 10,
          requiresPhoto: true,
          isActive: true,
        }),
      },
      submissionPhoto: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          createdPhotoUrls.push(data.url);
          return { id: "sp-1", ...data };
        }),
      },
      activitySubmission: {
        create: vi.fn().mockResolvedValue({ id: "sub-1", status: "APPROVED" }),
        update: vi.fn().mockResolvedValue({ id: "sub-1", pointsAwarded: 10 }),
      },
      $transaction: vi
        .fn()
        .mockImplementation(async (fn: any) => fn(mockPrisma)),
    };

    const mockPoints: any = {
      awardPoints: vi.fn().mockResolvedValue({ points: 10 }),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ActivitySubmissionService,
        ImageVerificationService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StorageService, useValue: storageService },
        { provide: "PointsService", useValue: mockPoints },
      ],
    })
      .overrideProvider(ActivitySubmissionService)
      .useFactory({
        factory: (
          prisma: PrismaService,
          img: ImageVerificationService,
          storage: StorageService,
        ) =>
          new ActivitySubmissionService(
            prisma,
            img,
            mockPoints,
            {} as any,
            {} as any,
            undefined,
            undefined,
            storage,
          ),
        inject: [PrismaService, ImageVerificationService, StorageService],
      })
      .compile();

    service = moduleRef.get(ActivitySubmissionService);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("strips GPS/EXIF metadata from stored photo and ignores client-supplied url", async () => {
    const jpegWithExif = await createJpegWithGpsExif();
    const preMeta = await sharp(jpegWithExif).metadata();
    expect(
      preMeta.exif,
      "Test fixture must contain EXIF metadata",
    ).toBeDefined();

    await service.submitViaPortal("prof-1", {
      activityCode: "CLEANUP_CAMPAIGN",
      title: "Cleanup",
      photos: [
        {
          data: `data:image/jpeg;base64,${jpegWithExif.toString("base64")}`,
          mimeType: "image/jpeg",
          filename: "../../etc/passwd.jpg",
          url: "https://evil.example/spoofed.jpg",
        },
      ],
    });

    expect(createdPhotoUrls.length).toBe(1);
    const storedUrl = createdPhotoUrls[0];
    expect(storedUrl).not.toContain("evil.example");
    expect(storedUrl).not.toContain("etc/passwd");

    const diskPath = storageService.resolveLocalFilePath(storedUrl);
    expect(
      diskPath && fs.existsSync(diskPath),
      "Sanitized photo must be stored on disk",
    ).toBe(true);

    const storedMeta = await sharp(fs.readFileSync(diskPath!)).metadata();
    expect(
      storedMeta.exif,
      "Stored photo must have EXIF/GPS stripped",
    ).toBeUndefined();
  });

  it("rejects disallowed SVG/non-image payloads and oversized payloads", async () => {
    const svgBase64 = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    ).toString("base64");
    await expect(
      service.submitViaPortal("prof-1", {
        activityCode: "CLEANUP_CAMPAIGN",
        photos: [
          {
            data: `data:image/svg+xml;base64,${svgBase64}`,
            mimeType: "image/svg+xml",
          },
        ],
      }),
    ).rejects.toThrow(BadRequestException);

    // Oversized base64 (> 10MB decoded)
    const hugeBase64 = Buffer.alloc(11 * 1024 * 1024, 0x41).toString("base64");
    await expect(
      service.submitViaPortal("prof-1", {
        activityCode: "CLEANUP_CAMPAIGN",
        photos: [{ data: hugeBase64, mimeType: "image/jpeg" }],
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
