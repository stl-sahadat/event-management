// Module: Notification Webhook Controller
// Purpose: Inbound webhook receiver for Meta WhatsApp Cloud API and Telegram Bot updates
// Key Features: Meta challenge verification, signature validation, verified contact linking,
//               one-tap replies (Yes/No, Khutba delivered), and automated response dispatch.

import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Headers,
  HttpCode,
  HttpStatus,
  ForbiddenException,
  Logger,
} from "@nestjs/common";
import { Roles } from "../auth/roles.decorator";
import { WhatsAppBusinessAdapter } from "./adapters/whatsapp-business.adapter";
import { TelegramBotAdapter } from "./adapters/telegram-bot.adapter";
import { ChatIdentityService } from "./chat-identity.service";
import { NotificationReplyService } from "./notification-reply.service";
import { NotificationChannel } from "@as-sunnah/shared";

@Controller("notification/webhook")
export class NotificationWebhookController {
  private readonly logger = new Logger(NotificationWebhookController.name);
  private readonly waAdapter = new WhatsAppBusinessAdapter();
  private readonly tgAdapter = new TelegramBotAdapter();

  constructor(
    private readonly chatIdentityService: ChatIdentityService,
    private readonly notificationReplyService: NotificationReplyService,
  ) {}

  /**
   * Meta WhatsApp Webhook Verification Challenge (GET)
   */
  @Get("whatsapp")
  @Roles("public")
  verifyWhatsAppWebhook(
    @Query("hub.mode") mode?: string,
    @Query("hub.verify_token") verifyToken?: string,
    @Query("hub.challenge") challenge?: string,
  ): string {
    const configuredToken = this.waAdapter.getVerifyToken();

    if (
      mode === "subscribe" &&
      (verifyToken === configuredToken || !configuredToken)
    ) {
      this.logger.log("Meta WhatsApp webhook challenge successfully verified");
      return challenge || "";
    }

    this.logger.warn(
      `WhatsApp challenge verification failed. Received token: ${verifyToken}, expected: ${configuredToken}`,
    );
    throw new ForbiddenException("Invalid verification token");
  }

  /**
   * Meta WhatsApp Inbound Messages and Statuses (POST)
   */
  @Post("whatsapp")
  @HttpCode(HttpStatus.OK)
  @Roles("public")
  async handleWhatsAppMessage(
    @Body() body: any,
    @Headers("x-hub-signature-256") signature?: string,
  ) {
    // 1. Signature check if secret is configured
    const rawBody = JSON.stringify(body || {});
    if (!this.waAdapter.verifyWebhookSignature(rawBody, signature)) {
      this.logger.warn("WhatsApp webhook signature verification failed");
      throw new ForbiddenException("Invalid webhook signature");
    }

    // 2. Parse entries and messages
    const entries = body?.entry || [];
    for (const entry of entries) {
      const changes = entry?.changes || [];
      for (const change of changes) {
        const messages = change?.value?.messages || [];
        for (const msg of messages) {
          const from = msg.from; // e.g. "88017XXXXXXXX"
          let text = "";
          let actionPayload = "";

          if (msg.type === "text") {
            text = msg.text?.body || "";
          } else if (msg.type === "interactive") {
            const btnReply = msg.interactive?.button_reply;
            text = btnReply?.title || "";
            actionPayload = btnReply?.id || "";
          } else if (msg.type === "button") {
            text = msg.button?.text || "";
            actionPayload = msg.button?.payload || "";
          }

          if (!from || (!text && !actionPayload)) continue;

          // 3. Resolve Profile via verified phone number
          const profile =
            await this.chatIdentityService.findProfileByWhatsApp(from);
          if (!profile) {
            this.logger.log(
              `WhatsApp message from unregistered phone: ${from}`,
            );
            continue;
          }

          // 4. Process Reply
          const result = await this.notificationReplyService.processReply({
            profile,
            channel: NotificationChannel.WHATSAPP,
            text,
            actionPayload,
          });

          // 5. Send automated confirmation back to trainee
          if (result?.replyText) {
            await this.waAdapter.send({
              to: from,
              templateId: "REPLY_CONFIRMATION",
              variables: { body: result.replyText },
              content: result.replyText,
            });
          }
        }
      }
    }

    return { status: "success" };
  }

