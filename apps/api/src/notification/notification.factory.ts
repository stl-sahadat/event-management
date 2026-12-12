// Module: Notification Factory
// Purpose: Provide appropriate notification adapter based on channel
// Key Features: Multi-channel adapter selection (SMS, Email, WhatsApp Business, Telegram)

import { NotificationChannel, INotificationAdapter } from "@as-sunnah/shared";
import { SSLWirelessAdapter } from "./adapters/ssl-wireless.adapter";
import { SMTPAdapter } from "./adapters/smtp.adapter";
import { WhatsAppBusinessAdapter } from "./adapters/whatsapp-business.adapter";
import { TelegramBotAdapter } from "./adapters/telegram-bot.adapter";
import { WebPushAdapter } from "./adapters/web-push.adapter";

export class NotificationFactory {
  static getAdapter(channel: NotificationChannel): INotificationAdapter {
    switch (channel) {
      case NotificationChannel.SMS:
        return new SSLWirelessAdapter();
      case NotificationChannel.EMAIL:
        return new SMTPAdapter();
      case NotificationChannel.WHATSAPP:
        return new WhatsAppBusinessAdapter();
      case NotificationChannel.TELEGRAM:
        return new TelegramBotAdapter();
      case NotificationChannel.PUSH:
        return new WebPushAdapter();
      default:
        throw new Error(`Unsupported channel: ${channel}`);
    }
  }
}
