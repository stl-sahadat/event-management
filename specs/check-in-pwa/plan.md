# Implementation Plan: Check-in PWA

## Technical Context
- **Feature**: Check-in PWA for auditorium volunteers.
- **Goals**: Offline-first, QR scanning, manual check-in, monitoring, data sync.
- **Tech Stack**: Next.js (PWA), NestJS (API), Prisma/Postgres, IndexedDB/localforage, html5-qrcode.
- **Constraints**: Lightweight for Android, modular, audit logs, secure.

## Constitution Check
- Modular architecture: Yes.
- Audit logs: Will be implemented.
- Secure API endpoints: Will be enforced.

## Phase 0: Research (research.md)
- Research IndexedDB/localforage for PWA sync.
- Research html5-qrcode for Android compatibility.
- Research PWA Service Worker (Workbox) for offline capabilities.

## Phase 1: Design (data-model.md, contracts/, quickstart.md)
- Define `CheckIn` entity: `id`, `profileId`, `gateId`, `checkInTime`, `status`, `syncStatus`.
- API endpoints: `POST /check-in` (sync), `GET /stats` (counters), `POST /sync` (bulk).
- Quickstart guide: Setup, PWA testing, offline/sync scenarios.