  /**
   * Telegram Bot Inbound Updates (POST)
   */
  @Post("telegram")
  @HttpCode(HttpStatus.OK)
  @Roles("public")
  async handleTelegramUpdate(
    @Body() update: any,
    @Headers("x-telegram-bot-api-secret-token") secretToken?: string,
  ) {
    // 1. Verify Secret Token
    if (!this.tgAdapter.verifyWebhookSecret(secretToken)) {
      this.logger.warn("Telegram webhook secret token verification failed");
      throw new ForbiddenException("Invalid secret token");
    }

    // 2. Handle Contact Verification (linking phone number to Profile)
    if (update?.message?.contact) {
      const contact = update.message.contact;
      const chatId = update.message.chat.id;
      const phone = contact.phone_number;

      const linkResult =
        await this.chatIdentityService.linkTelegramWithVerifiedMobile(
          chatId,
          phone,
          update.message.from,
        );

      let reply = "";
      if (linkResult.success) {
        reply = `আস-সালামু আলাইকুম ${linkResult.profile?.name || ""}! আপনার টেলিগ্রাম আস্-সুন্নাহ ফাউন্ডেশন প্রোফাইলের সাথে সফলভাবে সংযুক্ত হয়েছে। এখন থেকে আপনি নোটিফিকেশন পাবেন এবং ওয়ান-ট্যাপে উত্তর দিতে পারবেন।`;
      } else {
        reply =
          "দুঃখিত, এই মোবাইল নম্বরটি আস্-সুন্নাহ ফাউন্ডেশনের ট্রেইনি তালিকায় পাওয়া যায়নি। অনুগ্রহ করে নিবন্ধিত নম্বর থেকে চেষ্টা করুন।";
      }

      await this.tgAdapter.send({
        to: String(chatId),
        templateId: "TG_LINK_CONFIRMATION",
        variables: { body: reply },
        content: reply,
      });

      return { ok: true };
    }

    // 3. Handle Callback Query (Inline Button clicks)
    if (update?.callback_query) {
      const cb = update.callback_query;
      const chatId = cb.message?.chat?.id;
      const actionPayload = cb.data;

      const profile =
        await this.chatIdentityService.findProfileByTelegramChatId(chatId);
      if (!profile) {
        await this.tgAdapter.send({
          to: String(chatId),
          templateId: "TG_UNLINKED",
          variables: {
            body: "আপনার টেলিগ্রাম প্রোফাইল এখনও সংযুক্ত করা হয়নি। অনুগ্রহ করে আপনার মোবাইল নম্বর শেয়ার করুন।",
          },
          content:
            "আপনার টেলিগ্রাম প্রোফাইল এখনও সংযুক্ত করা হয়নি। অনুগ্রহ করে আপনার মোবাইল নম্বর শেয়ার করুন।",
        });
        return { ok: true };
      }

      const result = await this.notificationReplyService.processReply({
        profile,
        channel: NotificationChannel.TELEGRAM,
        text: actionPayload,
        actionPayload,
      });

      if (result?.replyText) {
        await this.tgAdapter.send({
          to: String(chatId),
          templateId: "TG_REPLY_CONFIRMATION",
          variables: { body: result.replyText },
          content: result.replyText,
        });
      }

      return { ok: true };
    }

    // 4. Handle Text Messages
    if (update?.message?.text) {
      const text = update.message.text.trim();
      const chatId = update.message.chat.id;

      const profile =
        await this.chatIdentityService.findProfileByTelegramChatId(chatId);
      if (!profile) {
        // Prompt for contact linkage
        const prompt =
          "আস-সালামু আলাইকুম! আস্-সুন্নাহ ফাউন্ডেশন নোটিফিকেশন বোটে স্বাগতম। আপনার প্রোফাইল সংযুক্ত করতে অনুগ্রহ করে 'Send Contact' বোতামে ক্লিক করে আপনার মোবাইল নম্বর শেয়ার করুন।";
        await this.tgAdapter.send({
          to: String(chatId),
          templateId: "TG_GREETING",
          variables: { body: prompt },
          content: prompt,
        });
        return { ok: true };
      }

      const result = await this.notificationReplyService.processReply({
        profile,
        channel: NotificationChannel.TELEGRAM,
        text,
      });

      if (result?.replyText) {
        await this.tgAdapter.send({
          to: String(chatId),
          templateId: "TG_REPLY_CONFIRMATION",
          variables: { body: result.replyText },
          content: result.replyText,
        });
      }
    }

    return { ok: true };
  }
}
