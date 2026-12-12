// Module: Payment Public Controller
// Purpose: Public endpoints for initiating checkout, handling gateway redirect callbacks, IPN webhooks, and status polling.

import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  Param,
  Res,
  Req,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { Response, Request } from "express";
import { PaymentService } from "./payment.service";
import { InitiatePaymentDto } from "./dto/payment.dto";

@Controller("payments")
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  /**
   * Initiate payment for an event application submission
   */
  @Post("initiate")
  @HttpCode(HttpStatus.OK)
  async initiatePayment(@Body() dto: InitiatePaymentDto) {
    return this.paymentService.initiatePayment(dto);
  }

  /**
   * Gateway Redirect Callback (POST)
   * Gateway redirects POST or GET after checkout completion
   */
  @Post("callback")
  @HttpCode(HttpStatus.OK)
  async handleCallbackPost(
    @Body() body: Record<string, any>,
    @Query() query: Record<string, any>,
    @Res() res: Response,
    @Req() req: Request,
  ) {
    const payload = { ...query, ...body };
    const result = await this.paymentService.verifyAndCompletePayment(payload);

    const baseUrl = process.env.APP_BASE_URL || "http://localhost:3000";
    if (req.headers.accept?.includes("text/html")) {
      if (result.success) {
        return res.redirect(
          `${baseUrl}/payments/success?tran_id=${result.transactionId}&amount=${result.amount || ""}`,
        );
      } else {
        return res.redirect(
          `${baseUrl}/payments/failed?tran_id=${result.transactionId || ""}&error=${encodeURIComponent(result.error || "Payment failed")}`,
        );
      }
    }

    return res.json(result);
  }

  /**
   * Gateway Redirect Callback (GET)
   */
  @Get("callback")
  async handleCallbackGet(
    @Query() query: Record<string, any>,
    @Res() res: Response,
    @Req() req: Request,
  ) {
    const result = await this.paymentService.verifyAndCompletePayment(query);

    const baseUrl = process.env.APP_BASE_URL || "http://localhost:3000";
    if (req.headers.accept?.includes("text/html")) {
      if (result.success) {
        return res.redirect(
          `${baseUrl}/payments/success?tran_id=${result.transactionId}&amount=${result.amount || ""}`,
        );
      } else {
        return res.redirect(
          `${baseUrl}/payments/failed?tran_id=${result.transactionId || ""}&error=${encodeURIComponent(result.error || "Payment failed")}`,
        );
      }
    }

    return res.json(result);
  }

  /**
   * Gateway Asynchronous Server-to-Server IPN Webhook
   */
  @Post("webhook")
  @HttpCode(HttpStatus.OK)
  async handleWebhook(@Body() body: Record<string, any>) {
    const result = await this.paymentService.verifyAndCompletePayment(body);
    return {
      received: true,
      result,
    };
  }

  /**
   * Public transaction status check for applicant polling
   */
  @Get("status/:transactionId")
  async getStatus(@Param("transactionId") transactionId: string) {
    return this.paymentService.getTransactionStatus(transactionId);
  }
}
