# Implementation Plan: 024-recognition-workflows

## 1. Technical Stack & Architecture

- **Backend:** NestJS, TypeScript, Prisma ORM, PostgreSQL, Vitest.
- **Frontend:** Next.js 16 (App Router), React 19, Tailwind CSS (Tokenized Design System), `next-intl` (Bangla locale).
- **Security:** `@Roles` RBAC Guards, CSRF tokens, CSPRNG Magic Tokens, CSV sanitization (Strix standard).

---

## 2. Database Models (`prisma/schema.prisma`)

```prisma
enum AwardCycleStatus {
  DRAFT
  ACTIVE
  COMPLETED
}

model SocialPromotionCard {
  id              String   @id @default(uuid())
  submissionId    String?
  profileId       String
  profile         Profile  @relation(fields: [profileId], references: [id], onDelete: Cascade)
  title           String
  highlightQuote  String
  locationText    String?
  authorName      String
  captionBangla   String
  templateTheme   String   @default("EMERALD_GOLD")
  cardImageUrl    String?
  createdById     String
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  @@index([profileId])
  @@index([createdAt])
}

model AwardCycle {
  id                 String           @id @default(uuid())
  title              String
  year               Int              @default(2026)
  cycleNumber        Int              // 1 (Jan-Apr), 2 (May-Aug), 3 (Sep-Dec)
  status             AwardCycleStatus @default(ACTIVE)
  startDate          DateTime
  endDate            DateTime
  topPerformerCount  Int              @default(10)
  completedAt        DateTime?
  createdById        String
  createdAt          DateTime         @default(now())
  updatedAt          DateTime         @updatedAt

  winners            AwardWinner[]

  @@index([year, cycleNumber])
  @@index([status])
}

model AwardWinner {
  id                  String      @id @default(uuid())
  cycleId             String
  cycle               AwardCycle  @relation(fields: [cycleId], references: [id], onDelete: Cascade)
  profileId           String
  profile             Profile     @relation(fields: [profileId], references: [id], onDelete: Cascade)
  rank                Int         // 1, 2, 3, etc.
  totalPoints         Int
  awardCategory       String      @default("শীর্ষ ইমাম সম্মাননা")
  certificateIssued   Boolean     @default(false)
  certificateNumber   String?
  congratsMessageSent Boolean     @default(false)
  congratsSentAt      DateTime?
  createdAt           DateTime    @default(now())
  updatedAt           DateTime    @updatedAt

  @@unique([cycleId, profileId])
  @@index([cycleId, rank])
}

model ReunionEvent {
  id            String              @id @default(uuid())
  title         String
  year          Int                 @default(2026)
  eventDate     DateTime
  venue         String
  totalCapacity Int                 @default(500)
  status        String              @default("ACTIVE") // ACTIVE, COMPLETED, ARCHIVED
  createdById   String
  createdAt     DateTime            @default(now())
  updatedAt     DateTime            @updatedAt

  invitations   ReunionInvitation[]

  @@index([year])
  @@index([status])
}

model ReunionInvitation {
  id                String       @id @default(uuid())
  reunionId         String
  reunion           ReunionEvent @relation(fields: [reunionId], references: [id], onDelete: Cascade)
  profileId         String
  profile           Profile      @relation(fields: [profileId], references: [id], onDelete: Cascade)
  magicToken        String       @unique
  rsvpStatus        String       @default("PENDING") // PENDING, ATTENDING, DECLINED
  rsvpAt            DateTime?
  seatNumber        String?      // e.g. "A-1", "VIP-05"
  isTopPerformer    Boolean      @default(false)
  specialHonourNote String?
  checkedIn         Boolean      @default(false)
  checkedInAt       DateTime?
  qrToken           String       @unique
  createdAt         DateTime     @default(now())
  updatedAt         DateTime     @updatedAt

  @@unique([reunionId, profileId])
  @@index([reunionId])
  @@index([magicToken])
  @@index([qrToken])
}
```

---

## 3. API Structure & Module (`apps/api/src/recognition/`)

- `recognition.module.ts`: Root module registering `RecognitionService`, `AdminRecognitionController`, `PublicRecognitionController`.
- `dto/recognition.dto.ts`:
  - `GenerateSocialCardDto`
  - `CreateAwardCycleDto`
  - `FinalizeAwardsDto` (mark winners, issue certs, send congrats)
  - `CreateReunionEventDto`
  - `DispatchReunionInvitationsDto`
  - `RespondReunionRsvpDto`
- `recognition.service.ts`:
  - Social card copy generation with hashtags and SVG card preview generator.
  - Performer points aggregation and ranking across the 4-month window.
  - Winner marking, honour certificate generation (`HONOUR-YYYY-XXXX`), and SMS dispatch.
  - Reunion invitation dispatch, seating assignment, RSVP processing, and QR check-in reuse.
- `recognition.controller.ts`:
  - Admin endpoints under `/admin/recognition/...`
  - Public endpoints under `/recognition/reunion/rsvp/:token`

---

## 4. Web Console & Screens (`apps/web/`)

- `/admin/recognition`: Overview of recognition workflows:
  - Tab 1: "সোশ্যাল মিডিয়া প্রমোশন কিট" (Browse submissions, preview card, copy Bangla copy).
  - Tab 2: "চতুর্মাসিক সম্মাননা ও পুরস্কার" (Active/past cycles, leaderboard, one-click award flow).
  - Tab 3: "জে-১১ বাৎসরিক মিলনমেলা" (Reunion management, seating roster, RSVP breakdown, QR scan status).
- `/[locale]/magic/reunion`: Mobile 360px one-tap RSVP screen with VIP badge for top performers, seat number preview, and [উপস্থিত থাকব] / [উপস্থিত হতে পারছি না] buttons.
