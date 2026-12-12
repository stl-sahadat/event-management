// Module: Events Management
// Purpose: Business logic for event-level analytics, data exports, inquiries, and notes
// Key Features: Aggregate queries, demographic distribution, timeline metrics, and audit logging

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ExportService } from './export.service';
import { AuditService } from '../audit/audit.service';

export interface EventAnalyticsDto {
  eventId: string;
  eventTitle: string;
  totalSeats: number;
  seatsFilled: number;
  occupancyPercentage: number;
  totalApplications: number;
  applicationsTimeline: { date: string; count: number }[];
  districtDistribution: { district: string; count: number }[];
  categoryDistribution: { category: string; count: number }[];
  screeningResults: {
    eligible: number;
    waitlist: number;
    notEligible: number;
    pending: number;
  };
  messagesDelivery: {
    total: number;
    sent: number;
    delivered: number;
    failed: number;
  };
}

@Injectable()
export class EventsManagementService {
  constructor(
    private prisma: PrismaService,
    private exportService: ExportService,
    private auditService: AuditService,
  ) {}

  async getAnalytics(eventId: string): Promise<EventAnalyticsDto> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        albums: true,
      },
    });

    if (!event) {
      throw new NotFoundException(`Event with ID ${eventId} not found`);
    }

    // 1. Fetch form definition and all submissions
    const formDef = await this.prisma.formDefinition.findUnique({
      where: { eventId },
      include: {
        versions: {
          include: {
            submissions: {
              include: {
                profile: {
                  include: {
                    district: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const allSubmissions = formDef
      ? formDef.versions.flatMap((v) => v.submissions)
      : [];

    const totalApplications = allSubmissions.length;

    // 2. Timeline Aggregation (Daily)
    const timelineMap = new Map<string, number>();
    for (const sub of allSubmissions) {
      const dateKey = sub.createdAt.toISOString().split('T')[0];
      timelineMap.set(dateKey, (timelineMap.get(dateKey) || 0) + 1);
    }
    const applicationsTimeline = Array.from(timelineMap.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // 3. District Distribution
    const districtMap = new Map<string, number>();
    for (const sub of allSubmissions) {
      const dist = sub.profile?.district?.name || sub.profile?.district?.nameBn || 'Unspecified';
      districtMap.set(dist, (districtMap.get(dist) || 0) + 1);
    }
    const districtDistribution = Array.from(districtMap.entries())
      .map(([district, count]) => ({ district, count }))
      .sort((a, b) => b.count - a.count);

    // 4. Category Distribution
    const categoryMap = new Map<string, number>();
    for (const sub of allSubmissions) {
      const cat = sub.profile?.category || 'USER';
      categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
    }
    const categoryDistribution = Array.from(categoryMap.entries()).map(([category, count]) => ({
      category,
      count,
    }));

    // 5. Screening Results
    const submissionIds = allSubmissions.map((s) => s.id);
    let eligible = 0;
    let waitlist = 0;
    let notEligible = 0;
    let pending = 0;

    if (submissionIds.length > 0) {
      const screeningResults = await this.prisma.screeningResult.findMany({
        where: { formSubmissionId: { in: submissionIds } },
      });

      const screenedMap = new Set<string>();
      for (const res of screeningResults) {
        screenedMap.add(res.formSubmissionId);
        if (res.outcome === 'ELIGIBLE') eligible++;
        else if (res.outcome === 'WAITLIST') waitlist++;
        else if (res.outcome === 'NOT_ELIGIBLE') notEligible++;
      }
      pending = Math.max(0, submissionIds.length - screenedMap.size);
    }

    // 6. Seats & Check-in status
    const checkInCount = await this.prisma.checkIn.count({
      where: { eventId },
    });
    const invitationAcceptedCount = await this.prisma.eventInvitation.count({
      where: { eventId, status: { in: ['ACCEPTED', 'ATTENDED'] } },
    });

    const seatsFilled = Math.max(checkInCount, invitationAcceptedCount);
    const totalSeats = event.seats || 0;
    const occupancyPercentage =
      totalSeats > 0 ? Number(((seatsFilled / totalSeats) * 100).toFixed(1)) : 0;

    // 7. Message Delivery Status
    const notifications = await this.prisma.notificationLog.findMany({
      take: 200,
    });
    const totalMessages = notifications.length;
    const delivered = notifications.filter((n) => n.status === 'DELIVERED').length;
    const failed = notifications.filter((n) => n.status === 'FAILED').length;
    const sent = totalMessages - failed;

    return {
      eventId: event.id,
      eventTitle: event.title,
      totalSeats,
      seatsFilled,
      occupancyPercentage,
      totalApplications,
      applicationsTimeline,
      districtDistribution,
      categoryDistribution,
      screeningResults: {
        eligible,
        waitlist,
        notEligible,
        pending,
      },
      messagesDelivery: {
        total: totalMessages,
        sent: Math.max(0, sent),
        delivered,
        failed,
      },
    };
  }

  async exportApplicants(eventId: string, format: 'csv' | 'pdf', adminId: string): Promise<string> {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Event not found');

    const formDef = await this.prisma.formDefinition.findUnique({
      where: { eventId },
      include: {
        versions: {
          include: {
            submissions: {
              include: {
                profile: { include: { district: true } },
              },
            },
          },
        },
      },
    });

    const submissions = formDef ? formDef.versions.flatMap((v) => v.submissions) : [];
    const headers = ['Application ID', 'Name', 'Mobile', 'Email', 'District', 'Category', 'Applied At'];
    const rows = submissions.map((s) => [
      s.id,
      s.profile?.name || 'N/A',
      s.profile?.mobile || 'N/A',
      s.profile?.email || 'N/A',
      s.profile?.district?.name || s.profile?.district?.nameBn || 'N/A',
      s.profile?.category || 'USER',
      s.createdAt.toISOString().replace('T', ' ').substring(0, 19),
    ]);

    await this.auditService.logAction(adminId, 'EXPORT_APPLICANTS', { eventId, format, count: rows.length });

    if (format === 'csv') {
      return this.exportService.generateCsv(headers, rows);
    }
    return this.exportService.generatePrintableHtml(
      `Applicant List - ${event.title}`,
      headers,
      rows,
      { 'Event': event.title, 'Venue': event.venue, 'Schedule': event.scheduleStart.toDateString() },
    );
  }

  async exportSelected(eventId: string, format: 'csv' | 'pdf', adminId: string): Promise<string> {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Event not found');

    const invitations = await this.prisma.eventInvitation.findMany({
      where: { eventId },
      include: {
        submission: {
          include: {
            profile: { include: { district: true } },
          },
        },
      },
    });

    const headers = ['Invitation ID', 'Name', 'Mobile', 'District', 'Status', 'QR Pass Token', 'Created At'];
    const rows = invitations.map((inv) => [
      inv.id,
      inv.submission.profile?.name || 'N/A',
      inv.submission.profile?.mobile || 'N/A',
      inv.submission.profile?.district?.name || 'N/A',
      inv.status,
      inv.qrToken,
      inv.createdAt.toISOString().replace('T', ' ').substring(0, 19),
    ]);

    await this.auditService.logAction(adminId, 'EXPORT_SELECTED', { eventId, format, count: rows.length });

    if (format === 'csv') {
      return this.exportService.generateCsv(headers, rows);
    }
    return this.exportService.generatePrintableHtml(
      `Selected Participants List - ${event.title}`,
      headers,
      rows,
      { 'Event': event.title, 'Venue': event.venue, 'Total Selected': String(rows.length) },
    );
  }

  async exportAttendance(eventId: string, format: 'csv' | 'pdf', adminId: string): Promise<string> {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Event not found');

    const checkIns = await this.prisma.checkIn.findMany({
      where: { eventId },
      include: {
        profile: { include: { district: true } },
      },
    });

    const headers = ['Check-in ID', 'Attendee Name', 'Mobile', 'Gate ID', 'Status', 'Check-in Time'];
    const rows = checkIns.map((ci) => [
      ci.id,
      ci.profile?.name || 'N/A',
      ci.profile?.mobile || 'N/A',
      ci.gateId,
      ci.status,
      ci.checkInTime.toISOString().replace('T', ' ').substring(0, 19),
    ]);

    await this.auditService.logAction(adminId, 'EXPORT_ATTENDANCE', { eventId, format, count: rows.length });

    if (format === 'csv') {
      return this.exportService.generateCsv(headers, rows);
    }
    return this.exportService.generatePrintableHtml(
      `Attendance Sheet - ${event.title}`,
      headers,
      rows,
      { 'Event': event.title, 'Total Checked-in': String(rows.length) },
    );
  }

  async getInquiries(eventId: string) {
    return this.prisma.contactInquiry.findMany({
      take: 50,
      orderBy: { createdAt: 'desc' },
    });
  }

  async getApplicantNotes(submissionId: string) {
    return (this.prisma as any).applicantNote.findMany({
      where: { submissionId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addApplicantNote(
    submissionId: string,
    note: string,
    authorId: string,
    authorName: string,
  ) {
    const created = await (this.prisma as any).applicantNote.create({
      data: {
        submissionId,
        note,
        authorId,
        authorName,
      },
    });

    await this.auditService.logAction(authorId, 'ADD_APPLICANT_NOTE', {
      submissionId,
      noteLength: note.length,
    });

    return created;
  }
}
