const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

async function generatePdf() {
  const outputPath = '/home/mahmud-hasan/Downloads/As-Sunnah_Platform_Phase0-4_Defects_and_Review_Report.pdf';
  
  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>As-Sunnah Foundation Platform - Defects & Review Report</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap');
    
    @page {
      size: A4;
      margin: 16mm 14mm 18mm 14mm;
    }
    
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      color: #1e293b;
      background-color: #ffffff;
      font-size: 9.5pt;
      line-height: 1.45;
    }

    h1, h2, h3, h4 {
      color: #0f172a;
      font-weight: 700;
      page-break-after: avoid;
    }

    h1 {
      font-size: 20pt;
      margin-bottom: 4px;
      letter-spacing: -0.5px;
      color: #064e3b; /* Emerald 900 */
    }

    .subtitle {
      font-size: 11pt;
      color: #475569;
      margin-bottom: 16px;
      font-weight: 500;
    }

    h2 {
      font-size: 13pt;
      margin-top: 22px;
      margin-bottom: 10px;
      padding-bottom: 4px;
      border-bottom: 1.5px solid #064e3b;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    h3 {
      font-size: 10.5pt;
      margin-top: 14px;
      margin-bottom: 6px;
      color: #1e3a8a;
    }

    p {
      margin-bottom: 8px;
    }

    .card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 10px 14px;
      margin-bottom: 12px;
      page-break-inside: avoid;
    }

    .alert-verdict {
      background: #fef2f2;
      border: 1.5px solid #ef4444;
      border-left: 6px solid #dc2626;
      border-radius: 6px;
      padding: 12px 16px;
      margin-bottom: 16px;
      page-break-inside: avoid;
    }

    .alert-verdict h3 {
      color: #991b1b;
      font-size: 12pt;
      margin-top: 0;
      margin-bottom: 4px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .alert-verdict p {
      color: #7f1d1d;
      font-size: 9.5pt;
      margin-bottom: 0;
    }

    .metric-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 16px;
      page-break-inside: avoid;
    }

    .metric-box {
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px;
      text-align: center;
    }

    .metric-val {
      font-size: 15pt;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.1;
    }

    .metric-val.warn {
      color: #dc2626;
    }

    .metric-val.ok {
      color: #059669;
    }

    .metric-lbl {
      font-size: 7.5pt;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #64748b;
      margin-top: 4px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
      font-size: 8.5pt;
      page-break-inside: auto;
    }

    tr {
      page-break-inside: avoid;
      page-break-after: auto;
    }

    th, td {
      padding: 6px 8px;
      text-align: left;
      border: 1px solid #cbd5e1;
      vertical-align: top;
    }

    th {
      background: #0f172a;
      color: #ffffff;
      font-weight: 600;
      font-size: 8pt;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    tbody tr:nth-child(even) {
      background: #f8fafc;
    }

    .badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 7pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .badge-critical {
      background: #fee2e2;
      color: #991b1b;
      border: 1px solid #f87171;
    }

    .badge-high {
      background: #ffedd5;
      color: #9a3412;
      border: 1px solid #fb923c;
    }

    .badge-medium {
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fcd34d;
    }

    .badge-low {
      background: #e2e8f0;
      color: #334155;
      border: 1px solid #94a3b8;
    }

    .badge-done {
      background: #d1fae5;
      color: #065f46;
      border: 1px solid #34d399;
    }

    .badge-partial {
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fbbf24;
    }

    .badge-missing {
      background: #fee2e2;
      color: #991b1b;
      border: 1px solid #f87171;
    }

    code {
      font-family: 'JetBrains Mono', monospace;
      font-size: 8pt;
      background: #f1f5f9;
      color: #0f172a;
      padding: 1px 4px;
      border-radius: 3px;
      border: 1px solid #e2e8f0;
      word-break: break-all;
    }

    pre {
      font-family: 'JetBrains Mono', monospace;
      font-size: 7.5pt;
      background: #0f172a;
      color: #f8fafc;
      padding: 8px 10px;
      border-radius: 4px;
      overflow-x: auto;
      margin-bottom: 8px;
      line-height: 1.35;
    }

    .defect-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-left: 4.5px solid #64748b;
      border-radius: 4px;
      padding: 8px 10px;
      margin-bottom: 8px;
      page-break-inside: avoid;
    }

    .defect-card.critical {
      border-left-color: #dc2626;
      background: #fffafa;
    }

    .defect-card.high {
      border-left-color: #ea580c;
      background: #fffdfa;
    }

    .defect-card.medium {
      border-left-color: #d97706;
    }

    .defect-card.low {
      border-left-color: #64748b;
    }

    .defect-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
    }

    .defect-title {
      font-weight: 700;
      font-size: 9.5pt;
      color: #0f172a;
    }

    .defect-meta {
      font-size: 8pt;
      color: #64748b;
      margin-bottom: 4px;
    }

    .defect-body {
      font-size: 8.5pt;
      color: #334155;
    }

    .defect-field {
      margin-top: 3px;
    }

    .defect-label {
      font-weight: 600;
      color: #475569;
    }

    .page-break {
      page-break-before: always;
    }

    .two-col {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      page-break-inside: avoid;
    }

    .header-info {
      display: flex;
      justify-content: space-between;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 8px;
      margin-bottom: 12px;
      font-size: 8pt;
      color: #64748b;
    }
  </style>
