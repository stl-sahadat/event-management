// Module: Notification Reply Service
// Purpose: Processes inbound one-tap replies (Yes/No, Khutba delivered) and opt-in/opt-out commands from WhatsApp & Telegram
// Key Features: Emergency relief readiness, broadcast RSVP, weekly khutba points awarding, channel opt preferences.

import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ChatIdentityService } from "./chat-identity.service";
import { NotificationChannel } from "@as-sunnah/shared";

export interface ProcessReplyInput {
  profile: any;
  channel: NotificationChannel;
  text: string;
  actionPayload?: string;
}

export interface ProcessReplyOutput {
  action:
    | "EMERGENCY_READY"
    | "EMERGENCY_DECLINED"
    | "RSVP_ATTENDING"
    | "RSVP_DECLINED"
    | "KHUTBA_DELIVERED"
    | "OPT_OUT"
    | "OPT_IN"
    | "GENERAL_REPLY";
  replyText: string;
  data?: any;
}

@Injectable()
export class NotificationReplyService {
  private readonly logger = new Logger(NotificationReplyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly chatIdentityService: ChatIdentityService,
  ) {}

  /**
   * Main entry point for processing an inbound text or quick-reply action from a mapped profile
   */
  async processReply(input: ProcessReplyInput): Promise<ProcessReplyOutput> {
    const raw = (input.actionPayload || input.text || "").trim();
    const upper = raw.toUpperCase();
    const profile = input.profile;

    // 1. Opt-out commands (STOP, UNSUBSCRIBE, অব্যাহতি, বন্ধ)
    if (
      upper === "STOP" ||
      upper === "STOPALL" ||
      upper === "UNSUBSCRIBE" ||
      upper === "CANCEL" ||
      raw === "অব্যাহতি" ||
      raw === "বন্ধ"
    ) {
      await this.chatIdentityService.updateChannelOptStatus(
        profile.id,
        input.channel as any,
        true,
      );
      return {
        action: "OPT_OUT",
        replyText:
          "আপনি আস্-সুন্নাহ ফাউন্ডেশন নোটিফিকেশন থেকে সফলভাবে অব্যাহতি নিয়েছেন। পুনরায় চালু করতে START বা চালু লিখে পাঠান।",
      };
    }

    // 2. Opt-in commands (START, OPTIN, চালু, যুক্ত)
    if (
      upper === "START" ||
      upper === "OPTIN" ||
      upper === "UNSTOP" ||
      raw === "চালু" ||
      raw === "যুক্ত"
    ) {
      await this.chatIdentityService.updateChannelOptStatus(
        profile.id,
        input.channel as any,
        false,
      );
      return {
        action: "OPT_IN",
        replyText:
          "ধন্যবাদ! আস্-সুন্নাহ ফাউন্ডেশন নোটিফিকেশন পুনরায় সফলভাবে সক্রিয় করা হয়েছে।",
      };
    }

    // 3. Khutba Delivered Actions (KHUTBA_DELIVERED, খুতবা সম্পন্ন, খুতবা দিয়েছি)
    if (
      upper === "KHUTBA_DELIVERED" ||
      upper.includes("KHUTBA") ||
      raw.includes("খুতবা সম্পন্ন") ||
      raw.includes("খুতবা দিয়েছি") ||
      raw.includes("খুতবা দিয়েছি")
    ) {
      return await this.handleKhutbaDelivered(profile);
    }

    // 4. Affirmative / Yes Actions (YES, হ্যাঁ, REPLY_YES, READY, প্রস্তুত)
    if (
      upper === "YES" ||
      upper === "REPLY_YES" ||
      upper === "READY" ||
      upper === "AGREE" ||
      raw === "হ্যাঁ" ||
      raw.includes("হ্যাঁ") ||
      raw.includes("প্রস্তুত")
    ) {
      return await this.handleAffirmative(profile);
    }

    // 5. Negative / No Actions (NO, না, REPLY_NO, DECLINE, অপারগ)
    if (
      upper === "NO" ||
      upper === "REPLY_NO" ||
      upper === "DECLINE" ||
      raw === "না" ||
      raw.includes("না") ||
      raw.includes("অপারগ")
    ) {
      return await this.handleNegative(profile);
    }

    // Default polite response
    return {
      action: "GENERAL_REPLY",
      replyText: `আস-সালামু আলাইকুম ${profile.name || ""}! আস্-সুন্নাহ ফাউন্ডেশনের সাথে যোগাযোগের জন্য ধন্যবাদ। বিস্তারিত জানার জন্য ট্রেইনি পোর্টালে ভিজিট করুন।`,
    };
  }

