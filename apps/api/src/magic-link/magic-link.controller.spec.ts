// Module: Magic Link Controller Tests
// Purpose: Unit tests for MagicLinkController verifying short URL redirects, cookie setting, JSON responses, and error handling
// Key Features: Short domain routing, Bangla recovery redirect, cookie issuance, scope check propagation

import { describe, it, expect, vi, beforeEach } from "vitest";
import { MagicLinkController } from "./magic-link.controller";
import { BadRequestException, HttpException, HttpStatus } from "@nestjs/common";

describe("MagicLinkController", () => {
  let controller: MagicLinkController;
  let mockService: any;

  beforeEach(() => {
    mockService = {
      inspectMagicLink: vi.fn(),
      consumeMagicLink: vi.fn(),
      createMagicLink: vi.fn(),
      revokeAllForProfile: vi.fn(),
      requestOtpForRecovery: vi.fn(),
      verifyOtpForRecovery: vi.fn(),
    };

    controller = new MagicLinkController(mockService);
  });

  describe("handleShortUrl (/l/:code)", () => {
    it("should redirect invalid or expired links to friendly Bangla status page", async () => {
      mockService.inspectMagicLink.mockResolvedValue({
        valid: false,
        status: "expired",
        mobile: "+8801700000000",
        scope: "REPORT_UPLOAD",
      });

      const res = {
        redirect: vi.fn(),
        json: vi.fn(),
      } as any;

      const req = {
        headers: {},
      } as any;

      await controller.handleShortUrl("expired-code", req, res);

      expect(res.redirect).toHaveBeenCalledWith(
        expect.stringContaining(
          "/bn/magic/status?status=expired&mobile=%2B8801700000000&scope=REPORT_UPLOAD#token=expired-code",
        ),
      );
    });

    it("should redirect valid REPORT_UPLOAD link to /bn/magic/report-upload", async () => {
      mockService.inspectMagicLink.mockResolvedValue({
        valid: true,
        status: "valid",
        purpose: "ACTION",
        scope: "REPORT_UPLOAD",
      });

      const res = {
        redirect: vi.fn(),
        json: vi.fn(),
      } as any;

      const req = {
        headers: {},
      } as any;

      await controller.handleShortUrl("valid-report-code", req, res);

      expect(res.redirect).toHaveBeenCalledWith(
        expect.stringContaining(
          "/bn/magic/report-upload#token=valid-report-code",
        ),
      );
    });

    it("should redirect valid SESSION link to /bn/magic/session", async () => {
      mockService.inspectMagicLink.mockResolvedValue({
        valid: true,
        status: "valid",
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
      });

      const res = {
        redirect: vi.fn(),
        json: vi.fn(),
      } as any;

      const req = {
        headers: {},
      } as any;

      await controller.handleShortUrl("valid-sess-code", req, res);

      expect(res.redirect).toHaveBeenCalledWith(
        expect.stringContaining("/bn/magic/session#token=valid-sess-code"),
      );
    });

    it("should return JSON when Accept: application/json is present", async () => {
      const inspectData = {
        valid: true,
        status: "valid",
        purpose: "ACTION",
        scope: "KHUTBA_CONFIRMATION",
      };
      mockService.inspectMagicLink.mockResolvedValue(inspectData);

      const res = {
        redirect: vi.fn(),
        json: vi.fn(),
      } as any;

      const req = {
        headers: { accept: "application/json" },
      } as any;

      await controller.handleShortUrl("json-code", req, res);

      expect(res.json).toHaveBeenCalledWith(inspectData);
      expect(res.redirect).not.toHaveBeenCalled();
    });

    it("should redirect browser to /bn/magic/status?status=rate_limited when 429 is thrown", async () => {
      mockService.inspectMagicLink.mockRejectedValue(
        new HttpException(
          "Too many failed attempts.",
          HttpStatus.TOO_MANY_REQUESTS,
        ),
      );

      const res = {
        redirect: vi.fn(),
        json: vi.fn(),
      } as any;

      const req = {
        headers: {},
      } as any;

      await controller.handleShortUrl("flooded-code", req, res);

      expect(res.redirect).toHaveBeenCalledWith(
        expect.stringContaining(
          "/bn/magic/status?status=rate_limited#token=flooded-code",
        ),
      );
    });
  });

  describe("consumeLink (/magic-link/consume)", () => {
    it("should set trainee_session cookie when sessionToken is returned", async () => {
      mockService.consumeMagicLink.mockResolvedValue({
        success: true,
        purpose: "SESSION",
        scope: "PORTAL_LOGIN",
        sessionToken: "jwt-session-token-123",
      });

      const res = {
        cookie: vi.fn(),
      } as any;

      const req = {
        ip: "127.0.0.1",
        headers: {},
      } as any;

      const result = await controller.consumeLink(
        { token: "valid-session-token" },
        req,
        res,
      );

      expect(result.success).toBe(true);
      expect(res.cookie).toHaveBeenCalledWith(
        "trainee_session",
        "jwt-session-token-123",
        expect.objectContaining({
          httpOnly: true,
          sameSite: "lax",
        }),
      );
    });

    it("should propagate BadRequestException on wrong scope", async () => {
      mockService.consumeMagicLink.mockRejectedValue(
        new BadRequestException(
          "Magic link scope mismatch: expected REPORT_UPLOAD, found KHUTBA_CONFIRMATION",
        ),
      );

      const res = { cookie: vi.fn() } as any;
      const req = { ip: "127.0.0.1", headers: {} } as any;

      await expect(
        controller.consumeLink(
          { token: "tok-1", expectedScope: "REPORT_UPLOAD" },
          req,
          res,
        ),
      ).rejects.toThrow(
        "Magic link scope mismatch: expected REPORT_UPLOAD, found KHUTBA_CONFIRMATION",
      );
    });
  });

  describe("revokeAll (/magic-link/revoke-all)", () => {
    it("should revoke all links for profile", async () => {
      mockService.revokeAllForProfile.mockResolvedValue({ count: 3 });

      const res = await controller.revokeAll({ profileId: "prof-99" });

      expect(mockService.revokeAllForProfile).toHaveBeenCalledWith("prof-99");
      expect(res).toEqual({ count: 3 });
    });
  });

  describe("requestOtp (/magic-link/request-otp)", () => {
    it("should call service to dispatch recovery OTP", async () => {
      mockService.requestOtpForRecovery.mockResolvedValue({
        success: true,
        message: "OTP sent successfully",
      });

      const req = { ip: "127.0.0.1", headers: {} } as any;
      const res = await controller.requestOtp(
        { mobile: "+8801700000000" },
        req,
      );

      expect(mockService.requestOtpForRecovery).toHaveBeenCalledWith(
        "+8801700000000",
        "127.0.0.1",
        undefined,
      );
      expect(res.success).toBe(true);
    });
  });

  describe("verifyOtp (/magic-link/verify-otp)", () => {
    it("should verify OTP, return fresh link, and set session cookie if sessionToken exists", async () => {
      mockService.verifyOtpForRecovery.mockResolvedValue({
        success: true,
        message: "OTP verified successfully",
        freshLink: "https://as-sunnah.org/l/fresh-link-123",
        rawToken: "fresh-link-123",
        sessionToken: "fresh-session-jwt-123",
      });

      const req = { ip: "127.0.0.1", headers: {} } as any;
      const res = { cookie: vi.fn() } as any;

      const result = await controller.verifyOtp(
        {
          mobile: "+8801700000000",
          code: "123456",
          scope: "KHUTBA_CONFIRMATION",
        },
        req,
        res,
      );

      expect(mockService.verifyOtpForRecovery).toHaveBeenCalledWith(
        "+8801700000000",
        "123456",
        "127.0.0.1",
        undefined,
        "KHUTBA_CONFIRMATION",
        undefined,
      );
      expect(result.freshLink).toBe("https://as-sunnah.org/l/fresh-link-123");
      expect(res.cookie).toHaveBeenCalledWith(
        "trainee_session",
        "fresh-session-jwt-123",
        expect.objectContaining({
          httpOnly: true,
          sameSite: "lax",
        }),
      );
    });
  });
});
