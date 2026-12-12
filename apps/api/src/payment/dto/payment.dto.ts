import { Allow, IsOptional } from "class-validator";
// Module: Payment DTOs
// Purpose: Request and response validation contracts for payment operations
// Key Features: Type safety, payment query parameters, and financial reconciliation contracts.

import { PaymentGateway, PaymentStatus } from "@prisma/client";

export class InitiatePaymentDto {
  @Allow()
  submissionId!: string;
  @IsOptional()
  @Allow()
  paymentMethod?: string;
  @IsOptional()
  @Allow()
  gateway?: PaymentGateway;
  @IsOptional()
  @Allow()
  callbackUrl?: string;
}

export class RefundPaymentDto {
  @Allow()
  reason!: string;
  @IsOptional()
  @Allow()
  amount?: number;
}

export class ReconciliationQueryDto {
  @IsOptional()
  @Allow()
  startDate?: string;
  @IsOptional()
  @Allow()
  endDate?: string;
  @IsOptional()
  @Allow()
  eventId?: string;
  @IsOptional()
  @Allow()
  gateway?: PaymentGateway;
}

export class PaymentListQueryDto {
  @IsOptional()
  @Allow()
  page?: string | number;
  @IsOptional()
  @Allow()
  limit?: string | number;
  @IsOptional()
  @Allow()
  eventId?: string;
  @IsOptional()
  @Allow()
  status?: PaymentStatus;
  @IsOptional()
  @Allow()
  gateway?: PaymentGateway;
  @IsOptional()
  @Allow()
  search?: string;
}