  /**
   * Handles weekly J-1 Friday Khutba delivery confirmation
   */
  private async handleKhutbaDelivered(
    profile: any,
  ): Promise<ProcessReplyOutput> {
    const pointsAwarded = 10;
    const bnPoints = "১০";
    const now = new Date();

    // 1. Update Profile last activity
    await this.prisma.profile.update({
      where: { id: profile.id },
      data: {
        last_activity_at: now,
        total_points: { increment: pointsAwarded },
      },
    });

    // 2. Record immutable PointLedger entry
    const newBalance = (profile.total_points || 0) + pointsAwarded;
    await this.prisma.pointLedger.create({
      data: {
        profileId: profile.id,
        points: pointsAwarded,
        balanceAfter: newBalance,
        reason:
          "Friday Jumu'ah Khutba delivered (verified via one-tap chat reply)",
        activityCode: "FRIDAY_KHUTBA",
        createdBy: "SYSTEM",
      },
    });

    // 3. Create ActivitySubmission record for reporting
    const submission = await this.prisma.activitySubmission.create({
      data: {
        profileId: profile.id,
        type: "KHUTBA",
        activityCode: "FRIDAY_KHUTBA",
        title: "জুমার খুতবা সম্পন্ন",
        description:
          "ওয়ান-ট্যাপ রিপ্লাই এর মাধ্যমে জুমার খুতবা প্রদানের তথ্য রেকর্ড করা হয়েছে।",
        status: "APPROVED",
        pointsAwarded: pointsAwarded,
        source: "CHAT_ONE_TAP",
        reviewedAt: now,
      },
    });

    this.logger.log(
      `Recorded Friday Khutba for ${profile.name} (${profile.id}). Awarded +${pointsAwarded} points.`,
    );

    return {
      action: "KHUTBA_DELIVERED",
      replyText: `আলহামদুলিল্লাহ! আপনার আজকের জুমার খুতবা সম্পন্ন হওয়ার তথ্য সফলভাবে রেকর্ড করা হয়েছে এবং আপনার অ্যাকাউন্টে ${bnPoints} পয়েন্ট যুক্ত হয়েছে। আস্-সুন্নাহ ফাউন্ডেশনের সাথে থাকার জন্য ধন্যবাদ।`,
      data: { submissionId: submission.id, pointsAwarded },
    };
  }

  /**
   * Handles affirmative response ("Yes" / "হ্যাঁ")
   */
  private async handleAffirmative(profile: any): Promise<ProcessReplyOutput> {
    // 1. Check if there is an active emergency campaign where profile is a recipient
    const emergencyRecipient = await this.prisma.emergencyRecipient.findFirst({
      where: {
        profileId: profile.id,
        status: "PENDING",
        campaign: {
          status: "ACTIVE",
        },
      },
      include: {
        campaign: true,
      },
    });

    if (emergencyRecipient) {
      // Mark as YES_READY
      await this.prisma.emergencyRecipient.update({
        where: { id: emergencyRecipient.id },
        data: {
          status: "YES_READY",
          respondedAt: new Date(),
        },
      });

      // Ensure added to LocalReliefTeam
      const existingTeamMember = await this.prisma.localReliefTeam.findUnique({
        where: { recipientId: emergencyRecipient.id },
      });

      if (!existingTeamMember) {
        await this.prisma.localReliefTeam.create({
          data: {
            campaignId: emergencyRecipient.campaignId,
            recipientId: emergencyRecipient.id,
            profileId: profile.id,
            name: profile.name || "স্বেচ্ছাসেবক",
            mobile: profile.mobile,
            isAvailable: true,
            joinedAt: new Date(),
          },
        });
      }

      const campaignTitle = emergencyRecipient.campaign?.title || "জরুরি ত্রাণ";
      return {
        action: "EMERGENCY_READY",
        replyText: `জাযাকাল্লাহু খাইরান! '${campaignTitle}' ত্রাণ ও উদ্ধার কার্যক্রমে আপনার সম্মতি রেকর্ড করা হয়েছে। স্থানীয় টিম লিডার দ্রুত আপনার সাথে যোগাযোগ করবেন।`,
      };
    }

    // 2. Check if there is an active broadcast RSVP request
    const broadcastRecipient = await this.prisma.broadcastRecipient.findFirst({
      where: {
        profileId: profile.id,
        rsvpStatus: null,
      },
    });

    if (broadcastRecipient) {
      await this.prisma.broadcastRecipient.update({
        where: { id: broadcastRecipient.id },
        data: {
          rsvpStatus: "ACCEPTED",
          rsvpAt: new Date(),
        },
      });

      return {
        action: "RSVP_ATTENDING",
        replyText:
          "ধন্যবাদ! আস্-সুন্নাহ ফাউন্ডেশন বিশেষ প্রোগ্রামে আপনার উপস্থিতি নিশ্চিত করা হয়েছে।",
      };
    }

    return {
      action: "GENERAL_REPLY",
      replyText: `ধন্যবাদ ${profile.name || ""}! আপনার সম্মতি রেকর্ড করা হয়েছে।`,
    };
  }

  /**
   * Handles negative response ("No" / "না")
   */
  private async handleNegative(profile: any): Promise<ProcessReplyOutput> {
    // 1. Check active emergency campaign
    const emergencyRecipient = await this.prisma.emergencyRecipient.findFirst({
      where: {
        profileId: profile.id,
        status: "PENDING",
      },
    });

    if (emergencyRecipient) {
      await this.prisma.emergencyRecipient.update({
        where: { id: emergencyRecipient.id },
        data: {
          status: "NO_UNABLE",
          respondedAt: new Date(),
        },
      });

      return {
        action: "EMERGENCY_DECLINED",
        replyText:
          "আপনার বার্তাটি গ্রহণ করা হয়েছে। অপারগতার বিষয়টি আমরা রেকর্ড করেছি। পরবর্তী উদ্যোগে পাশে পাবেন বলে আশা করি।",
      };
    }

    // 2. Check broadcast RSVP
    const broadcastRecipient = await this.prisma.broadcastRecipient.findFirst({
      where: {
        profileId: profile.id,
        rsvpStatus: null,
      },
    });

    if (broadcastRecipient) {
      await this.prisma.broadcastRecipient.update({
        where: { id: broadcastRecipient.id },
        data: {
          rsvpStatus: "DECLINED",
          rsvpAt: new Date(),
        },
      });

      return {
        action: "RSVP_DECLINED",
        replyText:
          "আপনার উত্তরটি রেকর্ড করা হয়েছে। পরবর্তী প্রোগ্রামে আপনার অংশগ্রহণ কামনা করছি।",
      };
    }

    return {
      action: "GENERAL_REPLY",
      replyText: "আপনার বার্তাটি গ্রহণ করা হয়েছে। ধন্যবাদ।",
    };
  }
}
