// Module: Admin Payment Controller
// Purpose: Administrative endpoints for payment transaction audit, refund execution, and financial reconciliation
// Key Features: RBAC with admin/super_admin roles, idempotent refunds, audit logging, and CWE-1236 safe CSV export.

import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  UseGuards,
  Req,
  Res,
} from "@nestjs/common";
import { Response } from "express";
import { PaymentService } from "./payment.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import {
  RefundPaymentDto,
  ReconciliationQueryDto,
  PaymentListQueryDto,
} from "./dto/payment.dto";

@Controller("admin/payments")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin", "super_admin")
export class AdminPaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  /**
   * List all payment transactions with filters, search, and pagination
   */
  @Get()
  async listTransactions(@Query() query: PaymentListQueryDto) {
    return this.paymentService.listTransactions(query);
  }

  /**
   * Financial reconciliation analytics summary
   */
  @Get("reconciliation")
  async getReconciliation(@Query() query: ReconciliationQueryDto) {
    return this.paymentService.getReconciliationReport(query);
  }

  /**
   * Export financial reconciliation report as CSV (with CWE-1236 sanitization & UTF-8 BOM)
   */
  @Get("reconciliation/export")
  async exportReconciliation(
    @Query() query: ReconciliationQueryDto,
    @Res() res: Response,
  ) {
    const csvContent = await this.paymentService.exportReconciliationCsv(query);
    const dateStr = new Date().toISOString().slice(0, 10);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="as-sunnah-payments-reconciliation-${dateStr}.csv"`,
    );
    return res.send(csvContent);
  }

  /**
   * Get single transaction details
   */
  @Get(":id")
  async getTransaction(@Param("id") id: string) {
    return this.paymentService.getTransactionById(id);
  }

  /**
   * Issue refund for a transaction
   */
  @Post(":id/refund")
  async processRefund(
    @Param("id") id: string,
    @Body() dto: RefundPaymentDto,
    @Req() req: any,
  ) {
    const adminId =
      req?.user?.userId || req?.user?.id || req?.user?.sub || "system-admin";
    return this.paymentService.processRefund(id, dto, adminId);
  }
}
