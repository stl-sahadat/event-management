// Test Suite: Notification Channel Adapters (WhatsApp Business & Telegram Bot)
// Purpose: Validates multi-channel adapters, Magic Link CTA buttons, one-tap replies,
//          chat identity mapping by verified mobile, opt-in/opt-out, and webhook verification.

import { describe, it, expect, beforeEach, vi } from "vitest";
import { WhatsAppBusinessAdapter } from "../adapters/whatsapp-business.adapter";
import { TelegramBotAdapter } from "../adapters/telegram-bot.adapter";
import { NotificationFactory } from "../notification.factory";
import { ChatIdentityService } from "../chat-identity.service";
import { NotificationReplyService } from "../notification-reply.service";
import { NotificationWebhookController } from "../notification-webhook.controller";
import { NotificationService } from "../notification.service";
import { NotificationChannel } from "@as-sunnah/shared";

describe("Notification Channel Adapters (WhatsApp & Telegram)", () => {
  let mockPrisma: any;
  let mockQueue: any;
  let mockTemplateService: any;

  beforeEach(() => {
    mockPrisma = {
      profile: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        update: vi
          .fn()
          .mockImplementation((args) =>
            Promise.resolve({ id: args.where.id, ...args.data }),
          ),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: "audit-1" }),
      },
      pointLedger: {
        create: vi.fn().mockResolvedValue({ id: "point-1" }),
      },
      activitySubmission: {
        create: vi.fn().mockResolvedValue({ id: "sub-1" }),
      },
      emergencyRecipient: {
        findFirst: vi.fn(),
        update: vi
          .fn()
          .mockResolvedValue({ id: "em-rec-1", status: "YES_READY" }),
      },
      localReliefTeam: {
        findUnique: vi.fn(),
        create: vi.fn().mockResolvedValue({ id: "relief-team-1" }),
      },
      broadcastRecipient: {
        findFirst: vi.fn(),
        update: vi
          .fn()
          .mockResolvedValue({ id: "rec-1", rsvpStatus: "ACCEPTED" }),
      },
      notificationLog: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "notif-log-1" }),
        update: vi.fn().mockResolvedValue({ id: "notif-log-1" }),
      },
    };

    mockQueue = {
      add: vi.fn().mockResolvedValue({ id: "job-1" }),
    };

    mockTemplateService = {
      getTemplate: vi.fn().mockResolvedValue({ body: "Template body {link}" }),
      resolveVariables: vi
        .fn()
        .mockImplementation((tmpl, vars) => (vars ? vars.body || tmpl : tmpl)),
    };
  });

  describe("1. WhatsApp Business Cloud API Adapter", () => {
    it("should normalize phone number to E.164 digits without leading plus", () => {
      const adapter = new WhatsAppBusinessAdapter({ useMock: true });
      expect(adapter.normalizeRecipient("+8801711223344")).toBe(
        "8801711223344",
      );
      expect(adapter.normalizeRecipient("01711223344")).toBe("8801711223344");
      expect(adapter.normalizeRecipient("8801711223344")).toBe("8801711223344");
    });

    it("should send mock notification deterministically when in mock mode", async () => {
      const adapter = new WhatsAppBusinessAdapter({ useMock: true });
      const res = await adapter.send({
        to: "+8801711223344",
        templateId: "TEST_WA",
        variables: {},
        content: "Test message",
      });

      expect(res.status).toBe("SENT");
      expect(res.messageId).toContain("wamid.sandbox_");
    });

    it("should format Magic Link CTA URL buttons and quick replies", async () => {
      const adapter = new WhatsAppBusinessAdapter({ useMock: true });
      const res = await adapter.send({
        to: "+8801711223344",
        templateId: "MAGIC_LINK_INVITE",
        variables: {},
        content: "আপনার ট্রেইনি পোর্টালে লগইন করতে নিচের বাটনে চাপ দিন:",
        buttons: [
          {
            type: "url",
            text: "পোর্টালে প্রবেশ",
            url: "https://foundation.example/magic/token123",
          },
        ],
      });

      expect(res.status).toBe("SENT");
      expect(res.messageId).toBeDefined();
    });

    it("should verify webhook signature correctly with HMAC-SHA256", () => {
      const crypto = require("crypto");
      const secret = "test_meta_app_secret";
      const adapter = new WhatsAppBusinessAdapter({
        appSecret: secret,
        useMock: false,
      });

      const body = JSON.stringify({ test: "data" });
      const hmac = crypto
        .createHmac("sha256", secret)
        .update(body, "utf8")
        .digest("hex");
      const validHeader = `sha256=${hmac}`;

      expect(adapter.verifyWebhookSignature(body, validHeader)).toBe(true);
      expect(adapter.verifyWebhookSignature(body, "sha256=invalid_hash")).toBe(
        false,
      );
      expect(adapter.verifyWebhookSignature(body, undefined)).toBe(false);
    });
  });

  describe("2. Telegram Bot API Adapter", () => {
    it("should send mock notification deterministically when in mock mode", async () => {
      const adapter = new TelegramBotAdapter({ useMock: true });
      const res = await adapter.send({
        to: "123456789",
        templateId: "TEST_TG",
        variables: {},
        content: "Hello from Telegram bot",
      });

      expect(res.status).toBe("SENT");
      expect(res.messageId).toContain("tg_sandbox_");
    });

    it("should accept inline keyboard buttons with Magic Link and callback actions", async () => {
      const adapter = new TelegramBotAdapter({ useMock: true });
      const res = await adapter.send({
        to: "123456789",
        templateId: "TG_MAGIC_INVITE",
        variables: {},
        content: "জরুরি সেবা বিজ্ঞপ্তি",
        buttons: [
          {
            type: "url",
            text: "ওপেন পোর্টাল",
            url: "https://foundation.example/magic/token_xyz",
          },
          {
            type: "quick_reply",
            text: "প্রস্তুত",
            payload: "REPLY_YES",
          },
        ],
      });

      expect(res.status).toBe("SENT");
    });

    it("should verify webhook secret token correctly", () => {
      const adapter = new TelegramBotAdapter({
        webhookSecret: "my_secret_token_123",
        useMock: false,
      });

      expect(adapter.verifyWebhookSecret("my_secret_token_123")).toBe(true);
      expect(adapter.verifyWebhookSecret("wrong_token")).toBe(false);
      expect(adapter.verifyWebhookSecret(undefined)).toBe(false);
    });
  });

  describe("3. NotificationFactory Channel Resolution", () => {
    it("should resolve WhatsApp and Telegram adapters from NotificationChannel enum", () => {
      const waAdapter = NotificationFactory.getAdapter(
        NotificationChannel.WHATSAPP,
      );
      const tgAdapter = NotificationFactory.getAdapter(
        NotificationChannel.TELEGRAM,
      );

      expect(waAdapter).toBeInstanceOf(WhatsAppBusinessAdapter);
      expect(tgAdapter).toBeInstanceOf(TelegramBotAdapter);
    });
  });

  describe("4. Chat Identity Mapping & Opt-in/Opt-out Preferences", () => {
    let identityService: ChatIdentityService;

    beforeEach(() => {
      identityService = new ChatIdentityService(mockPrisma);
    });

    it("should resolve profile from incoming WhatsApp phone number", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        id: "prof-1",
        name: "মাওলানা আব্দুল্লাহ",
        mobile: "+8801711223344",
        metadata: {},
      });

      const profile =
        await identityService.findProfileByWhatsApp("8801711223344");
      expect(profile).toBeDefined();
      expect(profile?.id).toBe("prof-1");
      expect(mockPrisma.profile.update).toHaveBeenCalled();
    });

    it("should link Telegram user with verified mobile contact", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        id: "prof-imam",
        name: "মুফতি ইকবাল",
        mobile: "+8801811223344",
        metadata: {},
      });

      const res = await identityService.linkTelegramWithVerifiedMobile(
        987654321,
        "+8801811223344",
        { username: "mufti_iqbal", first_name: "Iqbal" },
      );

      expect(res.success).toBe(true);
      expect(mockPrisma.profile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "prof-imam" },
          data: expect.objectContaining({
            metadata: expect.objectContaining({
              telegramChatId: "987654321",
              telegramUsername: "mufti_iqbal",
            }),
          }),
        }),
      );
    });

    it("should reject Telegram link if mobile number is not registered", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue(null);

      const res = await identityService.linkTelegramWithVerifiedMobile(
        987654321,
        "+8801999999999",
      );

      expect(res.success).toBe(false);
      expect(res.reason).toBe("PROFILE_NOT_FOUND");
    });

    it("should update channel opt-out preference and check opt status", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        id: "prof-opt",
        metadata: {
          channelPreferences: {
            whatsappOptOut: false,
          },
        },
      });

      await identityService.updateChannelOptStatus(
        "prof-opt",
        "WHATSAPP",
        true,
      );
      expect(mockPrisma.profile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "prof-opt" },
          data: expect.objectContaining({
            metadata: expect.objectContaining({
              channelPreferences: expect.objectContaining({
                whatsappOptOut: true,
              }),
            }),
          }),
        }),
      );

      const optedOutProfile = {
        metadata: { channelPreferences: { whatsappOptOut: true } },
      };
      expect(
        identityService.isOptedOut(
          optedOutProfile,
          NotificationChannel.WHATSAPP,
        ),
      ).toBe(true);
      expect(
        identityService.isOptedOut(
          optedOutProfile,
          NotificationChannel.TELEGRAM,
        ),
      ).toBe(false);
    });
  });

  describe("5. Inbound One-Tap Replies (Yes/No, Khutba delivered, STOP/START)", () => {
    let replyService: NotificationReplyService;
    let identityService: ChatIdentityService;

    beforeEach(() => {
      identityService = new ChatIdentityService(mockPrisma);
      replyService = new NotificationReplyService(mockPrisma, identityService);
    });

    it("should record Friday Khutba delivery and award 10 points", async () => {
      const mockProfile = {
        id: "prof-khutba",
        name: "মাওলানা আব্দুর রহমান",
        total_points: 50,
      };

      const result = await replyService.processReply({
        profile: mockProfile,
        channel: NotificationChannel.WHATSAPP,
        text: "খুতবা সম্পন্ন",
      });

      expect(result.action).toBe("KHUTBA_DELIVERED");
      expect(result.replyText).toContain("১০ পয়েন্ট");
      expect(mockPrisma.profile.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "prof-khutba" },
          data: expect.objectContaining({
            total_points: { increment: 10 },
          }),
        }),
      );
      expect(mockPrisma.pointLedger.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            profileId: "prof-khutba",
            points: 10,
            activityCode: "FRIDAY_KHUTBA",
          }),
        }),
      );
      expect(mockPrisma.activitySubmission.create).toHaveBeenCalled();
    });

    it("should confirm emergency readiness and add to LocalReliefTeam on 'Yes'", async () => {
      const mockProfile = {
        id: "prof-relief",
        name: "আব্দুল করিম",
        mobile: "+8801711223344",
      };

      mockPrisma.emergencyRecipient.findFirst.mockResolvedValue({
        id: "rec-101",
        campaignId: "camp-flood-2026",
        profileId: "prof-relief",
        status: "PENDING",
        campaign: { id: "camp-flood-2026", title: "কুড়িগ্রাম বন্যা ত্রাণ" },
      });
      mockPrisma.localReliefTeam.findUnique.mockResolvedValue(null);

      const result = await replyService.processReply({
        profile: mockProfile,
        channel: NotificationChannel.WHATSAPP,
        text: "REPLY_YES",
      });

      expect(result.action).toBe("EMERGENCY_READY");
      expect(result.replyText).toContain("কুড়িগ্রাম বন্যা ত্রাণ");
      expect(mockPrisma.emergencyRecipient.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "rec-101" },
          data: expect.objectContaining({ status: "YES_READY" }),
        }),
      );
      expect(mockPrisma.localReliefTeam.create).toHaveBeenCalled();
    });

    it("should record decline on 'No'", async () => {
      const mockProfile = { id: "prof-relief-decline" };
      mockPrisma.emergencyRecipient.findFirst.mockResolvedValue({
        id: "rec-102",
        status: "PENDING",
      });

      const result = await replyService.processReply({
        profile: mockProfile,
        channel: NotificationChannel.TELEGRAM,
        text: "REPLY_NO",
      });

      expect(result.action).toBe("EMERGENCY_DECLINED");
      expect(result.replyText).toContain("অপারগতা");
      expect(mockPrisma.emergencyRecipient.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "rec-102" },
          data: expect.objectContaining({ status: "NO_UNABLE" }),
        }),
      );
    });

    it("should handle STOP and START opt commands", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        id: "prof-stop",
        metadata: {},
      });
      const mockProfile = { id: "prof-stop", name: "মাহমুদ" };

      // STOP
      const stopResult = await replyService.processReply({
        profile: mockProfile,
        channel: NotificationChannel.WHATSAPP,
        text: "STOP",
      });
      expect(stopResult.action).toBe("OPT_OUT");
      expect(stopResult.replyText).toContain("অব্যাহতি");

      // START
      const startResult = await replyService.processReply({
        profile: mockProfile,
        channel: NotificationChannel.WHATSAPP,
        text: "চালু",
      });
      expect(startResult.action).toBe("OPT_IN");
      expect(startResult.replyText).toContain("পুনরায় সফলভাবে সক্রিয়");
    });
  });

  describe("6. NotificationWebhookController Endpoints", () => {
    let controller: NotificationWebhookController;
    let identityService: ChatIdentityService;
    let replyService: NotificationReplyService;

    beforeEach(() => {
      identityService = new ChatIdentityService(mockPrisma);
      replyService = new NotificationReplyService(mockPrisma, identityService);
      controller = new NotificationWebhookController(
        identityService,
        replyService,
      );
    });

    it("should respond to Meta challenge verification request", () => {
      const challenge = controller.verifyWhatsAppWebhook(
        "subscribe",
        "", // no token configured in mock mode
        "sample_challenge_code_12345",
      );
      expect(challenge).toBe("sample_challenge_code_12345");
    });

    it("should process inbound WhatsApp interactive button click and dispatch confirmation", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        id: "prof-wa-user",
        name: "হাফেজ তানভীর",
        mobile: "+8801700112233",
        metadata: {},
      });

      const waPayload = {
        entry: [
          {
            changes: [
              {
                value: {
                  messages: [
                    {
                      from: "8801700112233",
                      type: "interactive",
                      interactive: {
                        button_reply: {
                          id: "KHUTBA_DELIVERED",
                          title: "খুতবা সম্পন্ন",
                        },
                      },
                    },
                  ],
                },
              },
            ],
          },
        ],
      };

      const res = await controller.handleWhatsAppMessage(waPayload);
      expect(res.status).toBe("success");
      expect(mockPrisma.profile.update).toHaveBeenCalled();
    });

    it("should process Telegram contact share to link trainee identity", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        id: "prof-tg-user",
        name: "কারী কামরুল",
        mobile: "+8801811223344",
        metadata: {},
      });

      const tgUpdate = {
        message: {
          chat: { id: 554433221 },
          from: { id: 554433221, username: "qari_kamrul" },
          contact: {
            phone_number: "+8801811223344",
          },
        },
      };

      const res = await controller.handleTelegramUpdate(tgUpdate);
      expect(res.ok).toBe(true);
      expect(mockPrisma.profile.update).toHaveBeenCalled();
    });
  });

  describe("7. NotificationService Opt-out Policy & Emergency Bypass", () => {
    let service: NotificationService;

    beforeEach(() => {
      service = new NotificationService(
        mockQueue,
        mockPrisma,
        mockTemplateService,
      );
    });

    it("should skip normal notification if recipient has opted out", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        id: "prof-opted-out",
        metadata: {
          channelPreferences: {
            whatsappOptOut: true,
          },
        },
      });

      const res = await service.send(
        {
          to: "+8801711223344",
          templateId: "WEEKLY_KHUTBA",
          variables: {},
        },
        {
          channel: NotificationChannel.WHATSAPP,
          priority: "normal",
        },
      );

      expect(res.skipped).toBe(true);
      expect(res.optedOut).toBe(true);
      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it("should bypass opt-out if notification priority is emergency", async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        id: "prof-opted-out",
        metadata: {
          channelPreferences: {
            whatsappOptOut: true,
          },
        },
      });

      const res = await service.send(
        {
          to: "+8801711223344",
          templateId: "FLOOD_ALERT",
          variables: {},
        },
        {
          channel: NotificationChannel.WHATSAPP,
          priority: "emergency",
        },
      );

      expect(res.skipped).toBe(false);
      expect(mockQueue.add).toHaveBeenCalled();
    });
  });
});
