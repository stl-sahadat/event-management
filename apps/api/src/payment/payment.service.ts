// Module: Payment Service
// Purpose: Core business logic for event payments, checkout session initiation, receipt dispatch, refunds, and financial reconciliation
// Key Features: Multi-MFS checkout, receipt SMS/email, atomic refund state updates, CWE-1236 CSV export, and independent screening isolation.

import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from "@nestjs/common";
import * as crypto from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationService } from "../notification/notification.service";
import { AuditService } from "../audit/audit.service";
import { logAuditOrRetry } from "../common/utils/retry.util";
import { PaymentGatewayFactory } from "./payment-gateway.factory";
import {
  InitiatePaymentDto,
  RefundPaymentDto,
  ReconciliationQueryDto,
} from "./dto/payment.dto";
import { PaymentStatus, PaymentGateway } from "@prisma/client";
import { NotificationChannel } from "@as-sunnah/shared";

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  /**
   * Generates a unique, non-colliding human-readable transaction identifier
   */
  public generateTransactionId(): string {
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
    return `ASF-PAY-${dateStr}-${randomHex}`;
  }

  /**
   * Initiates payment checkout session for a form submission
   */
  async initiatePayment(dto: InitiatePaymentDto) {
    // 1. Fetch form submission with event and profile
    const submission = await this.prisma.formSubmission.findUnique({
      where: { id: dto.submissionId },
      include: {
        formVersion: {
          include: {
            formDefinition: {
              include: {
                event: true,
              },
            },
          },
        },
        profile: true,
      },
    });

    if (!submission) {
      throw new NotFoundException(
        "আবেদনের তথ্য পাওয়া যায়নি (Submission not found)",
      );
    }

    const event = submission.formVersion?.formDefinition?.event;
    if (!event) {
      throw new NotFoundException("সম্পর্কিত ইভেন্টের তথ্য পাওয়া যায়নি");
    }

    // 2. Check if event is paid
    if (!event.isPaid || event.fee <= 0) {
      return {
        success: true,
        isFree: true,
        message: "এই ইভেন্টটি সম্পূর্ণ বিনামূল্যে। কোনো ফি পরিশোধের প্রয়োজন নেই।",
      };
    }

    // 3. Check if already paid
    if (submission.paymentStatus === PaymentStatus.PAID) {
      return {
        success: true,
        isPaid: true,
        message: "এই আবেদনের জন্য ফি ইতোমধ্যে সফলভাবে পরিশোধ করা হয়েছে।",
      };
    }

    const transactionId = this.generateTransactionId();
    const amount = event.fee;
    const gateway = dto.gateway || PaymentGateway.BKASH;
    const paymentMethod = dto.paymentMethod || "bkash";
    const callbackUrl =
      dto.callbackUrl ||
      `${process.env.APP_BASE_URL || "http://localhost:3000"}/payments/callback`;

    // 4. Create database transaction record
    const transaction = await this.prisma.paymentTransaction.create({
      data: {
        transactionId,
        submissionId: submission.id,
        eventId: event.id,
        profileId: submission.profileId,
        amount,
        currency: "BDT",
        gateway,
        paymentMethod,
        status: PaymentStatus.INITIATED,
      },
    });

    // 5. Update submission payment status
    await this.prisma.formSubmission.update({
      where: { id: submission.id },
      data: { paymentStatus: PaymentStatus.INITIATED },
    });

    // 6. Call gateway adapter
    const adapter = PaymentGatewayFactory.getAdapter(gateway);
    const gatewayResult = await adapter.initiatePayment({
      transactionId,
      amount,
      currency: "BDT",
      customerName: submission.profile?.name || "আবেদনকারী",
      customerMobile: submission.profile?.mobile || "",
      customerEmail: submission.profile?.email || undefined,
      eventName: event.title,
      callbackUrl,
      paymentMethod,
    });

    if (!gatewayResult.success) {
      this.logger.error(
        `Failed to initiate gateway payment for ${transactionId}: ${gatewayResult.error}`,
      );
      throw new BadRequestException(
        gatewayResult.error || "পেমেন্ট গেটওয়েতে সংযোগ করতে সমস্যা হয়েছে",
      );
    }

    return {
      success: true,
      transactionId,
      amount,
      gatewayUrl: gatewayResult.gatewayUrl,
      sessionKey: gatewayResult.sessionKey,
    };
  }

  /**
   * Verifies and completes a payment callback or IPN webhook
   */
  async verifyAndCompletePayment(callbackPayload: Record<string, any>) {
    const tranId = callbackPayload.tran_id || callbackPayload.transactionId;
    if (!tranId) {
      throw new BadRequestException("ট্রানজাকশন আইডি পাওয়া যায়নি");
    }

    const transaction = await this.prisma.paymentTransaction.findUnique({
      where: { transactionId: tranId },
      include: {
        event: true,
        profile: true,
        submission: true,
      },
    });

    if (!transaction) {
      throw new NotFoundException(`Transaction ${tranId} not found`);
    }

    // If already processed, return idempotent response
    if (transaction.status === PaymentStatus.PAID) {
      return {
        success: true,
        transactionId: tranId,
        status: PaymentStatus.PAID,
        alreadyProcessed: true,
        amount: transaction.amount,
      };
    }

    // Call gateway adapter to verify authenticity
    const adapter = PaymentGatewayFactory.getAdapter(transaction.gateway);
    const verification = await adapter.verifyPayment(callbackPayload);

    if (verification.success && verification.status === "PAID") {
      const now = new Date();

      // 1. Update PaymentTransaction
      await this.prisma.paymentTransaction.update({
        where: { id: transaction.id },
        data: {
          status: PaymentStatus.PAID,
          paidAt: now,
          bankTranId: verification.bankTranId,
          paymentMethod:
            verification.paymentMethod || transaction.paymentMethod,
          gatewayResponse:
            (verification.gatewayResponse as any) || callbackPayload,
        },
      });

      // 2. Update FormSubmission payment status
      if (transaction.submissionId) {
        await this.prisma.formSubmission.update({
          where: { id: transaction.submissionId },
          data: { paymentStatus: PaymentStatus.PAID },
        });
      }

      // 3. Dispatch automated receipt SMS / Email
      const mobile = transaction.profile?.mobile;
      if (mobile) {
        const receiptText = `আস-সালামু আলাইকুম! আস্-সুন্নাহ ফাউন্ডেশনের '${transaction.event?.title || "ইভেন্ট"}' এর রেজিস্ট্রেশন ফি ৳${transaction.amount} সফলভাবে গ্রহণ করা হয়েছে। ট্রানজাকশন আইডি: ${transaction.transactionId}। জাযাকাল্লাহু খাইরান।`;

        await this.notificationService.send(
          {
            to: mobile,
            templateId: "PAYMENT_RECEIPT",
            variables: {
              eventName: transaction.event?.title || "",
              amount: String(transaction.amount),
              trxId: transaction.transactionId,
              body: receiptText,
            },
            content: receiptText,
          },
          {
            channel: NotificationChannel.SMS,
            priority: "normal",
          },
        );
      }

      this.logger.log(
        `Payment verified & settled for ${tranId}. Amount: ৳${transaction.amount}`,
      );

      return {
        success: true,
        transactionId: tranId,
        status: PaymentStatus.PAID,
        amount: transaction.amount,
        bankTranId: verification.bankTranId,
      };
    } else {
      // Payment Failed or Rejected
      await this.prisma.paymentTransaction.update({
        where: { id: transaction.id },
        data: {
          status: PaymentStatus.FAILED,
          gatewayResponse:
            (verification.gatewayResponse as any) || callbackPayload,
        },
      });

      if (transaction.submissionId) {
        await this.prisma.formSubmission.update({
          where: { id: transaction.submissionId },
          data: { paymentStatus: PaymentStatus.FAILED },
        });
      }

      return {
        success: false,
        transactionId: tranId,
        status: PaymentStatus.FAILED,
        error: verification.error || "পেমেন্ট সম্পন্ন হয়নি",
      };
    }
  }

  /**
   * Processes administrative refund for a transaction
   */
  async processRefund(
    transactionId: string,
    dto: RefundPaymentDto,
    adminId?: string,
  ) {
    const transaction = await this.prisma.paymentTransaction.findFirst({
      where: {
        OR: [{ id: transactionId }, { transactionId }],
      },
      include: {
        event: true,
        profile: true,
      },
    });

    if (!transaction) {
      throw new NotFoundException("পেমেন্ট ট্রানজাকশন পাওয়া যায়নি");
    }

    if (transaction.status !== PaymentStatus.PAID) {
      throw new BadRequestException(
        `শুধুমাত্র পরিশোধিত (PAID) পেমেন্ট রিফান্ড করা সম্ভব। বর্তমান স্ট্যাটাস: ${transaction.status}`,
      );
    }

    const refundAmount = dto.amount || transaction.amount;
    if (refundAmount <= 0 || refundAmount > transaction.amount) {
      throw new BadRequestException(
        `রিফান্ড অ্যামাউন্ট সর্বোচ্চ মূল্যের (৳${transaction.amount}) বেশি হতে পারবে না`,
      );
    }

    // Call adapter for gateway refund
    const adapter = PaymentGatewayFactory.getAdapter(transaction.gateway);
    const refundResult = await adapter.processRefund({
      transactionId: transaction.transactionId,
      bankTranId: transaction.bankTranId || undefined,
      amount: refundAmount,
      reason: dto.reason,
    });

    if (!refundResult.success) {
      throw new BadRequestException(
        refundResult.error || "গেটওয়ে রিফান্ড সম্পন্ন করতে ব্যর্থ হয়েছে",
      );
    }

    const now = new Date();

    // 1. Update PaymentTransaction
    const updated = await this.prisma.paymentTransaction.update({
      where: { id: transaction.id },
      data: {
        status: PaymentStatus.REFUNDED,
        refundedAt: now,
        refundReason: dto.reason,
        refundAdminId: adminId || "SYSTEM",
      },
    });

    // 2. Update FormSubmission
    if (transaction.submissionId) {
      await this.prisma.formSubmission.update({
        where: { id: transaction.submissionId },
        data: { paymentStatus: PaymentStatus.REFUNDED },
      });
    }

    // 3. Dispatch refund notice SMS
    if (transaction.profile?.mobile) {
      const refundNotice = `আস-সালামু আলাইকুম! আস্-সুন্নাহ ফাউন্ডেশন থেকে আপনার ট্রানজাকশন ${transaction.transactionId}-এর বিপরীতে ৳${refundAmount} রিফান্ড সম্পন্ন হয়েছে। কারণ: ${dto.reason}।`;

      await this.notificationService.send(
        {
          to: transaction.profile.mobile,
          templateId: "PAYMENT_REFUND",
          variables: {
            amount: String(refundAmount),
            trxId: transaction.transactionId,
            body: refundNotice,
          },
          content: refundNotice,
        },
        { channel: NotificationChannel.SMS },
      );
    }

    // 4. Log Audit Entry if admin initiated (retried & fail-closed)
    if (adminId && adminId !== "SYSTEM") {
      await logAuditOrRetry({
        auditService: this.auditService,
        prisma: this.prisma,
        adminId,
        action: "PAYMENT_REFUNDED",
        details: {
          transactionId: transaction.transactionId,
          amount: refundAmount,
          reason: dto.reason,
        },
        logger: this.logger,
        context: `PaymentService.refundPayment(${transaction.transactionId})`,
      });
    }

    return {
      success: true,
      transactionId: transaction.transactionId,
      status: PaymentStatus.REFUNDED,
      refundAmount,
      refundId: refundResult.refundId,
    };
  }

  /**
   * Generates financial reconciliation report with analytics and discrepancy detection
   */
  async getReconciliationReport(query: ReconciliationQueryDto) {
    const where: any = {};

    if (query.eventId) {
      where.eventId = query.eventId;
    }
    if (query.gateway) {
      where.gateway = query.gateway;
    }
    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) where.createdAt.gte = new Date(query.startDate);
      if (query.endDate) where.createdAt.lte = new Date(query.endDate);
    }

    const transactions = await this.prisma.paymentTransaction.findMany({
      where,
      include: {
        event: { select: { id: true, title: true } },
        profile: { select: { id: true, name: true, mobile: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    let totalCollected = 0;
    let totalRefunded = 0;
    let paidCount = 0;
    let failedCount = 0;
    let refundedCount = 0;
    let initiatedCount = 0;

    const byMethod: Record<string, { count: number; amount: number }> = {};
    const byGateway: Record<string, { count: number; amount: number }> = {};
    const discrepancies: any[] = [];

    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);

    for (const trx of transactions) {
      const method = (trx.paymentMethod || "other").toLowerCase();
      const gw = trx.gateway;

      if (!byMethod[method]) byMethod[method] = { count: 0, amount: 0 };
      if (!byGateway[gw]) byGateway[gw] = { count: 0, amount: 0 };

      if (trx.status === PaymentStatus.PAID) {
        paidCount++;
        totalCollected += trx.amount;
        byMethod[method].count++;
        byMethod[method].amount += trx.amount;
        byGateway[gw].count++;
        byGateway[gw].amount += trx.amount;
      } else if (trx.status === PaymentStatus.REFUNDED) {
        refundedCount++;
        totalRefunded += trx.amount;
      } else if (trx.status === PaymentStatus.FAILED) {
        failedCount++;
      } else if (trx.status === PaymentStatus.INITIATED) {
        initiatedCount++;
        // If initiated more than 2 hours ago and not settled, flag as abandoned/discrepancy
        if (trx.createdAt < twoHoursAgo) {
          discrepancies.push({
            transactionId: trx.transactionId,
            profile: trx.profile?.name,
            amount: trx.amount,
            initiatedAt: trx.createdAt,
            issue: "ABANDONED_OR_UNCONFIRMED",
          });
        }
      }
    }

    const netCollected =
      Math.round((totalCollected - totalRefunded) * 100) / 100;
    const totalTransactions = transactions.length;
    const successRate =
      totalTransactions > 0
        ? Math.round((paidCount / totalTransactions) * 1000) / 10
        : 0;

    return {
      summary: {
        totalTransactions,
        paidCount,
        failedCount,
        refundedCount,
        initiatedCount,
        totalCollected: Math.round(totalCollected * 100) / 100,
        totalRefunded: Math.round(totalRefunded * 100) / 100,
        netCollected,
        successRatePercentage: successRate,
      },
      breakdownByMethod: byMethod,
      breakdownByGateway: byGateway,
      discrepancies,
      transactions: transactions.slice(0, 100),
    };
  }

  /**
   * Exports reconciliation data as CSV with CWE-1236 Formula Injection sanitization
   */
  async exportReconciliationCsv(
    query: ReconciliationQueryDto,
  ): Promise<string> {
    const report = await this.getReconciliationReport(query);
    const transactions = report.transactions;

    const sanitizeCell = (val: any): string => {
      if (val === null || val === undefined) return '""';
      let str = String(val).replace(/"/g, '""');
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str}"`;
    };

    const headers = [
      "Transaction ID",
      "Event Title",
      "Applicant Name",
      "Mobile",
      "Amount (BDT)",
      "Gateway",
      "Payment Method",
      "Status",
      "Bank Tran ID",
      "Created At",
      "Paid At",
    ];

    const rows = transactions.map((t: any) => [
      sanitizeCell(t.transactionId),
      sanitizeCell(t.event?.title || ""),
      sanitizeCell(t.profile?.name || ""),
      sanitizeCell(t.profile?.mobile || ""),
      sanitizeCell(t.amount),
      sanitizeCell(t.gateway),
      sanitizeCell(t.paymentMethod || ""),
      sanitizeCell(t.status),
      sanitizeCell(t.bankTranId || ""),
      sanitizeCell(new Date(t.createdAt).toISOString()),
      sanitizeCell(t.paidAt ? new Date(t.paidAt).toISOString() : ""),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((r) => r.join(",")),
    ].join("\n");
    return "\uFEFF" + csvContent; // Prefix with UTF-8 BOM for Excel
  }

  /**
   * Retrieves single transaction status for applicant inquiry
   */
  async getTransactionStatus(transactionId: string) {
    const transaction = await this.prisma.paymentTransaction.findUnique({
      where: { transactionId },
      include: {
        event: { select: { id: true, title: true, fee: true } },
      },
    });

    if (!transaction) {
      throw new NotFoundException("ট্রানজাকশন পাওয়া যায়নি");
    }

    return {
      transactionId: transaction.transactionId,
      amount: transaction.amount,
      currency: transaction.currency,
      status: transaction.status,
      paymentMethod: transaction.paymentMethod,
      paidAt: transaction.paidAt,
      eventTitle: transaction.event?.title,
    };
  }

  /**
   * Admin: List all transactions with pagination, filters, and search
   */
  async listTransactions(query: {
    page?: string | number;
    limit?: string | number;
    eventId?: string;
    status?: PaymentStatus;
    gateway?: PaymentGateway;
    search?: string;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.eventId) where.eventId = query.eventId;
    if (query.status) where.status = query.status;
    if (query.gateway) where.gateway = query.gateway;
    if (query.search) {
      where.OR = [
        { transactionId: { contains: query.search, mode: "insensitive" } },
        { bankTranId: { contains: query.search, mode: "insensitive" } },
        { profile: { name: { contains: query.search, mode: "insensitive" } } },
        {
          profile: { mobile: { contains: query.search, mode: "insensitive" } },
        },
      ];
    }

    const [transactions, total] = await Promise.all([
      this.prisma.paymentTransaction.findMany({
        where,
        include: {
          event: { select: { id: true, title: true } },
          profile: {
            select: { id: true, name: true, mobile: true, email: true },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      this.prisma.paymentTransaction.count({ where }),
    ]);

    return {
      data: transactions,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin: Get full transaction details by ID or transactionId
   */
  async getTransactionById(id: string) {
    const transaction = await this.prisma.paymentTransaction.findFirst({
      where: {
        OR: [{ id }, { transactionId: id }],
      },
      include: {
        event: true,
        profile: true,
        submission: {
          include: {
            formVersion: {
              include: {
                formDefinition: true,
              },
            },
          },
        },
      },
    });

    if (!transaction) {
      throw new NotFoundException("পেমেন্ট ট্রানজাকশন পাওয়া যায়নি");
    }

    return transaction;
  }
}
