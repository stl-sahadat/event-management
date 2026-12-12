// Module: Payment Module
// Purpose: Configures controllers, providers, and exports for event payments and financial reconciliation

import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationModule } from "../notification/notification.module";
import { AuditModule } from "../audit/audit.module";
import { PaymentService } from "./payment.service";
import { PaymentGatewayFactory } from "./payment-gateway.factory";
import { PaymentController } from "./payment.controller";
import { AdminPaymentController } from "./admin-payment.controller";

@Module({
  imports: [PrismaModule, NotificationModule, AuditModule],
  controllers: [PaymentController, AdminPaymentController],
  providers: [PaymentService, PaymentGatewayFactory],
  exports: [PaymentService, PaymentGatewayFactory],
})
export class PaymentModule {}
