# Technical Plan: Trainee Portal Architecture & Low-End Mobile Optimization

## 1. Architecture Overview

```mermaid
flowchart TD
    subgraph Trainee Client (Next.js 15 PWA)
        Entry["/bn/trainee/login (OTP / Magic Link)"] --> AuthSession["DeviceSession Cookie & Header Token"]
        AuthSession --> AppShell["Trainee Layout & Shell (Cached via SW)"]
        
        AppShell --> Dashboard["Dashboard (/bn/trainee)"]
        AppShell --> Classes["Classes (/bn/trainee/classes)"]
        AppShell --> Resources["Resources & Khutba (/bn/trainee/resources)"]
        AppShell --> FieldWork["Field Work (/bn/trainee/field-work)"]
        AppShell --> Notifications["Notifications (/bn/trainee/notifications)"]
        AppShell --> Certificates["Certificates (/bn/trainee/certificates)"]
        AppShell --> Profile["Profile & Trainers (/bn/trainee/profile)"]

        Resources --> IndexedDB["Offline PDF Storage (localforage)"]
        FieldWork --> OfflineDrafts["Offline Report Drafts (IndexedDB)"]
    end

    subgraph Backend API (NestJS Port 3001)
        AuthSession --> TraineeGuard["TraineeGuard (Validates Session & Profile)"]
        TraineeGuard --> TraineeController["TraineeController (/trainee/*)"]
        TraineeController --> TraineeService["TraineeService"]
        TraineeService --> PrismaClient["PostgreSQL DB"]
    end
```

## 2. API Contract Specifications

1. `GET /trainee/dashboard`: Returns greeting, points, badges (no star ratings), next class, new resources, monthly report status.
2. `GET /trainee/profile`: Returns full profile, enrolled trainings, trainers with bios and contacts, active device sessions.
3. `GET /trainee/classes`: Returns upcoming live classes, recorded archives, past attendance percentages.
4. `GET /trainee/field-work`: Returns current report template, past submissions history, total field points.
5. `POST /trainee/field-work`: Creates report, triggers +50 points auto-award, records audit log.
6. `GET /trainee/notifications`: Returns paginated notification list with read status.
7. `PATCH /trainee/notifications/:id/read` & `POST /trainee/notifications/read-all`: Updates read timestamps.
8. `GET /trainee/certificates`: Returns issued certificates, verification codes, and QR tokens.

## 3. PWA & Low-Bandwidth Optimizations
- **Web App Manifest**: Color palette (`#2D5A27` theme, `#F9F7F2` background), icons (192x192, 512x512), standalone display mode.
- **Service Worker**: Cache-first for static fonts and CSS; Network-first with offline fallback for API requests.
- **Offline Storage**: Uses `localforage` to store downloaded PDF blobs and report drafts directly in client IndexedDB.
- **Touch Target Standard**: All tap targets enforce minimum height and width of 48px (`min-h-[48px]`, `min-w-[48px]`) with padding for fat-finger accessibility on low-cost touchscreens.
- **Gamification Constraint**: Complete exclusion of star ratings; score visualizer displays only numeric points (`550 পয়েন্ট`) and descriptive badges (`দাওয়াহ অ্যাম্বাসেডর`, `নিয়মিত খতিব`).
