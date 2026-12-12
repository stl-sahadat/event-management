// Module: Payment Gateway Factory
// Purpose: Resolve appropriate gateway adapter based on configured payment gateway provider
// Key Features: Adapter resolution for bKash, Nagad, SSLCOMMERZ, Shurjopay, and fallback simulation.

import { PaymentGateway } from "@prisma/client";
import { IPaymentGatewayAdapter } from "./adapters/payment-gateway.interface";
import { LocalPaymentGatewayAdapter } from "./adapters/local-payment-gateway.adapter";

export class PaymentGatewayFactory {
  static getAdapter(
    gateway: PaymentGateway = PaymentGateway.BKASH,
  ): IPaymentGatewayAdapter {
    switch (gateway) {
      case PaymentGateway.BKASH:
      case PaymentGateway.NAGAD:
      case PaymentGateway.SSLCOMMERZ:
      case PaymentGateway.SHURJOPAY:
        return new LocalPaymentGatewayAdapter();
      default:
        return new LocalPaymentGatewayAdapter();
    }
  }
}
