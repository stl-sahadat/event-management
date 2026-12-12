// Module: Certificate Service Unit Tests
// Purpose: Deep unit test verification of certificate number generation, template interpolation, Bengali conjuncts, reissue, and revocation

import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  CertificateService,
  toBanglaNumber,
  formatBanglaDate,
  DEFAULT_TEMPLATE,
} from "../certificate.service";
import { PdfGeneratorService } from "../pdf-generator.service";
import { NotFoundException, BadRequestException } from "@nestjs/common";
import { execSync } from "child_process";
import * as fs from "fs";

describe("CertificateService", () => {
  let service: CertificateService;
  let pdfGenerator: PdfGeneratorService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      certificate: {
        count: vi.fn().mockResolvedValue(5),
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      certificateTemplate: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        delete: vi.fn(),
      },
      profile: {
        findUnique: vi.fn(),
      },
      event: {
        findUnique: vi.fn(),
      },
      checkIn: {
        findMany: vi.fn(),
      },
    };

    pdfGenerator = new PdfGeneratorService();
    service = new CertificateService(mockPrisma, pdfGenerator);
  });

  describe("1. Bangla numerals and date formatting", () => {
    it("should accurately convert English digits to Bangla digits", () => {
      expect(toBanglaNumber(2026)).toBe("২০২৬");
      expect(toBanglaNumber(105)).toBe("১০৫");
      expect(toBanglaNumber("01700")).toBe("০১৭০০");
    });

    it("should format dates in Bangla with month names", () => {
      const date = new Date(2026, 10, 20); // Nov 20, 2026
      const formatted = formatBanglaDate(date);
      expect(formatted).toBe("২০ নভেম্বর ২০২৬");
    });
  });

  describe("2. Certificate Number Generation", () => {
    it("should generate unguessable random certificate numbers (10+ characters suffix)", async () => {
      mockPrisma.certificate.findUnique.mockResolvedValue(null);

      const num = await service.generateCertificateNumber(2026);
      expect(num).toMatch(/^ASF-CERT-2026-[A-F0-9]{10,}$/);
      // Ensure high entropy - repeated generation should not match
      const num2 = await service.generateCertificateNumber(2026);
      expect(num2).toMatch(/^ASF-CERT-2026-[A-F0-9]{10,}$/);
      expect(num).not.toBe(num2);
    });

    it("should retry and generate a collision-free suffix if candidate already exists", async () => {
      mockPrisma.certificate.findUnique
        .mockResolvedValueOnce({ id: "existing-cert" })
        .mockResolvedValueOnce(null);

      const num = await service.generateCertificateNumber(2026);
      expect(num).toMatch(/^ASF-CERT-2026-[A-F0-9]{10,}$/);
    });
  });

  describe("3. Template Interpolation", () => {
    it("should correctly interpolate all Bengali placeholders into template wording", () => {
      const template =
        'এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, {{trainee_name}} আস্-সুন্নাহ আয়োজিত "{{event_title}}" সমাপ্ত করেছেন। ফলাফল: {{grade}}। সনদ নং: {{certificate_number}}। তারিখ: {{completion_date}}।';
      const result = service.interpolateWording(template, {
        trainee_name: "মাওলানা মাহমুদ হাসান",
        event_title: "জাতীয় ইমাম সম্মেলন ২০২৬",
        grade: "উত্তীর্ণ (A+)",
        certificate_number: "ASF-CERT-2026-00012",
        completion_date: "২০ নভেম্বর ২০২৬",
      });

      expect(result).toContain("মাওলানা মাহমুদ হাসান");
      expect(result).toContain("জাতীয় ইমাম সম্মেলন ২০২৬");
      expect(result).toContain("উত্তীর্ণ (A+)");
      expect(result).toContain("ASF-CERT-2026-00012");
      expect(result).toContain("২০ নভেম্বর ২০২৬");
      expect(result).not.toContain("{{");
    });
  });

  describe("4. Issue, Re-issue and Revoke lifecycle", () => {
    it("should issue a new certificate when attendee is eligible", async () => {
      const mockProfile = { id: "prof-1", name: "মাওলানা আব্দুল্লাহ" };
      const mockEvent = { id: "evt-1", title: "উচ্চতর দাওয়াহ প্রশিক্ষণ" };
      const mockTemplate = {
        id: "tmpl-1",
        title: "ডিফল্ট টেমপ্লেট",
        wording: "{{trainee_name}} {{event_title}} {{grade}}",
        signatoryName: "মাওলানা আহমাদুল্লাহ",
        signatoryTitle: "চেয়ারম্যান",
        signatureUrl: null,
        logoUrl: "/assets/logo.png",
        isDefault: true,
      };

      mockPrisma.profile.findUnique.mockResolvedValue(mockProfile);
      mockPrisma.event.findUnique.mockResolvedValue(mockEvent);
      mockPrisma.certificate.findUnique.mockResolvedValue(null);
      mockPrisma.certificateTemplate.findFirst.mockResolvedValue(mockTemplate);
      mockPrisma.certificate.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: "cert-1", ...data }),
      );

      const cert = await service.issueCertificate("prof-1", "evt-1", {
        grade: "উত্তীর্ণ (A+)",
      });

      expect(cert).toBeDefined();
      expect(cert.traineeName).toBe("মাওলানা আব্দুল্লাহ");
      expect(cert.eventTitle).toBe("উচ্চতর দাওয়াহ প্রশিক্ষণ");
      expect(cert.status).toBe("VALID");
      expect(cert.version).toBe(1);
      expect(cert.certificateNumber).toMatch(/^ASF-CERT-\d{4}-[A-F0-9]{10,}$/);
      expect(cert.pdfPath).toContain(".pdf");
    });

    it("should re-issue a certificate, incrementing version and setting issueDate", async () => {
      const existingCert = {
        id: "cert-1",
        certificateNumber: "ASF-CERT-2026-00010",
        eventId: "evt-1",
        profileId: "prof-1",
        traineeName: "মাওলানা আব্দুল্লাহ",
        eventTitle: "উচ্চতর দাওয়াহ প্রশিক্ষণ",
        version: 1,
        grade: "উত্তীর্ণ (B)",
        status: "VALID",
        issueDate: new Date("2026-10-01"),
        template: {
          id: "tmpl-1",
          wording: "{{trainee_name}} {{grade}}",
          signatoryName: "মাওলানা আহমাদুল্লাহ",
          signatoryTitle: "চেয়ারম্যান",
        },
      };

      mockPrisma.certificate.findFirst.mockResolvedValue(existingCert);
      mockPrisma.certificate.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ ...existingCert, ...data }),
      );

      const reissued = await service.reissueCertificate("ASF-CERT-2026-00010", {
        grade: "উত্তীর্ণ (A+)",
        reason: "গ্রেড সংশোধন ও পুনঃইস্যু",
      });

      expect(reissued.version).toBe(2);
      expect(reissued.grade).toBe("উত্তীর্ণ (A+)");
      expect(reissued.status).toBe("VALID");
      expect(reissued.revokedAt).toBeNull();
    });

    it("should revoke a certificate with a specified reason", async () => {
      const existingCert = {
        id: "cert-1",
        certificateNumber: "ASF-CERT-2026-00010",
        eventId: "evt-1",
        profileId: "prof-1",
        traineeName: "মাওলানা আব্দুল্লাহ",
        eventTitle: "উচ্চতর দাওয়াহ প্রশিক্ষণ",
        version: 1,
        grade: "উত্তীর্ণ (A+)",
        status: "VALID",
        issueDate: new Date(),
        template: {
          id: "tmpl-1",
          wording: "{{trainee_name}} {{grade}}",
          signatoryName: "মাওলানা আহমাদুল্লাহ",
          signatoryTitle: "চেয়ারম্যান",
        },
      };

      mockPrisma.certificate.findFirst.mockResolvedValue(existingCert);
      mockPrisma.certificate.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ ...existingCert, ...data }),
      );

      const revoked = await service.revokeCertificate(
        "ASF-CERT-2026-00010",
        "অনুপস্থিতির কারণে সনদ বাতিল",
      );

      expect(revoked.status).toBe("REVOKED");
      expect(revoked.revocationReason).toBe("অনুপস্থিতির কারণে সনদ বাতিল");
      expect(revoked.revokedAt).toBeDefined();
    });

    it("should fail revocation if reason is empty", async () => {
      await expect(service.revokeCertificate("cert-1", "   ")).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe("5. Public Verification API (Minimal Data & Security Privacy)", () => {
    it("should return minimal public verification payload for valid certificate", async () => {
      const mockCert = {
        id: "cert-1",
        certificateNumber: "ASF-CERT-2026-00099",
        traineeName: "কারী হাবিবুর রহমান",
        eventTitle: "জুমুআর খুতবা প্রস্তুতি কর্মশালা",
        issueDate: new Date("2026-11-15"),
        status: "VALID",
        grade: "উত্তীর্ণ (A+)",
        version: 1,
      };

      mockPrisma.certificate.findFirst.mockResolvedValue(mockCert);

      const res = await service.verifyCertificate("ASF-CERT-2026-00099");

      expect(res.found).toBe(true);
      expect(res.certificateNumber).toBe("ASF-CERT-2026-00099");
      expect(res.traineeName).toBe("কারী হ*** র***");
      expect(res.eventTitle).toBe("জুমুআর খুতবা প্রস্তুতি কর্মশালা");
      expect(res.status).toBe("VALID");
      expect(res.statusBn).toBe("বৈধ");
      expect(res.isValid).toBe(true);
      expect(res.revocationReason).toBeNull();
      expect(res.downloadToken).toBeDefined();
      expect(res.downloadUrl).toContain("?token=");
      // Verify no sensitive internal fields leak
      expect((res as any).mobile).toBeUndefined();
      expect((res as any).profileId).toBeUndefined();
      expect((res as any).metadata).toBeUndefined();
    });

    it("should return revocation details when verifying a revoked certificate", async () => {
      const mockCert = {
        id: "cert-1",
        certificateNumber: "ASF-CERT-2026-00099",
        traineeName: "কারী হাবিবুর রহমান",
        eventTitle: "জুমুআর খুতবা প্রস্তুতি কর্মশালা",
        issueDate: new Date("2026-11-15"),
        status: "REVOKED",
        revokedAt: new Date("2026-11-18"),
        revocationReason: "কোর্স শর্ত লঙ্ঘনের কারণে বাতিলকৃত",
        grade: "উত্তীর্ণ (A+)",
        version: 2,
      };

      mockPrisma.certificate.findFirst.mockResolvedValue(mockCert);

      const res = await service.verifyCertificate("ASF-CERT-2026-00099");

      expect(res.found).toBe(true);
      expect(res.status).toBe("REVOKED");
      expect(res.statusBn).toBe("বাতিলকৃত");
      expect(res.isValid).toBe(false);
      expect(res.revocationReason).toBe("কোর্স শর্ত লঙ্ঘনের কারণে বাতিলকৃত");
    });

    it("should throw NotFoundException for unknown certificate numbers", async () => {
      mockPrisma.certificate.findFirst.mockResolvedValue(null);
      await expect(service.verifyCertificate("NON-EXISTENT")).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe("6. Bengali Conjuncts & Complex Script PDF Engine", () => {
    it("should successfully render PDF with complex Bengali conjuncts (যুক্তাক্ষর)", async () => {
      const testData = {
        certificateNumber: "ASF-CERT-TEST-CONJUNCTS",
        traineeName: "মাওলানা মুহাম্মদ আব্দুর রশীদ",
        eventTitle: "জাতীয় ইমাম সম্মেলন ও উচ্চতর দাওয়াহ প্রশিক্ষণ",
        completionDateBn: "২০ নভেম্বর ২০২৬",
        grade: "উত্তীর্ণ (A+)",
        wording:
          "তিনি আস্-সুন্নাহ ফাউন্ডেশন কর্তৃক আয়োজিত সম্মাননা ও প্রশিক্ষণ সফলভাবে উত্তীর্ণ হয়েছেন এবং ডিজিটাল সার্টিফিকেট অর্জন করেছেন।",
        signatoryName: "মাওলানা আহমাদুল্লাহ",
        signatoryTitle: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
        signatureUrl: null,
        logoUrl: "/assets/logo.png",
        verificationUrl: "http://localhost:3000/verify/ASF-CERT-TEST-CONJUNCTS",
        status: "VALID" as const,
        version: 1,
      };

      const result = await pdfGenerator.generateCertificatePdf(testData);

      expect(result.pdfBuffer).toBeDefined();
      expect(result.pdfBuffer.length).toBeGreaterThan(10000); // Vector PDF with embedded fonts is > 20KB

      // Verify that the PDF is valid and text can be extracted cleanly
      const tempPath = `/tmp/test_eval_${Date.now()}.pdf`;
      fs.writeFileSync(tempPath, result.pdfBuffer);

      try {
        const text = execSync(`pdftotext "${tempPath}" -`).toString();
        // Check conjuncts: 'প্রশিক্ষণ', 'আস-সুন্নাহ', 'সম্মাননা', 'উত্তীর্ণ', 'সার্টিফিকেট'
        expect(text).toContain("প্রশিক্ষণ");
        expect(text).toContain("আস্-সুন্নাহ");
        expect(text).toContain("সম্মাননা");
        expect(text).toContain("উত্তীর্ণ");
        expect(text).toContain("সার্টিফিকেট");
        expect(text).toContain("ASF-CERT-TEST-CONJUNCTS");
      } finally {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      }
    }, 15000);
  });
});
