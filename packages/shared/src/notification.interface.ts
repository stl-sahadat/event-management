// Module: Shared Notification
// Purpose: Define shared notification interfaces and types
// Key Features: INotificationAdapter, NotificationChannel, INotificationPayload, INotificationResponse, INotificationButton

export enum NotificationChannel {
  SMS = "SMS",
  EMAIL = "EMAIL",
  PUSH = "PUSH",
  WHATSAPP = "WHATSAPP",
  TELEGRAM = "TELEGRAM",
}

export interface INotificationButton {
  type: "url" | "quick_reply";
  text: string;
  url?: string;
  payload?: string;
}

export interface INotificationPayload {
  to: string;
  templateId: string;
  variables: Record<string, string>;
  content?: string;
  buttons?: INotificationButton[];
  priority?: "normal" | "emergency";
}

export interface INotificationResponse {
  messageId: string;
  status: "QUEUED" | "SENT" | "FAILED";
  error?: string;
}

export interface INotificationAdapter {
  send(payload: INotificationPayload): Promise<INotificationResponse>;
}
