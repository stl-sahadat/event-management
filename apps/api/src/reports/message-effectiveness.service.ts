// Module: Message Effectiveness Service
// Purpose: Analyzes notification delivery and engagement data to identify optimal send times (hourly and daily) in Asia/Dhaka time
// Key Features: 24-hour heatmaps, Day-of-Week engagement curves, CTR calculations, channel comparison, and peak window recommendations

import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface HourlyMetric {
  hour: number;
  timeWindowLabel: string;
  totalSent: number;
  totalDelivered: number;
  totalClicked: number;
  deliveryRatePercentage: number;
  clickRatePercentage: number;
  score: number;
}

export interface DailyMetric {
  dayOfWeek: number;
  dayNameBn: string;
  totalSent: number;
  totalDelivered: number;
  totalClicked: number;
  deliveryRatePercentage: number;
  clickRatePercentage: number;
}

export interface PeakSendWindow {
  rank: number;
  windowLabel: string;
  recommendedDescription: string;
  clickRatePercentage: number;
  deliveryRatePercentage: number;
}

export interface MessageEffectivenessReport {
  totalMessagesAnalyzed: number;
  overallDeliveryRatePercentage: number;
  overallClickRatePercentage: number;
  recommendedWindows: PeakSendWindow[];
  hourlyDistribution: HourlyMetric[];
  dailyDistribution: DailyMetric[];
  channelComparison: {
    channel: string;
    totalSent: number;
    deliveryRatePercentage: number;
    clickRatePercentage: number;
  }[];
}

