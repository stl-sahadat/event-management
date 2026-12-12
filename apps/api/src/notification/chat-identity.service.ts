// Module: Chat Identity Service
// Purpose: Maps inbound WhatsApp and Telegram chat identities to Foundation profiles via verified mobile numbers
// Key Features: Canonical E.164 normalization, Telegram contact verification, opt-in/opt-out preference management, audit logging.

import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { normalizeMobile, NotificationChannel } from "@as-sunnah/shared";

export interface LinkTelegramResult {
  success: boolean;
  profile?: any;
  reason?: "PROFILE_NOT_FOUND" | "INVALID_MOBILE" | "ALREADY_LINKED";
}

@Injectable()
export class ChatIdentityService {
  private readonly logger = new Logger(ChatIdentityService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves a Foundation Profile by mobile number
   */
  async findProfileByMobile(rawMobile: string) {
    try {
      const canonical = normalizeMobile(rawMobile);
      return await this.prisma.profile.findUnique({
        where: { mobile: canonical },
      });
    } catch {
      return null;
    }
  }

  /**
   * Resolves a Foundation Profile from an incoming WhatsApp phone number
   */
  async findProfileByWhatsApp(waPhone: string) {
    const formatted = waPhone.startsWith("+") ? waPhone : `+${waPhone}`;
    const profile = await this.findProfileByMobile(formatted);

    if (profile) {
      // Lazily record verified WhatsApp identity if not already present
      const meta = (profile.metadata as Record<string, any>) || {};
      if (meta.whatsappPhone !== waPhone) {
        await this.prisma.profile.update({
          where: { id: profile.id },
          data: {
            metadata: {
              ...meta,
              whatsappPhone: waPhone,
              lastWhatsAppInteractionAt: new Date().toISOString(),
            },
          },
        });
      }
    }

    return profile;
  }

  /**
   * Links a verified Telegram user to their Foundation Profile using shared verified contact
   */
  async linkTelegramWithVerifiedMobile(
    chatId: string | number,
    phone: string,
    tgUser?: { username?: string; first_name?: string; id?: number },
  ): Promise<LinkTelegramResult> {
    const canonical = normalizeMobile(phone);
    if (!canonical) {
      return { success: false, reason: "INVALID_MOBILE" };
    }

    const profile = await this.prisma.profile.findUnique({
      where: { mobile: canonical },
    });

    if (!profile) {
      this.logger.warn(
        `Telegram link attempt failed: mobile ${canonical} not registered in Foundation database`,
      );
      return { success: false, reason: "PROFILE_NOT_FOUND" };
    }

    const meta = (profile.metadata as Record<string, any>) || {};
    const updatedMeta = {
      ...meta,
      telegramChatId: String(chatId),
      telegramUsername: tgUser?.username || meta.telegramUsername,
      telegramLinkedAt: new Date().toISOString(),
    };

    const updatedProfile = await this.prisma.profile.update({
      where: { id: profile.id },
      data: { metadata: updatedMeta },
    });

    this.logger.log(
      `Linked Telegram chat ${chatId} to profile ${profile.id} (${profile.name})`,
    );

    return { success: true, profile: updatedProfile };
  }

  /**
   * Resolves a Foundation Profile by Telegram Chat ID
   */
  async findProfileByTelegramChatId(chatId: string | number) {
    const stringChatId = String(chatId);
    return await this.prisma.profile.findFirst({
      where: {
        metadata: {
          path: ["telegramChatId"],
          equals: stringChatId,
        },
      },
    });
  }

  /**
   * Updates channel opt-in / opt-out preferences
   */
  async updateChannelOptStatus(
    profileId: string,
    channel: "WHATSAPP" | "TELEGRAM" | "SMS",
    optedOut: boolean,
  ) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
    });
    if (!profile) return null;

    const meta = (profile.metadata as Record<string, any>) || {};
    const channelKey = `${channel.toLowerCase()}OptOut`;
    const prefs = meta.channelPreferences || {};

    const updatedProfile = await this.prisma.profile.update({
      where: { id: profileId },
      data: {
        metadata: {
          ...meta,
          channelPreferences: {
            ...prefs,
            [channelKey]: optedOut,
            [`${channelKey}UpdatedAt`]: new Date().toISOString(),
          },
        },
      },
    });

    return updatedProfile;
  }

  /**
   * Checks whether a profile has opted out of a specific notification channel
   */
  isOptedOut(profile: any, channel: NotificationChannel): boolean {
    if (!profile?.metadata?.channelPreferences) return false;
    const channelKey = `${channel.toLowerCase()}OptOut`;
    return Boolean(profile.metadata.channelPreferences[channelKey]);
  }
}
