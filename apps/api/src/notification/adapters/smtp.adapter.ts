// Module: SMTP Email Adapter
// Purpose: Implement notification adapter for SMTP
// Key Features: Email sending using nodemailer, sandbox rules

import { Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { INotificationAdapter, INotificationPayload, INotificationResponse } from '../../../../../packages/shared/src';

@Injectable()
export class SMTPAdapter implements INotificationAdapter {
  private transporter: nodemailer.Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'localhost',
      port: parseInt(process.env.SMTP_PORT || '1025', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  async send(payload: INotificationPayload): Promise<INotificationResponse> {
    // Sandbox rule: Only send if it's in the allowed list or we are not in production
    const isSandbox = process.env.NODE_ENV !== 'production';
    const allowedList = process.env.ALLOWED_EMAIL_LIST?.split(',') || [];
    
    if (isSandbox && !allowedList.includes(payload.to)) {
      console.log(`Sandbox mode: Email to ${payload.to} not allowed, skipping.`);
      return {
        messageId: 'sandbox-skip',
        status: 'SENT',
      };
    }

    try {
      const info = await this.transporter.sendMail({
        from: process.env.SMTP_FROM || 'no-reply@example.com',
        to: payload.to,
        subject: payload.variables.subject || 'Notification',
        text: payload.content || '',
      });

      console.log(`Email sent: ${info.messageId}`);
      return {
        messageId: info.messageId,
        status: 'SENT',
      };
    } catch (error) {
      console.error('Error sending email:', error);
      throw error;
    }
  }
}