</head>
<body>

  <!-- HEADER -->
  <div class="header-info">
    <span><strong>As-Sunnah Foundation</strong> • Event Management & Post-Training Platform</span>
    <span>Independent Technical Audit • Date: November 20, 2026</span>
  </div>

  <h1>Quality, Security & Requirements Gap Audit</h1>
  <div class="subtitle">Exhaustive Review of Phase 0 through Phase 4 Implementations</div>

  <!-- VERDICT BANNER -->
  <div class="alert-verdict">
    <h3>Overall Verdict: NOT READY FOR PHASE 5</h3>
    <p>The platform must NOT proceed into autonomous Phase 5 scheduling and background jobs until Batch 1 (Critical Security & Data Loss) and Batch 2 (High Priority Architecture & Quality) defects are fully remediated. Immediate risks include public account takeover via unguarded endpoints, permanent certificate loss on profile merge, and plaintext credential storage.</p>
  </div>

  <!-- METRIC TILES -->
  <div class="metric-grid">
    <div class="metric-box">
      <div class="metric-val">70.0%</div>
      <div class="metric-lbl">Completeness (14/30)</div>
    </div>
    <div class="metric-box">
      <div class="metric-val warn">1.5 / 5.0</div>
      <div class="metric-lbl">Security Score</div>
    </div>
    <div class="metric-box">
      <div class="metric-val warn">2.7 / 5.0</div>
      <div class="metric-lbl">Code Quality</div>
    </div>
    <div class="metric-box">
      <div class="metric-val warn">29 Defects</div>
      <div class="metric-lbl">8 Crit • 7 High • 10 Med • 4 Low</div>
    </div>
  </div>

  <!-- EXECUTIVE SUMMARY -->
  <h2>1. Executive Summary & Review Findings</h2>
  <p>
    An independent senior staff engineer, security auditor, and QA lead performed a thorough read-only investigation across all artifacts and code built from <strong>Phase 0 to Phase 4</strong>. The platform demonstrates substantial real-world accomplishments, including a 300-applicant full-lifecycle E2E simulation passing in 2.4 minutes, timing-safe HMAC signed URLs, Bengali TrueType ligature rendering, and 30-day sliding device sessions. 
  </p>
  <p>
    However, the system currently harbors <strong>29 cataloged defects</strong>, including 8 Critical and 7 High-severity vulnerabilities that compromise system confidentiality, integrity, and authorization boundaries:
  </p>
  
  <div class="two-col">
    <div class="card">
      <h3 style="margin-top:0; color:#dc2626;">Critical Security Holes</h3>
      <ul style="padding-left:14px; font-size:8.5pt;">
        <li><strong>Unguarded Admin Endpoints:</strong> <code>/magic-link/generate</code>, <code>/revoke-all</code>, and <code>/certificates/:id/revoke</code> have no auth guards.</li>
        <li><strong>Plaintext Credentials:</strong> Active 6-digit OTP codes and 30-day device tokens stored in plaintext in PostgreSQL.</li>
        <li><strong>Token Hash Bypass:</strong> Querying <code>where: { tokenHash: rawToken }</code> allows direct login using leaked hashes without raw secrets.</li>
        <li><strong>Resource IDOR:</strong> Arbitrary <code>profileId</code> accepted on signed URL generation.</li>
      </ul>
    </div>
    <div class="card">
      <h3 style="margin-top:0; color:#ea580c;">Data Integrity & Concurrency Flaws</h3>
      <ul style="padding-left:14px; font-size:8.5pt;">
        <li><strong>Certificate Loss on Merge:</strong> <code>mergeProfiles</code> cascade-deletes source certificates without a database transaction.</li>
        <li><strong>Form Submission Race Condition:</strong> Missing unique constraint on <code>(formVersionId, profileId)</code> allows duplicate entries.</li>
        <li><strong>Offline Gate Sync Metric Failure:</strong> Check-in sync inserts attendance records but fails to increment <code>Event.attendeeCount</code>.</li>
        <li><strong>Staff Star Leak:</strong> Trainee profile endpoints leak confidential 1–5 star ratings.</li>
      </ul>
    </div>
  </div>

  <!-- TEST EXECUTION -->
  <h2>2. Automated Test & Build Execution Statistics</h2>
  <table>
    <thead>
      <tr>
        <th>Verification Suite</th>
        <th>Command</th>
        <th>Result</th>
        <th>Summary & Evidence</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Backend Vitest Tests</strong></td>
        <td><code>cd apps/api && npx vitest run</code></td>
        <td><span class="badge badge-done">PASS (100%)</span></td>
        <td><strong>205 / 205 passed</strong> across 24 suites in 4.14s (certificates, crypto, OTP, sessions, resources).</td>
      </tr>
      <tr>
        <td><strong>Playwright E2E Tests</strong></td>
        <td><code>cd apps/web && npx playwright test</code></td>
        <td><span class="badge badge-done">PASS (100%)</span></td>
        <td><strong>29 / 29 passed</strong> in 2.4 minutes (300 applicants lifecycle, 3G mobile PWA, magic link, QR pass).</td>
      </tr>
      <tr>
        <td><strong>API TypeScript</strong></td>
        <td><code>cd apps/api && npx tsc --noEmit</code></td>
        <td><span class="badge badge-done">PASS</span></td>
        <td>0 type errors within NestJS source code.</td>
      </tr>
      <tr>
        <td><strong>Web TypeScript</strong></td>
        <td><code>cd apps/web && npx tsc --noEmit</code></td>
        <td><span class="badge badge-done">PASS</span></td>
        <td>0 type errors within Next.js source code.</td>
      </tr>
      <tr>
        <td><strong>Next.js Production Build</strong></td>
        <td><code>turbo run build</code></td>
        <td><span class="badge badge-done">PASS</span></td>
        <td>Next.js 16.4.6 compiled 39 routes in 5.86s.</td>
      </tr>
      <tr>
        <td><strong>Monorepo ESLint</strong></td>
        <td><code>npm run lint</code></td>
        <td><span class="badge badge-missing">FAIL (95 issues)</span></td>
        <td>70 errors & 25 warnings in <code>apps/web</code> (<code>any</code> types, React hook dependencies).</td>
      </tr>
      <tr>
        <td><strong>Root Workspace TypeScript</strong></td>
        <td><code>npx tsc --noEmit</code></td>
        <td><span class="badge badge-missing">FAIL (396 errors)</span></td>
        <td>Root <code>tsconfig.json</code> lacks <code>experimentalDecorators</code>; <code>packages/shared</code> lacks config.</td>
      </tr>
      <tr>
        <td><strong>Dependency Security Audit</strong></td>
        <td><code>npm audit</code></td>
        <td><span class="badge badge-missing">FAIL (27 flaws)</span></td>
        <td>5 High vulnerabilities (<code>effect</code> ReDoS, <code>serialize-javascript</code> RCE/XSS in workbox).</td>
      </tr>
      <tr>
        <td><strong>GitHub Actions CI</strong></td>
        <td><code>.github/workflows/ci.yml</code></td>
        <td><span class="badge badge-missing">BROKEN</span></td>
        <td>Fails on lint; lacks automated unit test and Playwright E2E execution steps.</td>
      </tr>
      <tr>
        <td><strong>Git Version Control</strong></td>
        <td><code>git status / git log</code></td>
        <td><span class="badge badge-partial">0 COMMITS</span></td>
        <td>Initial commit pending; <code>.gitignore</code> misses <code>uploads/</code> and <code>.turbo/</code>.</td>
      </tr>
    </tbody>
  </table>

  <div class="page-break"></div>

  <!-- REQUIREMENTS COMPLETENESS (PART A) -->
  <h2>3. Requirements Completeness Matrix (Phases 0 to 4)</h2>
  <p>Status breakdown across the 30 numbered phase specifications: <strong>14 Done (46.7%), 15 Partial (50.0%), 1 Missing (3.3%)</strong>.</p>
  
  <table>
    <thead>
      <tr>
        <th style="width:50px;">ID</th>
        <th style="width:180px;">Requirement Description</th>
        <th style="width:70px;">Status</th>
        <th>Code Evidence & Existing Capabilities</th>
        <th>Identified Gap / Missing Work</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>0.1</strong></td>
        <td>Backlog Definition</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>BACKLOG.md</code>, <code>BACKLOG.csv</code></td>
        <td>Complete epic and user story inventory documented.</td>
      </tr>
      <tr>
        <td><strong>0.2</strong></td>
        <td>Bangla Design System & Wireframes</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>DESIGN_SYSTEM.md</code>, <code>design/</code></td>
        <td>Colors, typography tokens, layout specifications documented.</td>
      </tr>
      <tr>
        <td><strong>0.3</strong></td>
        <td>ERD, Schema, OpenAPI, ADRs</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>docs/erd.md</code>, <code>prisma/schema.prisma</code>, <code>docs/adr/</code></td>
        <td><code>docs/openapi.skeleton.yaml</code> is obsolete (contains only 6 routes; lacks Phases 1-4).</td>
      </tr>
      <tr>
        <td><strong>0.4</strong></td>
        <td>Spikes (Hijri, Prayer, SMS, PDF, Photo)</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>spikes/pdf/</code>, <code>spikes/photos/</code>, <code>spikes/sms/</code></td>
        <td>Spikes for Hijri calendar and prayer times are missing from <code>spikes/</code>.</td>
      </tr>
      <tr>
        <td><strong>0.5</strong></td>
        <td>Decisions, Plan & Risk Register</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>PLAN.md</code>, <code>HANDOFF.md</code></td>
        <td>Development phases and risk mitigation plans documented.</td>
      </tr>
      <tr>
        <td><strong>1.1</strong></td>
        <td>Monorepo, CI/CD & Environment</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>package.json</code>, <code>turbo.json</code>, <code>docker-compose.yml</code></td>
        <td>0 git commits; CI fails on lint & omits tests; <code>.env.example</code> lists only 1 variable.</td>
      </tr>
      <tr>
        <td><strong>1.2</strong></td>
        <td>Bangladesh Geo Hierarchy Seed</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>prisma/seed.ts</code>, <code>prisma/data/hierarchy.json</code></td>
        <td>Union level is completely omitted from both JSON seed data and database.</td>
      </tr>
      <tr>
        <td><strong>1.3</strong></td>
        <td>Admin Auth (Argon2id, TOTP, RBAC)</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/api/src/auth/</code>, <code>schema.prisma</code></td>
        <td><code>AdminUser</code> has no password column; login endpoint and TOTP are unimplemented.</td>
      </tr>
      <tr>
        <td><strong>1.4</strong></td>
        <td>Notification Service (SMS, SMTP, Queue)</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/api/src/notification/</code>, <code>smtp.adapter.ts</code></td>
        <td>SSL Wireless adapter is an un-wired mock; Unicode concatenated SMS undercounts segments.</td>
      </tr>
      <tr>
        <td><strong>1.5</strong></td>
        <td>Profile Registry & Merge Logic</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/api/src/profile/profile.service.ts</code></td>
        <td>Merge cascade-deletes certificates without transaction; controller lacks dryRun param.</td>
      </tr>
      <tr>
        <td><strong>1.6</strong></td>
        <td>Admin Shell & Navigation</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/web/app/admin/layout.tsx</code></td>
        <td>Admin shell exists, but <code>/admin</code> root and <code>/admin/users</code> return 404 Not Found.</td>
      </tr>
      <tr>
        <td><strong>2.1</strong></td>
        <td>Public Site Base (Bangla, next-intl)</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>apps/web/i18n/request.ts</code>, <code>newsletter.controller.ts</code></td>
        <td>Bengali default locale, next-intl middleware, newsletter functional.</td>
      </tr>
      <tr>
        <td><strong>2.2</strong></td>
        <td>Events Lifecycle & Auto-Notice</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/api/src/events/events.service.ts</code></td>
        <td>Lifecycle and auto-move to past work; auto-notice creation on publish is missing.</td>
      </tr>
      <tr>
        <td><strong>2.3</strong></td>
        <td>Admin Content Management</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/web/app/admin/events/</code></td>
        <td>Event management built; notices, blog, and gallery management missing from admin.</td>
      </tr>
      <tr>
        <td><strong>2.4</strong></td>
        <td>Public Pages (Home, About, Notice, Blog)</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/web/app/[locale]/</code></td>
        <td>Notice, Blog, Contact, About are 10-line placeholder stubs; Contact form doesn't save.</td>
      </tr>
      <tr>
        <td><strong>2.5</strong></td>
        <td>Calendar & Upcoming/Past Pages</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>events/calendar/page.tsx</code>, <code>archive/page.tsx</code></td>
        <td>Upcoming page missing standalone view; past events page contains hardcoded English.</td>
      </tr>
      <tr>
        <td><strong>2.6</strong></td>
        <td>SEO, Performance & Accessibility</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>manifest.json</code>, <code>Hero.tsx</code></td>
        <td>PWA manifest configured; security headers/CSP missing; static countdown timer.</td>
      </tr>
      <tr>
        <td><strong>3.1</strong></td>
        <td>Dynamic Form Builder</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>apps/api/src/forms/forms.service.ts</code></td>
        <td><code>FormDefinition</code>, <code>FormVersion</code> JSONB schema and versioning functional.</td>
      </tr>
      <tr>
        <td><strong>3.2</strong></td>
        <td>Apply Without Login & OTP Autofill</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>apps/api/src/forms/</code>, <code>submission.spec.ts</code></td>
        <td>Public submission, profile deduplication by phone, OTP autofill verified.</td>
      </tr>
      <tr>
        <td><strong>3.3</strong></td>
        <td>Smart Screening (Age, Education, Quota)</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/api/src/screening/criteria.service.ts</code></td>
        <td>AND/OR conditions evaluated; district quota, past participation, and waitlist missing.</td>
      </tr>
      <tr>
        <td><strong>3.4</strong></td>
        <td>Selection, Bulk SMS & QR Passes</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>apps/api/src/screening/screening.service.ts</code></td>
        <td>Rank selection by seats, digital QR tokens, sandbox SMS verified in simulation.</td>
      </tr>
      <tr>
        <td><strong>3.5</strong></td>
        <td>Check-in PWA & Offline Queue</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>apps/web/app/[locale]/check-in/page.tsx</code></td>
        <td>Offline queue with localforage works; sync does not update event attendee count.</td>
      </tr>
      <tr>
        <td><strong>3.6</strong></td>
        <td>Applications Dashboard & Reports</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>events-management.controller.ts</code></td>
        <td>UTF-8 CSV & HTML streaming exports for applicants and attendance functional.</td>
      </tr>
      <tr>
        <td><strong>3.7</strong></td>
        <td>End-to-End Simulation Tests</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>tests/complete-event-lifecycle.spec.ts</code></td>
        <td>300-applicant simulation passing end-to-end in Playwright.</td>
      </tr>
      <tr>
        <td><strong>4.1</strong></td>
        <td>Identity, Sessions & Step-up OTP</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>device-session.service.ts</code>, <code>otp.service.ts</code></td>
        <td>Single profile per mobile, 30-day sliding sessions, 10-minute step-up OTP working.</td>
      </tr>
      <tr>
        <td><strong>4.2</strong></td>
        <td>Smart Magic Link Engine</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/api/src/magic-link/</code></td>
        <td>256-bit entropy, atomic consumption; generation endpoint unguarded; hash bypass flaw.</td>
      </tr>
      <tr>
        <td><strong>4.3</strong></td>
        <td>Resource Library & Signed URLs</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/api/src/resource/</code></td>
        <td>Chunked upload, HMAC signed URLs, Khutba calendar; signed URL lacks auth (IDOR).</td>
      </tr>
      <tr>
        <td><strong>4.4</strong></td>
        <td>Trainee Portal PWA (Bangla)</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/web/app/[locale]/trainee/</code></td>
        <td>Mobile-first layout; points/badges use hard-coded mock data; Rickroll video URLs.</td>
      </tr>
      <tr>
        <td><strong>4.5</strong></td>
        <td>Certificates (PDF + QR Verify)</td>
        <td><span class="badge badge-partial">Partial</span></td>
        <td><code>apps/api/src/certificate/</code>, <code>/verify/<number></code></td>
        <td>Bengali conjunct PDF & verification page work; admin certificate endpoints unguarded.</td>
      </tr>
      <tr>
        <td><strong>4.6</strong></td>
        <td>Automatic Onboarding & Backfill</td>
        <td><span class="badge badge-done">Done</span></td>
        <td><code>trainee-onboarding.service.ts</code>, <code>/admin/backfill</code></td>
        <td>Idempotent onboarding SMS/magic link dispatch & cohort gating verified.</td>
      </tr>
    </tbody>
  </table>

  <div class="page-break"></div>

  <!-- DEFECTS CATALOG (PART D) -->
  <h2>4. Detailed Defects Catalog (All 29 Identified Issues)</h2>
  <p>Comprehensive technical breakdown of all 29 vulnerabilities, race conditions, and quality defects:</p>

  <h3 style="color:#991b1b; font-size:11pt; border-bottom:1px solid #f87171; padding-bottom:3px; margin-top:10px;">Critical Severity Defects (8 Items - High Risk)</h3>

  <!-- SEC-01 -->
  <div class="defect-card critical">
    <div class="defect-header">
      <span class="defect-title">SEC-01: Public Unauthenticated Magic Link Generation & Revocation</span>
      <span class="badge badge-critical">Critical</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> AuthZ / Magic Link Engine • <strong>Prompt ID:</strong> 4.2 • <strong>Effort:</strong> Small (S)</div>
    <div class="defect-body">
      <code>apps/api/src/magic-link/magic-link.controller.ts:110-123</code><br/>
      <code>POST /magic-link/generate</code> and <code>POST /magic-link/revoke-all</code> lack <code>@UseGuards</code> or <code>@Roles</code> decorators. Any anonymous user can generate a valid 30-day session token for any mobile number.
      <div class="defect-field"><span class="defect-label">Impact:</span> Complete authentication bypass allowing arbitrary account takeover.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Add <code>@UseGuards(JwtAuthGuard, RolesGuard)</code> and <code>@Roles('admin')</code>.</div>
    </div>
  </div>

  <!-- SEC-02 -->
  <div class="defect-card critical">
    <div class="defect-header">
      <span class="defect-title">SEC-02: Direct Token Hash Fallback in Magic Link Authentication</span>
      <span class="badge badge-critical">Critical</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> Magic Link Security • <strong>Prompt ID:</strong> 4.2 • <strong>Effort:</strong> Small (S)</div>
    <div class="defect-body">
      <code>apps/api/src/magic-link/magic-link.service.ts:162-175, 280-285</code><br/>
      Both <code>consumeMagicLink</code> and <code>inspectMagicLink</code> query <code>where: { tokenHash: dto.token }</code>. If an attacker reads a token hash from the database, backups, or logs, they can submit the hash directly to authenticate.
      <div class="defect-field"><span class="defect-label">Impact:</span> Defeats token hashing at rest; compromises account security on database read leak.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Remove fallback query; query strictly by <code>where: { tokenHash: this.hashToken(dto.token) }</code>.</div>
    </div>
  </div>

  <!-- SEC-03 -->
  <div class="defect-card critical">
    <div class="defect-header">
      <span class="defect-title">SEC-03: Unguarded Certificate Management, Issuance & Revocation</span>
      <span class="badge badge-critical">Critical</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> AuthZ / Certificates • <strong>Prompt ID:</strong> 4.5 • <strong>Effort:</strong> Small (S)</div>
    <div class="defect-body">
      <code>apps/api/src/certificate/certificate.controller.ts:71-133</code><br/>
      Endpoints <code>GET /certificates</code>, <code>POST /certificates/bulk-issue</code>, <code>POST /certificates/:id/revoke</code>, and template CRUD endpoints lack authorization guards.
      <div class="defect-field"><span class="defect-label">Impact:</span> Anonymous actors can revoke legitimate certificates, delete templates, or dump attendee certificate records.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Add <code>@UseGuards(JwtAuthGuard, RolesGuard)</code> and <code>@Roles('admin')</code>. Keep <code>/verify/:number</code> public.</div>
    </div>
  </div>

  <!-- SEC-04 -->
  <div class="defect-card critical">
    <div class="defect-header">
      <span class="defect-title">SEC-04: Unguarded Event Completion, Participant Completion & Backfill</span>
      <span class="badge badge-critical">Critical</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> AuthZ / Check-in & Onboarding • <strong>Prompt ID:</strong> 3.5 / 4.6 • <strong>Effort:</strong> Small (S)</div>
    <div class="defect-body">
      <code>apps/api/src/check-in/check-in.controller.ts:21-48</code><br/>
      <code>POST /check-in/:eventId/complete</code>, <code>POST /check-in/:eventId/participants/:profileId/complete</code>, and <code>POST /check-in/backfill</code> lack authorization guards.
      <div class="defect-field"><span class="defect-label">Impact:</span> Anonymous users can prematurely close active events and trigger mass SMS/email onboarding blasts.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Apply <code>@UseGuards(JwtAuthGuard, RolesGuard)</code> and <code>@Roles('admin')</code>.</div>
    </div>
  </div>

  <!-- SEC-05 -->
  <div class="defect-card critical">
    <div class="defect-header">
      <span class="defect-title">SEC-05: Internal Staff Star Ratings & Red Flags Leaked to Trainees</span>
      <span class="badge badge-critical">Critical</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> Data Privacy / Scoring • <strong>Prompt ID:</strong> 1.3 / 4.1 • <strong>Effort:</strong> Small (S)</div>
    <div class="defect-body">
      <code>apps/api/src/trainee/trainee.controller.ts:98-107, 252-273</code><br/>
      <code>GET /trainee/profile</code> and <code>GET /trainee/export-data</code> return the raw <code>Profile</code> entity directly, exposing confidential 1–5 staff <code>stars</code> and <code>red_flag</code> markers to trainees.
      <div class="defect-field"><span class="defect-label">Impact:</span> Violates core privacy rule ("Stars are internal only and NEVER exposed to trainees").</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Exclude <code>stars</code> and <code>red_flag</code> via Prisma select or DTO serialization sanitizer.</div>
    </div>
  </div>

  <!-- SEC-06 -->
  <div class="defect-card critical">
    <div class="defect-header">
      <span class="defect-title">SEC-06: Resource IDOR via Arbitrary Profile ID Acceptance</span>
      <span class="badge badge-critical">Critical</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> AuthZ / Resource Security • <strong>Prompt ID:</strong> 4.3 • <strong>Effort:</strong> Small (S)</div>
    <div class="defect-body">
      <code>apps/api/src/resource/resource.controller.ts:144-150, 180-196</code><br/>
      <code>GET /resources/trainee/library</code> and <code>POST /resources/:id/signed-url</code> accept an unvalidated <code>profileId</code> parameter without requiring authentication or ownership checks.
      <div class="defect-field"><span class="defect-label">Impact:</span> Any user can query private materials and generate signed download links for any trainee.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Apply <code>@UseGuards(TraineeAuthGuard)</code> and enforce <code>profileId = req.user.userId</code>.</div>
    </div>
  </div>

  <!-- SEC-07 -->
  <div class="defect-card critical">
    <div class="defect-header">
      <span class="defect-title">SEC-07: Plaintext Storage of Active OTP Codes & 30-Day Device Sessions</span>
      <span class="badge badge-critical">Critical</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> Cryptography / Credentials • <strong>Prompt ID:</strong> 4.1 / 4.2 • <strong>Effort:</strong> Medium (M)</div>
    <div class="defect-body">
      <code>prisma/schema.prisma:346, 361</code>; <code>apps/api/src/otp/otp.service.ts:117, 164</code><br/>
      Raw 6-digit OTP codes and 64-character hex device session tokens are stored unhashed in PostgreSQL. Furthermore, <code>otp.code !== code</code> uses non-timing-safe comparison.
      <div class="defect-field"><span class="defect-label">Impact:</span> Database leaks expose all active trainee sessions; timing side-channel allows OTP brute-forcing.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Store SHA-256 hashes of OTPs and session tokens; compare with <code>crypto.timingSafeEqual</code>.</div>
    </div>
  </div>

  <!-- DATA-01 -->
  <div class="defect-card critical">
    <div class="defect-header">
      <span class="defect-title">DATA-01: Permanent Certificate Loss on Profile Merge Outside Transaction</span>
      <span class="badge badge-critical">Critical</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> Data Integrity / Profiles • <strong>Prompt ID:</strong> 1.5 • <strong>Effort:</strong> Medium (M)</div>
    <div class="defect-body">
      <code>apps/api/src/profile/profile.service.ts:222-297</code>; <code>prisma/schema.prisma:630</code><br/>
      <code>mergeProfiles</code> deletes the source profile. Because <code>Certificate.profileId</code> has <code>onDelete: Cascade</code>, deleting the profile wipes all earned certificates. The merge also executes outside a database transaction.
      <div class="defect-field"><span class="defect-label">Impact:</span> Irreversible loss of graduate credentials; partial failure corrupts profile records.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Reassign <code>Certificate</code>, <code>MagicLink</code>, and <code>ResourceAccess</code> records to target profile and wrap in <code>prisma.$transaction</code>.</div>
    </div>
  </div>

  <div class="page-break"></div>

  <h3 style="color:#ea580c; font-size:11pt; border-bottom:1px solid #fb923c; padding-bottom:3px; margin-top:10px;">High Severity Defects (7 Items - Architecture & Core Flows)</h3>

  <!-- DATA-02 -->
  <div class="defect-card high">
    <div class="defect-header">
      <span class="defect-title">DATA-02: FormSubmission Missing Database Unique Constraint</span>
      <span class="badge badge-high">High</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> Concurrency / Applications • <strong>Prompt ID:</strong> 3.1 / 3.2 • <strong>Effort:</strong> Medium (M)</div>
    <div class="defect-body">
      <code>prisma/schema.prisma:123-134</code>; <code>apps/api/src/forms/forms.service.ts:39-61</code><br/>
      <code>FormSubmission</code> lacks a composite unique constraint on <code>(formVersionId, profileId)</code>. Parallel requests bypass the application-level check and insert duplicate submissions.
      <div class="defect-field"><span class="defect-label">Impact:</span> Duplicate applications, wasted seat allocations, and multiple QR passes under concurrent traffic.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Add <code>@@unique([formVersionId, profileId])</code> in schema and handle Prisma error <code>P2002</code>.</div>
    </div>
  </div>

  <!-- DATA-03 -->
  <div class="defect-card high">
    <div class="defect-header">
      <span class="defect-title">DATA-03: Offline Gate Check-in Sync Fails to Update Attendance Count</span>
      <span class="badge badge-high">High</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> Data Integrity / Gate Sync • <strong>Prompt ID:</strong> 3.5 / 3.6 • <strong>Effort:</strong> Medium (M)</div>
    <div class="defect-body">
      <code>apps/api/src/check-in/sync.service.ts:11-21</code><br/>
      <code>SyncService.sync</code> inserts check-in batches using <code>createMany</code>, but never increments <code>Event.attendeeCount</code> or updates <code>EventInvitation</code> status to <code>ATTENDED</code>.
      <div class="defect-field"><span class="defect-label">Impact:</span> Official reports show 0 attendees for offline check-ins; attendees are blocked from certificate generation.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Increment <code>Event.attendeeCount</code> and mark invitations as <code>ATTENDED</code> inside a transaction.</div>
    </div>
  </div>

  <!-- SEC-08 -->
  <div class="defect-card high">
    <div class="defect-header">
      <span class="defect-title">SEC-08: Unvalidated Custom Form Answers (JSONB) & Lack of Rate Limiting</span>
      <span class="badge badge-high">High</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> API Security / Validation • <strong>Prompt ID:</strong> 3.1 / 3.2 • <strong>Effort:</strong> Medium (M)</div>
    <div class="defect-body">
      <code>apps/api/src/forms/forms.controller.ts:33-36</code>; <code>apps/api/src/forms/forms.service.ts:23-61</code><br/>
      <code>POST /forms/submit</code> accepts <code>data: any</code> without validating submitted keys/types against <code>formVersion.schema</code>. Endpoint lacks rate-limiting and bot protection.
      <div class="defect-field"><span class="defect-label">Impact:</span> Malicious bots can flood database with arbitrary oversized JSON payloads and corrupt screening logic.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Validate submitted JSON against form version schema; implement IP/phone submission throttling.</div>
    </div>
  </div>

  <!-- BUG-01 -->
  <div class="defect-card high">
    <div class="defect-header">
      <span class="defect-title">BUG-01: Admin Authentication Flow Completely Unimplemented</span>
      <span class="badge badge-high">High</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> Auth / Admin Shell • <strong>Prompt ID:</strong> 1.3 / 1.6 • <strong>Effort:</strong> Large (L)</div>
    <div class="defect-body">
      <code>apps/api/src/auth/auth.service.ts</code>; <code>prisma/schema.prisma:62-73</code>; <code>apps/web/app/admin/page.tsx</code><br/>
      <code>AdminUser</code> model lacks a password column. No <code>/auth/admin/login</code> endpoint exists. TOTP 2FA is an uncalled stub, and navigating to <code>/admin</code> yields HTTP 404.
      <div class="defect-field"><span class="defect-label">Impact:</span> Administrators cannot log in or manage the system securely without manual database hacking.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Add <code>passwordHash</code>, implement Argon2id login with lockout & TOTP, and build <code>/admin/page.tsx</code>.</div>
    </div>
  </div>

  <!-- BUG-02 -->
  <div class="defect-card high">
    <div class="defect-header">
      <span class="defect-title">BUG-02: Public Notice, Blog, Contact & About Pages are 10-Line Stubs</span>
      <span class="badge badge-high">High</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> Frontend / Public Site • <strong>Prompt ID:</strong> 2.3 / 2.4 • <strong>Effort:</strong> Medium (M)</div>
    <div class="defect-body">
      <code>apps/web/app/[locale]/notice/page.tsx</code>, <code>blog/page.tsx</code>, <code>contact/page.tsx</code><br/>
      Public routes contain static placeholder stubs. <code>ContactForm.tsx</code> does not call any API; inquiries are never persisted. <code>NoticeService</code> in backend is orphaned.
      <div class="defect-field"><span class="defect-label">Impact:</span> Public visitors cannot read official notices, view blog posts, or contact the foundation.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Register <code>NoticeModule</code> in <code>AppModule</code>; build real content views; wire contact form to API.</div>
    </div>
  </div>

  <!-- BUG-03 -->
  <div class="defect-card high">
    <div class="defect-header">
      <span class="defect-title">BUG-03: Monorepo ESLint Fails (95 Problems) & CI Workflow Broken</span>
      <span class="badge badge-high">High</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> DevOps / Code Quality • <strong>Prompt ID:</strong> 1.1 / 2.6 • <strong>Effort:</strong> Medium (M)</div>
    <div class="defect-body">
      <code>npm run lint</code> (70 errors, 25 warnings in <code>apps/web</code>); <code>.github/workflows/ci.yml:14-17</code><br/>
      Pervasive <code>any</code> usage and unhandled React effect dependencies. CI workflow runs only <code>npm run lint</code> (which fails) and executes 0 automated test suites.
      <div class="defect-field"><span class="defect-label">Impact:</span> Pull request automation broken; regressions slip into main undetected.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Resolve ESLint errors in <code>apps/web</code>; add Vitest and Playwright test steps to CI workflow.</div>
    </div>
  </div>

  <!-- BUG-04 -->
  <div class="defect-card high">
    <div class="defect-header">
      <span class="defect-title">BUG-04: Hardcoded Mock Gamification Data & Rickroll Video URLs</span>
      <span class="badge badge-high">High</span>
    </div>
    <div class="defect-meta"><strong>Area:</strong> Trainee Portal / Media • <strong>Prompt ID:</strong> 4.4 • <strong>Effort:</strong> Medium (M)</div>
    <div class="defect-body">
      <code>apps/api/src/trainee/trainee.service.ts:48-152, 504, 514</code><br/>
      Points, badges, and attendance return static in-memory constants. Class video responses return hardcoded Rickroll YouTube links (<code>dQw4w9WgXcQ</code>).
      <div class="defect-field"><span class="defect-label">Impact:</span> Trainees see fake gamification data; educational video links are invalid and unprofessional.</div>
      <div class="defect-field"><span class="defect-label">Recommended Fix:</span> Back points and badges with database entities; replace mock YouTube IDs with valid stream IDs.</div>
    </div>
  </div>

  <div class="page-break"></div>

  <h3 style="color:#d97706; font-size:11pt; border-bottom:1px solid #fcd34d; padding-bottom:3px; margin-top:10px;">Medium & Low Severity Defects (14 Items - Polish, Infra & Edge Cases)</h3>

  <table>
    <thead>
      <tr>
        <th style="width:65px;">ID</th>
        <th style="width:60px;">Sev</th>
        <th style="width:140px;">Area</th>
        <th>Description & Impact</th>
        <th style="width:170px;">Recommended Fix</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>BUG-05</strong></td>
        <td><span class="badge badge-medium">Med</span></td>
        <td>Geo Hierarchy</td>
        <td>Bangladesh geo hierarchy seed completely omits the Union level. Breaks union-level applicant targeting.</td>
        <td>Extend <code>hierarchy.json</code> with union dataset and seed into database.</td>
      </tr>
      <tr>
        <td><strong>BUG-06</strong></td>
        <td><span class="badge badge-medium">Med</span></td>
        <td>Screening Engine</td>
        <td>CriteriaService lacks district quotas, past participation checks, waitlist assignments, and override logs.</td>
        <td>Implement quota counters and past event checks in <code>criteria.service.ts</code>.</td>
      </tr>
      <tr>
        <td><strong>BUG-07</strong></td>
        <td><span class="badge badge-medium">Med</span></td>
        <td>Scalability</td>
        <td>In-memory Maps for failed attempts, OTP cooldowns, and chunk sessions break under multi-instance clustering.</td>
        <td>Migrate in-memory state maps to Redis with TTL expiration.</td>
      </tr>
      <tr>
        <td><strong>BUG-08</strong></td>
        <td><span class="badge badge-medium">Med</span></td>
        <td>Infrastructure</td>
        <td>Docker Compose PostgreSQL service lacks persistent data volume; container restart wipes database.</td>
        <td>Add <code>postgres_data:/var/lib/postgresql/data</code> volume in <code>docker-compose.yml</code>.</td>
      </tr>
      <tr>
        <td><strong>BUG-09</strong></td>
        <td><span class="badge badge-medium">Med</span></td>
        <td>Configuration</td>
        <td><code>.env.example</code> lists only 1 variable; hardcoded fallback secret literals exist in source code.</td>
        <td>Populate all 16 variables in <code>.env.example</code> and remove secret fallback strings.</td>
      </tr>
      <tr>
        <td><strong>BUG-10</strong></td>
        <td><span class="badge badge-medium">Med</span></td>
        <td>Web Security</td>
        <td>Missing Helmet, CSP, HSTS headers; permissive CORS wildcard in NestJS backend.</td>
        <td>Enable <code>helmet()</code> middleware in API; configure CSP/HSTS in <code>next.config.ts</code>.</td>
      </tr>
      <tr>
        <td><strong>BUG-11</strong></td>
        <td><span class="badge badge-medium">Med</span></td>
        <td>Frontend / i18n</td>
        <td>Hero countdown is permanently static (00:00:00); hardcoded English strings on archive and contact pages.</td>
        <td>Implement dynamic countdown; extract portal strings into <code>bn.json</code>.</td>
      </tr>
      <tr>
        <td><strong>BUG-12</strong></td>
        <td><span class="badge badge-medium">Med</span></td>
        <td>Upload Security</td>
        <td>Chunked upload initiation accepts arbitrary file size and MIME type without ceiling or whitelist.</td>
        <td>Enforce 50MB ceiling and strict MIME allowlist (application/pdf, image/jpeg).</td>
      </tr>
      <tr>
        <td><strong>DEV-01</strong></td>
        <td><span class="badge badge-medium">Med</span></td>
        <td>DevOps / Git</td>
        <td>Git repository has 0 commits; <code>.gitignore</code> omits <code>uploads/</code> and <code>.turbo/</code> caches.</td>
        <td>Perform initial git commit; add <code>uploads/</code> and <code>.turbo/</code> to <code>.gitignore</code>.</td>
      </tr>
      <tr>
        <td><strong>SEC-09</strong></td>
        <td><span class="badge badge-medium">Med</span></td>
        <td>Data Privacy</td>
        <td>User-uploaded field work photos retain camera EXIF metadata and GPS coordinates.</td>
        <td>Integrate <code>sharp</code> pipeline to strip EXIF data before saving public photos.</td>
      </tr>
      <tr>
        <td><strong>BUG-13</strong></td>
        <td><span class="badge badge-low">Low</span></td>
        <td>Notification</td>
        <td>Unicode multi-part SMS calculation divides by 70 instead of 67, undercounting billing segments.</td>
        <td>Update <code>calculateSegments</code> to use 67 characters for multi-part Unicode.</td>
      </tr>
      <tr>
        <td><strong>BUG-14</strong></td>
        <td><span class="badge badge-low">Low</span></td>
        <td>Build System</td>
        <td>Root <code>tsconfig.json</code> lacks <code>experimentalDecorators</code>; <code>packages/shared</code> has no tsconfig.</td>
        <td>Add tsconfig to packages/shared; enable decorators in root config.</td>
      </tr>
      <tr>
        <td><strong>BUG-15</strong></td>
        <td><span class="badge badge-low">Low</span></td>
        <td>Code Hygiene</td>
        <td>Scratch scripts (<code>check_db.ts</code>, <code>check_enums.js</code>, <code>prisma.config.ts.*</code>) clutter repo.</td>
        <td>Remove obsolete scratch and backup files from repository root.</td>
      </tr>
      <tr>
        <td><strong>ARCH-01</strong></td>
        <td><span class="badge badge-low">Low</span></td>
        <td>Frontend UX</td>
        <td>Class Join Magic Link redirects to root <code>/bn</code> instead of <code>/bn/trainee/classes</code>.</td>
        <td>Update post-exchange redirect route to <code>/bn/trainee/classes</code>.</td>
      </tr>
    </tbody>
  </table>

  <!-- REMEDIATION ROADMAP -->
  <h2>5. Phased Remediation Roadmap & Next Steps</h2>

  <div class="card" style="border-left: 4px solid #dc2626;">
    <h3 style="color:#991b1b; margin-top:0;">Batch 1: Critical Security & Data Loss Fixes (Est. Effort: 2.0 Person-Days)</h3>
    <p><strong>MUST COMPLETE BEFORE PHASE 5:</strong></p>
    <ul style="padding-left:16px; font-size:8.5pt;">
      <li><code>SEC-01</code>: Guard <code>POST /magic-link/generate</code> and <code>/revoke-all</code> with <code>@Roles('admin')</code>.</li>
      <li><code>SEC-02</code>: Remove raw token hash query fallback in <code>consumeMagicLink</code> and <code>inspectMagicLink</code>.</li>
      <li><code>SEC-03</code>: Guard certificate issuance, templates, and revocation endpoints with <code>@Roles('admin')</code>.</li>
      <li><code>SEC-04</code>: Guard event completion and backfill endpoints in <code>CheckInController</code> with <code>@Roles('admin')</code>.</li>
      <li><code>SEC-05</code>: Exclude staff <code>stars</code> and <code>red_flag</code> from trainee profile and export endpoints.</li>
      <li><code>SEC-06</code>: Enforce <code>TraineeAuthGuard</code> and bind <code>profileId = req.user.userId</code> on signed URLs.</li>
      <li><code>SEC-07</code>: Hash OTP codes and device session tokens at rest using SHA-256; use <code>crypto.timingSafeEqual</code>.</li>
      <li><code>DATA-01</code>: Reassign certificates on profile merge and wrap entire merge in <code>prisma.$transaction</code>.</li>
    </ul>
  </div>

  <div class="card" style="border-left: 4px solid #ea580c;">
    <h3 style="color:#9a3412; margin-top:0;">Batch 2: High Priority Architecture & Quality Fixes (Est. Effort: 2.5 Person-Days)</h3>
    <p><strong>MUST COMPLETE BEFORE PHASE 5:</strong></p>
    <ul style="padding-left:16px; font-size:8.5pt;">
      <li><code>DATA-02</code>: Add database constraint <code>@@unique([formVersionId, profileId])</code> to prevent race conditions.</li>
      <li><code>DATA-03</code>: Fix offline check-in sync to increment <code>Event.attendeeCount</code> and mark invitations attended.</li>
      <li><code>SEC-08</code>: Validate form custom answers against schema and apply IP/phone submission rate limiting.</li>
      <li><code>BUG-01</code>: Implement AdminUser authentication (Argon2id password, TOTP 2FA, <code>/admin/page.tsx</code>).</li>
      <li><code>BUG-03</code>: Resolve 95 ESLint errors in <code>apps/web</code> and wire Vitest/Playwright tests into GitHub Actions.</li>
      <li><code>BUG-02</code>: Register <code>NoticeModule</code>, build public notice/blog data views, and wire Contact Form API.</li>
      <li><code>BUG-04</code>: Replace hardcoded mock points/badges with database entities and remove Rickroll video URLs.</li>
    </ul>
  </div>

  <div class="card" style="border-left: 4px solid #64748b;">
    <h3 style="color:#334155; margin-top:0;">Batch 3: Medium & Low Polish / DevOps (Est. Effort: 2.0 Person-Days)</h3>
    <p><strong>Can be addressed during Phase 5 / Phase 6:</strong></p>
    <ul style="padding-left:16px; font-size:8.5pt;">
      <li><code>BUG-08</code>: Mount persistent volume for PostgreSQL in <code>docker-compose.yml</code>.</li>
      <li><code>BUG-07</code>: Migrate in-memory rate limiting and upload sessions to Redis.</li>
      <li><code>BUG-09</code> & <code>BUG-10</code>: Complete <code>.env.example</code>, remove hardcoded secrets, and add Helmet/CSP.</li>
      <li><code>BUG-05</code> & <code>BUG-06</code>: Seed union geo hierarchy and implement district screening quotas.</li>
      <li><code>DEV-01</code> & <code>BUG-15</code>: Initial git commit, clean scratch files, and update <code>.gitignore</code>.</li>
      <li><code>SEC-09</code>, <code>BUG-11</code>, <code>BUG-12</code>, <code>BUG-13</code>, <code>BUG-14</code>, <code>ARCH-01</code>: EXIF stripping, dynamic countdown, and UI cleanup.</li>
    </ul>
  </div>

</body>
</html>
`;

  fs.writeFileSync('/tmp/review_report.html', htmlContent);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.setContent(htmlContent, { waitUntil: 'networkidle' });

  await page.pdf({
    path: outputPath,
    format: 'A4',
    printBackground: true,
    margin: {
      top: '14mm',
      right: '12mm',
      bottom: '16mm',
      left: '12mm'
    },
    displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: `
      <div style="font-size: 7pt; font-family: 'Inter', sans-serif; color: #64748b; width: 100%; display: flex; justify-content: space-between; padding-left: 14mm; padding-right: 14mm;">
        <span>As-Sunnah Foundation Platform • Defects & Gap Audit Report (Phase 0–4)</span>
        <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
      </div>
    `
  });

  await browser.close();
  console.log('PDF successfully generated at:', outputPath);
}

generatePdf().catch(err => {
  console.error('Error generating PDF:', err);
  process.exit(1);
});
