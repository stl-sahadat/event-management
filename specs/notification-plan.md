# Plan: Notification Module

## Overview
Implement a notification module that supports multiple channels (SMS, Email, Push) using a common adapter pattern, BullMQ for reliable delivery, and a robust template system.

## Milestones
1. **Infrastructure**: Shared interface, BullMQ setup, database schema for logs/templates.
2. **Adapters**: SSL Wireless (SMS), SMTP (Email).
3. **Template Engine**: Parsing, previewing, and versioning.
4. **Queue & Logic**: Job processing, retries, fallback, safety modes.
5. **Admin UI**: API endpoints for test sending and logging.
6. **Tests**: Unit and integration tests.
