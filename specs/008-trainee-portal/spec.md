# Feature Specification: Trainee Portal in Bangla (PWA & Low-End Mobile Optimized)

**Feature Branch:** `specs/008-trainee-portal`  
**Status:** Implemented & Verified  
**Priority:** High (Core Trainee Experience)

---

## 1. Overview & Goals

The **Trainee Portal** is the dedicated, Bangla-first progressive web application for As-Sunnah Foundation trainees, registered imams, and community leaders. Designed specifically for low-end Android mobile devices operating over slow or unstable cellular connections (such as 3G or throttled rural bandwidth), it provides instant access to daily training materials, live and recorded classes, field work report submissions, khutba libraries, and verifiable digital certificates.

---

## 2. User Stories & Acceptance Criteria

### User Story 1: Passwordless Dual Entry (P1)
**As a** trainee or participant,  
**I want to** log in seamlessly via Smart Magic Link or mobile phone number + SMS OTP,  
**So that** I don't have to remember passwords or handle complex authentication forms.
- **AC 1.1**: The login screen (`/bn/trainee/login`) offers two tabs: (1) Mobile + 6-digit OTP, (2) One-tap Smart Magic Link.
- **AC 1.2**: Upon successful verification, a 30-day sliding device session token (`x-trainee-session-token`) is set in HTTP-only cookies and local storage.
- **AC 1.3**: Authenticated users are automatically redirected to the Trainee Dashboard (`/bn/trainee`).

### User Story 2: Motivational Dashboard with Zero Star Ratings (P1)
**As a** trainee,  
**I want to** view my upcoming schedule, assigned trainer, monthly reporting status, points, and earned badges,  
**So that** I stay informed and motivated without being subjected to commercial star-rating gamification.
- **AC 2.1**: Displays a warm Islamic greeting in Bangla with the trainee's name.
- **AC 2.2**: Displays next upcoming online/offline class card with date, time, and quick join button.
- **AC 2.3**: Displays monthly field report submission status banner with submission deadline indicator.
- **AC 2.4**: Displays accumulated points counter and earned Islamic achievement badges.
- **AC 2.5 (CRITICAL)**: **STRICTLY ZERO star ratings (⭐) anywhere in the portal.** Performance is measured strictly by points and badges.

### User Story 3: Online Classes & Schedules (P2)
**As a** trainee,  
**I want to** browse live and recorded class schedules and join lectures,  
**So that** I can participate in online training sessions and track my attendance.
- **AC 3.1**: Tabbed view for "আসন্ন ক্লাস" (Upcoming) and "রেকর্ডেড ক্লাস আর্কাইভ" (Recorded Archive).
- **AC 3.2**: Quick join links (Google Meet / Zoom / Custom) and YouTube archive embeds.
- **AC 3.3**: Past attendance records marked with percentage indicator.

### User Story 4: Digital Khutba & Resource Library with Offline Download (P1)
**As an** imam or trainee,  
**I want to** search and filter Friday khutbas and training books and download them for offline use,  
**So that** I can deliver sermons and study in areas with no internet connection.
- **AC 4.1**: Search by keyword and filter by topic/type (`KHUTBA_PDF`, `BOOK_PDF`, `ARTICLE`, `SLIDE_DECK`).
- **AC 4.2**: Instant PDF preview modal.
- **AC 4.3**: "অফলাইন ডাউনলোড" button stores PDF blobs locally in IndexedDB (`localforage`).

### User Story 5: Field Work Submissions & Points Award (P1)
**As a** field trainee,  
**I want to** submit my monthly activities and community dawah reports,  
**So that** the Foundation can monitor progress and credit me with points.
- **AC 5.1**: Form with title, month selector, activity summary, challenges, and photo attachments.
- **AC 5.2**: Automatically awards **+50 points** upon successful submission.
- **AC 5.3**: Offline draft auto-saving with offline sync indicator.

### User Story 6: Notifications Inbox (P2)
**As a** trainee,  
**I want to** receive system announcements, class reminders, and report approval notices,  
**So that** I never miss important events.
- **AC 6.1**: List of notifications with unread indicators and actionable navigation links.
- **AC 6.2**: "সব পঠিত হিসেবে চিহ্নিত করুন" (Mark all as read) and individual read toggles.

### User Story 7: Verifiable Digital Certificates (P2)
**As a** graduated trainee,  
**I want to** view and download my official training certificate with a QR code,  
**So that** I can demonstrate my completion of Foundation courses.
- **AC 7.1**: Certificate card displaying course title, grade, issue date, and trainer signature.
- **AC 7.2**: Verification QR code and printable certificate modal.

### User Story 8: PWA, Large Touch Targets & 3G Low-End Mobile Optimization (P1)
**As a** user on a budget Android phone with slow internet,  
**I want** the application to load quickly, cache assets, and have easy-to-tap buttons,  
**So that** I can use the portal reliably under low connectivity.
- **AC 8.1**: Web App Manifest (`manifest.json`) supporting mobile installation.
- **AC 8.2**: App shell caching with custom offline fallback (`/offline.html`).
- **AC 8.3**: Minimum touch target size of 48×48px for all interactive elements.
- **AC 8.4**: Full operation under throttled 3G profile (750 kbps down, 250 kbps up, 100ms latency).
