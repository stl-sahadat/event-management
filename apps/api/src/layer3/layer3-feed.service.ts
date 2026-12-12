// Layer 3 Live Feed Service
// Handles real-time Server-Sent Events (SSE) broadcasting, feed item hiding, and moderation cancellation

import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  OnModuleInit,
  OnModuleDestroy,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PointsService } from "../points/points.service";
import { ActivitySubmissionService } from "../activity/activity-submission.service";
import { DomainEventsService } from "../common/events/domain-events.service";
import { FeedItemEvent, FeedHistoryQueryDto } from "./dto/layer3.dto";
import { Subject, Observable } from "rxjs";

export interface FeedStreamMessage {
  data: any;
  type?: string;
  id?: string;
}

@Injectable()
export class Layer3FeedService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Layer3FeedService.name);
  private readonly feedSubject = new Subject<FeedStreamMessage>();
  private unsubscribeActivitySubmitted?: () => void;

  constructor(
    private readonly prisma: PrismaService,
    private readonly pointsService: PointsService,
    private readonly activitySubmissionService: ActivitySubmissionService,
    @Optional() private readonly domainEvents?: DomainEventsService,
  ) {}

  onModuleInit(): void {
    if (this.domainEvents) {
      this.unsubscribeActivitySubmitted = this.domainEvents.onActivitySubmitted(
        (payload) => {
          this.broadcastSubmission(payload);
        },
      );
    }
  }

  onModuleDestroy(): void {
    this.unsubscribeActivitySubmitted?.();
  }

  /**
   * Convert number or string digits to Bengali digits
   */
  private toBengaliNumerals(n: number | string): string {
    const bengaliDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
    return String(n).replace(/\d/g, (d) => bengaliDigits[Number(d)]);
  }

  /**
   * Generate human-readable headline in Bengali
   * Example: "কুমিল্লার মাওলানা আব্দুর রহমান আজ পরিচ্ছন্নতা অভিযান সম্পন্ন করেছেন; বর্তমান পয়েন্ট ৮০"
   */
  private generateHeadlineBn(
    traineeName: string,
    district: string,
    activityNameBn: string,
    currentPoints: number,
  ): string {
    const pointsBn = this.toBengaliNumerals(currentPoints);
    const districtFormatted = district ? `${district}-এর ` : "";
    return `${districtFormatted}${traineeName} আজ ${activityNameBn} সম্পন্ন করেছেন; বর্তমান পয়েন্ট ${pointsBn}`;
  }

  /**
   * Get SSE Observable stream for connected admin clients
   */
  getFeedStream(): Observable<FeedStreamMessage> {
    return this.feedSubject.asObservable();
  }

  /**
   * Broadcast a newly created/approved activity submission to the live stream
   */
  broadcastSubmission(
    payload: Omit<FeedItemEvent, "headlineBn"> & { headlineBn?: string },
  ): FeedItemEvent {
    const headlineBn =
      payload.headlineBn ||
      this.generateHeadlineBn(
        payload.traineeName,
        payload.district,
        payload.activityNameBn,
        payload.currentPoints,
      );

    const fullEvent: FeedItemEvent = {
      ...payload,
      headlineBn,
    };

    this.feedSubject.next({
      type: "activity_submission",
      id: fullEvent.id,
      data: fullEvent,
    });

    this.logger.log(
      `Broadcasted live feed submission ${fullEvent.id} for ${fullEvent.traineeName} (${fullEvent.district})`,
    );

    return fullEvent;
  }

  /**
   * Admin hide/unhide item from the live feed
   */
  async hideFeedItem(id: string, hidden: boolean) {
    const updated = await this.prisma.activitySubmission.update({
      where: { id },
      data: { feedHidden: hidden },
    });

    this.feedSubject.next({
      type: hidden ? "item_hidden" : "item_unhidden",
      data: { id, feedHidden: hidden },
    });

    this.logger.log(`Live feed item ${id} hidden state updated to: ${hidden}`);
    return updated;
  }

  /**
   * Admin cancel item from the live feed:
   * Reverses points and broadcasts cancellation event to remove or mark item in feed
   */
  async cancelFeedItem(id: string, reason: string, adminId: string) {
    const result = await this.activitySubmissionService.cancelSubmission(
      id,
      adminId,
      {
        reason,
        notifyTrainee: false,
      },
    );

    this.feedSubject.next({
      type: "item_cancelled",
      data: { id, status: "CANCELLED", rejectionReason: reason },
    });

    this.logger.log(`Live feed item ${id} cancelled by admin ${adminId}`);
    return result;
  }

  /**
   * Get initial recent non-hidden submissions for dashboard hydration
   */
  async getRecentHistory(query: FeedHistoryQueryDto): Promise<FeedItemEvent[]> {
    const limit = Number(query.limit) > 0 ? Number(query.limit) : 30;
    const offset = Number(query.offset) >= 0 ? Number(query.offset) : 0;

    const submissions = await this.prisma.activitySubmission.findMany({
      where: {
        feedHidden: false,
        status: { in: ["APPROVED", "PENDING", "NEEDS_REVIEW"] },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
      include: {
        profile: {
          select: {
            id: true,
            name: true,
            category: true,
            total_points: true,
            district: { select: { name: true, nameBn: true } },
            division: { select: { name: true, nameBn: true } },
          },
        },
      },
    });

    return submissions.map((sub: any) => {
      const traineeName = sub.profile?.name || "অজ্ঞাত সদস্য";
      const district =
        sub.profile?.district?.nameBn ||
        sub.profile?.district?.name ||
        "বাংলাদেশ";
      const division =
        sub.profile?.division?.nameBn ||
        sub.profile?.division?.name ||
        "সাধারণ";
      const category = sub.profile?.category || "ইমাম";
      const activityNameBn = sub.title || sub.activityCode || "কার্যক্রম";
      const currentPoints = sub.profile?.total_points || sub.pointsAwarded || 0;

      return {
        id: sub.id,
        profileId: sub.profileId,
        traineeName,
        photoUrl: sub.photoUrl,
        district,
        division,
        category,
        activityCode: sub.activityCode || sub.type,
        activityNameBn,
        activityNameEn: sub.type,
        pointsAwarded: sub.pointsAwarded || 0,
        currentPoints,
        headlineBn: this.generateHeadlineBn(
          traineeName,
          district,
          activityNameBn,
          currentPoints,
        ),
        createdAt: sub.createdAt.toISOString(),
        status: sub.status,
        feedHidden: sub.feedHidden,
      };
    });
  }
}