@Injectable()
export class MessageEffectivenessService {
  private readonly logger = new Logger(MessageEffectivenessService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Helper to convert UTC timestamp to Asia/Dhaka (UTC+6)
   */
  private toDhakaTime(date: Date): { hour: number; dayOfWeek: number } {
    const dhakaMs = date.getTime() + 6 * 60 * 60 * 1000;
    const dhakaDate = new Date(dhakaMs);
    return {
      hour: dhakaDate.getUTCHours(),
      dayOfWeek: dhakaDate.getUTCDay(),
    };
  }

  /**
   * Format Bengali hour string
   */
  private formatHourWindow(hour: number): string {
    const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
    const toBn = (n: number) =>
      String(n)
        .padStart(2, "0")
        .split("")
        .map((d) => bnDigits[Number(d)] ?? d)
        .join("");

    const nextHour = (hour + 1) % 24;
    return `${toBn(hour)}:০০ - ${toBn(nextHour)}:০০`;
  }

  /**
   * Evaluates historical notification delivery & click engagement
   */
  async getMessageEffectiveness(): Promise<MessageEffectivenessReport> {
    // 1. Fetch execution logs with sentAt and clickedAt
    const logs = await this.prisma.automationExecutionLog.findMany({
      select: {
        id: true,
        channel: true,
        status: true,
        sentAt: true,
        clickedAt: true,
        createdAt: true,
      },
      take: 2000,
      orderBy: { createdAt: "desc" },
    });

    const hourlyMap = new Map<
      number,
      { sent: number; delivered: number; clicked: number }
    >();
    for (let h = 0; h < 24; h++) {
      hourlyMap.set(h, { sent: 0, delivered: 0, clicked: 0 });
    }

    const dayNamesBn = [
      "রবিবার",
      "সোমবার",
      "মঙ্গলবার",
      "বুধবার",
      "বৃহস্পতিবার",
      "শুক্রবার",
      "শনিবার",
    ];

    const dailyMap = new Map<
      number,
      { sent: number; delivered: number; clicked: number }
    >();
    for (let d = 0; d < 7; d++) {
      dailyMap.set(d, { sent: 0, delivered: 0, clicked: 0 });
    }

    const channelMap = new Map<
      string,
      { sent: number; delivered: number; clicked: number }
    >();

    let totalSent = 0;
    let totalDelivered = 0;
    let totalClicked = 0;

    for (const log of logs) {
      const sendTime = log.sentAt || log.createdAt;
      const { hour, dayOfWeek } = this.toDhakaTime(new Date(sendTime));

      totalSent++;

      const statusStr = String(log.status);
      const isDelivered =
        statusStr === "SENT" ||
        statusStr === "DELIVERED" ||
        statusStr === "SUCCESS" ||
        Boolean(log.clickedAt);
      const isClicked = Boolean(log.clickedAt);

      if (isDelivered) totalDelivered++;
      if (isClicked) totalClicked++;

      // Hourly
      const hStat = hourlyMap.get(hour)!;
      hStat.sent++;
      if (isDelivered) hStat.delivered++;
      if (isClicked) hStat.clicked++;

      // Daily
      const dStat = dailyMap.get(dayOfWeek)!;
      dStat.sent++;
      if (isDelivered) dStat.delivered++;
      if (isClicked) dStat.clicked++;

      // Channel
      const ch = (log.channel || "SMS").toUpperCase();
      if (!channelMap.has(ch)) {
        channelMap.set(ch, { sent: 0, delivered: 0, clicked: 0 });
      }
      const chStat = channelMap.get(ch)!;
      chStat.sent++;
      if (isDelivered) chStat.delivered++;
      if (isClicked) chStat.clicked++;
    }

    // Transform Hourly Distribution
    const hourlyDistribution: HourlyMetric[] = [];
    for (let h = 0; h < 24; h++) {
      const stat = hourlyMap.get(h)!;
      const deliveryRate =
        stat.sent > 0
          ? Math.round((stat.delivered / stat.sent) * 1000) / 10
          : 0;
      const clickRate =
        stat.delivered > 0
          ? Math.round((stat.clicked / stat.delivered) * 1000) / 10
          : 0;

      // Score combines CTR (weight 70%) and Delivery rate (weight 30%)
      const score =
        Math.round((clickRate * 0.7 + deliveryRate * 0.3) * 10) / 10;

      hourlyDistribution.push({
        hour: h,
        timeWindowLabel: this.formatHourWindow(h),
        totalSent: stat.sent,
        totalDelivered: stat.delivered,
        totalClicked: stat.clicked,
        deliveryRatePercentage: deliveryRate,
        clickRatePercentage: clickRate,
        score,
      });
    }

    // Transform Daily Distribution
    const dailyDistribution: DailyMetric[] = [];
    for (let d = 0; d < 7; d++) {
      const stat = dailyMap.get(d)!;
      const deliveryRate =
        stat.sent > 0
          ? Math.round((stat.delivered / stat.sent) * 1000) / 10
          : 0;
      const clickRate =
        stat.delivered > 0
          ? Math.round((stat.clicked / stat.delivered) * 1000) / 10
          : 0;

      dailyDistribution.push({
        dayOfWeek: d,
        dayNameBn: dayNamesBn[d],
        totalSent: stat.sent,
        totalDelivered: stat.delivered,
        totalClicked: stat.clicked,
        deliveryRatePercentage: deliveryRate,
        clickRatePercentage: clickRate,
      });
    }

    // Peak Recommended Windows (Sorted by score, filter windows with messages)
    const sortedHours = [...hourlyDistribution]
      .filter((h) => h.totalSent > 0)
      .sort((a, b) => b.score - a.score);

    const descriptions = [
      "সর্বোচ্চ রেসপন্স রেট (সকাল / ফজর পরবর্তী সময়)",
      "মধ্যাহ্ন রেসপন্স উইন্ডো (যোহর পরবর্তী অবসর)",
      "সান্ধ্যকালীন এনগেজমেন্ট উইন্ডো (মাগরিব-এশা পরবর্তী)",
    ];

    const candidates = [
      ...sortedHours,
      ...hourlyDistribution.filter(
        (h) => !sortedHours.some((sh) => sh.hour === h.hour),
      ),
    ].slice(0, 3);

    const recommendedWindows: PeakSendWindow[] = candidates.map((h, idx) => ({
      rank: idx + 1,
      windowLabel: h.timeWindowLabel,
      recommendedDescription: descriptions[idx] || "উচ্চ এনগেজমেন্ট সময়সীমা",
      clickRatePercentage: h.clickRatePercentage,
      deliveryRatePercentage: h.deliveryRatePercentage,
    }));

    // Channel Comparison
    const channelComparison = Array.from(channelMap.entries()).map(
      ([ch, s]) => ({
        channel: ch,
        totalSent: s.sent,
        deliveryRatePercentage:
          s.sent > 0 ? Math.round((s.delivered / s.sent) * 1000) / 10 : 0,
        clickRatePercentage:
          s.delivered > 0
            ? Math.round((s.clicked / s.delivered) * 1000) / 10
            : 0,
      }),
    );

    const overallDelivery =
      totalSent > 0 ? Math.round((totalDelivered / totalSent) * 1000) / 10 : 0;
    const overallClick =
      totalDelivered > 0
        ? Math.round((totalClicked / totalDelivered) * 1000) / 10
        : 0;

    return {
      totalMessagesAnalyzed: totalSent,
      overallDeliveryRatePercentage: overallDelivery,
      overallClickRatePercentage: overallClick,
      recommendedWindows,
      hourlyDistribution,
      dailyDistribution,
      channelComparison,
    };
  }
}
