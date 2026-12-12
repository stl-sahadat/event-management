// Test: Payment Service & Reconciliation
// Purpose: Comprehensive unit & integration testing for checkout initiation, gateway verification, receipt dispatch, refunds, and CWE-1236 safe reconciliation

import { describe, it, expect, vi, beforeEach } from "vitest";
import { PaymentService } from "../payment.service";
import { PaymentStatus, PaymentGateway } from "@prisma/client";
import { NotificationChannel } from "@as-sunnah/shared";

describe("Payment Module Test Suite", () => {
  let paymentService: PaymentService;
  let fakePrisma: any;
  let fakeNotificationService: any;

  beforeEach(() => {
    fakeNotificationService = {
      send: vi.fn().mockResolvedValue({ success: true, messageId: "msg-123" }),
    };

    fakePrisma = {
      paymentTransaction: {
        create: vi.fn(),
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
        count: vi.fn(),
      },
      formSubmission: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: "audit-1" }),
      },
    };

    paymentService = new PaymentService(
      fakePrisma as any,
      fakeNotificationService as any,
    );
  });

  describe("1. Transaction ID Generation", () => {
    it("should generate formatted transaction IDs with date and entropy", () => {
      const id1 = paymentService.generateTransactionId();
      const id2 = paymentService.generateTransactionId();

      expect(id1).toMatch(/^ASF-PAY-\d{8}-[A-F0-9]{6}$/);
      expect(id2).toMatch(/^ASF-PAY-\d{8}-[A-F0-9]{6}$/);
      expect(id1).not.toBe(id2);
    });
  });

  describe("2. Payment Initiation", () => {
    it("should return isFree when the event fee is 0 or isPaid is false", async () => {
      fakePrisma.formSubmission.findUnique.mockResolvedValue({
        id: "sub-free-1",
        formVersion: {
          formDefinition: {
            event: {
              id: "evt-free",
              isPaid: false,
              fee: 0,
              title: "ফ্রি ওয়ার্কশপ",
            },
          },
        },
        profile: { id: "prof-1", name: "মাহমুদ", mobile: "01700000000" },
      });

      const result = await paymentService.initiatePayment({
        submissionId: "sub-free-1",
      });

      expect(result.success).toBe(true);
      expect((result as any).isFree).toBe(true);
      expect(fakePrisma.paymentTransaction.create).not.toHaveBeenCalled();
    });

    it("should return isPaid if submission is already paid", async () => {
      fakePrisma.formSubmission.findUnique.mockResolvedValue({
        id: "sub-paid-1",
        paymentStatus: PaymentStatus.PAID,
        formVersion: {
          formDefinition: {
            event: {
              id: "evt-paid",
              isPaid: true,
              fee: 500,
              title: "পেইড কোর্স",
            },
          },
        },
        profile: { id: "prof-1", name: "মাহমুদ", mobile: "01700000000" },
      });

      const result = await paymentService.initiatePayment({
        submissionId: "sub-paid-1",
      });

      expect(result.success).toBe(true);
      expect((result as any).isPaid).toBe(true);
      expect(fakePrisma.paymentTransaction.create).not.toHaveBeenCalled();
    });

    it("should create transaction and return checkout gatewayUrl for paid event", async () => {
      fakePrisma.formSubmission.findUnique.mockResolvedValue({
        id: "sub-valid-1",
        paymentStatus: PaymentStatus.UNPAID,
        profileId: "prof-1",
        formVersion: {
          formDefinition: {
            event: {
              id: "evt-101",
              isPaid: true,
              fee: 1200,
              title: "দাওয়াহ কনফারেন্স",
            },
          },
        },
        profile: {
          id: "prof-1",
          name: "মুহাম্মদ আব্দুল্লাহ",
          mobile: "01711223344",
        },
      });

      fakePrisma.paymentTransaction.create.mockImplementation((args: any) =>
        Promise.resolve({ id: "trx-db-1", ...args.data }),
      );
      fakePrisma.formSubmission.update.mockResolvedValue({ id: "sub-valid-1" });

      const result = await paymentService.initiatePayment({
        submissionId: "sub-valid-1",
        gateway: PaymentGateway.BKASH,
        paymentMethod: "bkash",
      });

      expect(result.success).toBe(true);
      expect(result.amount).toBe(1200);
      expect(result.gatewayUrl).toContain("tran_id=");
      expect(result.gatewayUrl).toContain("val_id=");
      expect(fakePrisma.paymentTransaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            submissionId: "sub-valid-1",
            amount: 1200,
            gateway: PaymentGateway.BKASH,
            status: PaymentStatus.INITIATED,
          }),
        }),
      );
      expect(fakePrisma.formSubmission.update).toHaveBeenCalledWith({
        where: { id: "sub-valid-1" },
        data: { paymentStatus: PaymentStatus.INITIATED },
      });
    });
  });

  describe("3. Payment Callback & Verification", () => {
    it("should complete payment, update submission, and dispatch receipt SMS", async () => {
      const tranId = "ASF-PAY-20261123-A1B2C3";
      fakePrisma.paymentTransaction.findUnique.mockResolvedValue({
        id: "trx-uuid-1",
        transactionId: tranId,
        amount: 1500,
        status: PaymentStatus.INITIATED,
        gateway: PaymentGateway.BKASH,
        paymentMethod: "bkash",
        submissionId: "sub-100",
        event: { title: "জাতীয় ইমাম সম্মেলন ২০২৬" },
        profile: { name: "ইমাম হোসাইন", mobile: "01811223344" },
      });

      fakePrisma.paymentTransaction.update.mockResolvedValue({
        id: "trx-uuid-1",
      });
      fakePrisma.formSubmission.update.mockResolvedValue({ id: "sub-100" });

      const callbackPayload = {
        tran_id: tranId,
        val_id: "BKASH_SIM_VAL_999",
        status: "VALID",
        paymentMethod: "bkash",
      };

      const result =
        await paymentService.verifyAndCompletePayment(callbackPayload);

      expect(result.success).toBe(true);
      expect(result.status).toBe(PaymentStatus.PAID);
      expect(fakePrisma.paymentTransaction.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "trx-uuid-1" },
          data: expect.objectContaining({
            status: PaymentStatus.PAID,
            bankTranId: "BKASH_SIM_VAL_999",
          }),
        }),
      );
      expect(fakePrisma.formSubmission.update).toHaveBeenCalledWith({
        where: { id: "sub-100" },
        data: { paymentStatus: PaymentStatus.PAID },
      });
      expect(fakeNotificationService.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "01811223344",
          templateId: "PAYMENT_RECEIPT",
          variables: expect.objectContaining({
            amount: "1500",
            trxId: tranId,
          }),
        }),
        expect.objectContaining({
          channel: NotificationChannel.SMS,
        }),
      );
    });

    it("should handle failed verification gracefully", async () => {
      const tranId = "ASF-PAY-20261123-FAIL01";
      fakePrisma.paymentTransaction.findUnique.mockResolvedValue({
        id: "trx-uuid-failed",
        transactionId: tranId,
        amount: 800,
        status: PaymentStatus.INITIATED,
        gateway: PaymentGateway.BKASH,
        paymentMethod: "bkash",
        submissionId: "sub-fail-100",
        event: { title: "কর্মশালা" },
        profile: { mobile: "01800000000" },
      });

      fakePrisma.paymentTransaction.update.mockResolvedValue({
        id: "trx-uuid-failed",
      });
      fakePrisma.formSubmission.update.mockResolvedValue({
        id: "sub-fail-100",
      });

      const callbackPayload = {
        tran_id: tranId,
        status: "FAILED",
        error: "Insufficient balance",
      };

      const result =
        await paymentService.verifyAndCompletePayment(callbackPayload);

      expect(result.success).toBe(false);
      expect(result.status).toBe(PaymentStatus.FAILED);
      expect(fakePrisma.paymentTransaction.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: PaymentStatus.FAILED,
          }),
        }),
      );
      expect(fakePrisma.formSubmission.update).toHaveBeenCalledWith({
        where: { id: "sub-fail-100" },
        data: { paymentStatus: PaymentStatus.FAILED },
      });
      expect(fakeNotificationService.send).not.toHaveBeenCalled();
    });
  });

  describe("4. Administrative Refunds", () => {
    it("should process refund, record admin audit log, and send SMS notification", async () => {
      const tranId = "ASF-PAY-20261123-REF001";
      fakePrisma.paymentTransaction.findFirst.mockResolvedValue({
        id: "trx-refund-1",
        transactionId: tranId,
        amount: 2000,
        status: PaymentStatus.PAID,
        gateway: PaymentGateway.BKASH,
        bankTranId: "BANK-TRX-123",
        submissionId: "sub-ref-1",
        profile: { mobile: "01799887766" },
      });

      fakePrisma.paymentTransaction.update.mockResolvedValue({
        id: "trx-refund-1",
      });
      fakePrisma.formSubmission.update.mockResolvedValue({ id: "sub-ref-1" });

      const result = await paymentService.processRefund(
        tranId,
        {
          reason: "ইভেন্ট বাতিলের কারণে পূর্ণ রিফান্ড",
          amount: 2000,
        },
        "admin-user-42",
      );

      expect(result.success).toBe(true);
      expect(result.status).toBe(PaymentStatus.REFUNDED);
      expect(fakePrisma.paymentTransaction.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "trx-refund-1" },
          data: expect.objectContaining({
            status: PaymentStatus.REFUNDED,
            refundReason: "ইভেন্ট বাতিলের কারণে পূর্ণ রিফান্ড",
            refundAdminId: "admin-user-42",
          }),
        }),
      );
      expect(fakePrisma.formSubmission.update).toHaveBeenCalledWith({
        where: { id: "sub-ref-1" },
        data: { paymentStatus: PaymentStatus.REFUNDED },
      });
      expect(fakeNotificationService.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "01799887766",
          templateId: "PAYMENT_REFUND",
        }),
        expect.objectContaining({ channel: NotificationChannel.SMS }),
      );
      expect(fakePrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            adminId: "admin-user-42",
            action: "PAYMENT_REFUNDED",
          }),
        }),
      );
    });

    it("should reject refund if transaction status is not PAID", async () => {
      fakePrisma.paymentTransaction.findFirst.mockResolvedValue({
        id: "trx-unpaid",
        transactionId: "ASF-PAY-UNPAID",
        amount: 1000,
        status: PaymentStatus.FAILED,
        gateway: PaymentGateway.BKASH,
      });

      await expect(
        paymentService.processRefund("ASF-PAY-UNPAID", { reason: "টেস্ট" }),
      ).rejects.toThrow(/শুধুমাত্র পরিশোধিত/);
    });
  });

  describe("5. Financial Reconciliation & CWE-1236 Formula Injection Defense", () => {
    it("should aggregate totals, calculate success rate, and flag stale initiated transactions", async () => {
      const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000);
      fakePrisma.paymentTransaction.findMany.mockResolvedValue([
        {
          id: "t1",
          transactionId: "TRX-1",
          amount: 1000,
          status: PaymentStatus.PAID,
          paymentMethod: "bkash",
          gateway: PaymentGateway.BKASH,
          createdAt: new Date(),
        },
        {
          id: "t2",
          transactionId: "TRX-2",
          amount: 500,
          status: PaymentStatus.REFUNDED,
          paymentMethod: "nagad",
          gateway: PaymentGateway.NAGAD,
          createdAt: new Date(),
        },
        {
          id: "t3",
          transactionId: "TRX-3",
          amount: 1500,
          status: PaymentStatus.INITIATED,
          paymentMethod: "card",
          gateway: PaymentGateway.SSLCOMMERZ,
          createdAt: threeHoursAgo, // Stale!
          profile: { name: "মীর কাসেম" },
        },
      ]);

      const report = await paymentService.getReconciliationReport({});

      expect(report.summary.totalTransactions).toBe(3);
      expect(report.summary.paidCount).toBe(1);
      expect(report.summary.refundedCount).toBe(1);
      expect(report.summary.initiatedCount).toBe(1);
      expect(report.summary.totalCollected).toBe(1000);
      expect(report.summary.totalRefunded).toBe(500);
      expect(report.summary.netCollected).toBe(500);
      expect(report.discrepancies).toHaveLength(1);
      expect(report.discrepancies[0].transactionId).toBe("TRX-3");
    });

    it("should export CSV prefixed with UTF-8 BOM and neutralize formula injection tokens", async () => {
      fakePrisma.paymentTransaction.findMany.mockResolvedValue([
        {
          id: "t-inject",
          transactionId: "=cmd|' /C calc'!A0",
          amount: 1000,
          status: PaymentStatus.PAID,
          gateway: PaymentGateway.BKASH,
          paymentMethod: "@sum(1,1)",
          createdAt: new Date("2026-11-23T10:00:00Z"),
          paidAt: new Date("2026-11-23T10:05:00Z"),
          event: { title: "+123456 Dangerous Title" },
          profile: { name: "-Negative Name", mobile: "01700000000" },
        },
      ]);

      const csv = await paymentService.exportReconciliationCsv({});

      // Assert UTF-8 BOM header
      expect(csv.startsWith("\uFEFF")).toBe(true);

      // Assert CWE-1236 Neutralization: formulas starting with =, +, -, @ must be prefixed with single quote
      expect(csv).toContain("\"'=cmd|' /C calc'!A0\"");
      expect(csv).toContain('"\'+123456 Dangerous Title"');
      expect(csv).toContain('"\'-Negative Name"');
      expect(csv).toContain('"\'@sum(1,1)"');
    });
  });
});
