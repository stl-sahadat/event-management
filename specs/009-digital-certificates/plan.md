# Implementation Plan: Digital Certificates (ডিজিটাল সনদপত্র)

**Feature Branch:** `specs/009-digital-certificates`  
**Related Spec:** `specs/009-digital-certificates/spec.md`

---

## 1. Architectural Strategy

1. **Database Persistence (Prisma)**:
   - Add `CertificateTemplate` model with configurable layout, wording, signatory, and logo.
   - Add `Certificate` model with status (`VALID`, `REVOKED`), unique `certificateNumber`, `qrToken`, `version`, `issueDate`, and relation to `Event` and `Profile`.
   - Update `Profile` and `Event` relations in `prisma/schema.prisma`.
   - Run `npx prisma7 db push` and `npx prisma7 generate`.

2. **Backend Engine (`apps/api`)**:
   - `CertificateModule`:
     - `CertificateService`:
       - Certificate number generator (`ASF-CERT-YYYY-XXXXX`).
       - Template placeholder interpolation (`{{trainee_name}}`, `{{event_title}}`, etc.).
       - Dynamic QR code generation pointing to `/verify/${certNumber}`.
       - HTML template rendering with embedded Bengali font (`Noto Sans Bengali`).
       - PDF Generation via headless Chrome (`google-chrome --headless --disable-gpu --no-sandbox --no-pdf-header-footer --print-to-pdf=...`).
       - Event completion hook & bulk issuance for all checked-in attendees.
       - Re-issuance logic (date updated, version incremented, PDF re-rendered).
       - Revocation logic (status marked `REVOKED`, revocation reason recorded).
       - Public verification endpoint `GET /certificates/verify/:number` returning minimal public data.
       - Trainee PDF streaming endpoint `GET /certificates/:id/pdf` or download endpoint.
     - `CertificateController`: Admin & Public endpoints.
   - Integration with `TraineeService` and `CheckInService` (`completeEvent`).

3. **Frontend Implementation (`apps/web`)**:
   - **Trainee Portal**: Update `apps/web/app/[locale]/trainee/certificates/page.tsx` to connect to real API and allow direct PDF download.
   - **Admin Management**: Add `apps/web/app/admin/certificates/page.tsx` (and templates manager) for template configuration, bulk generate, re-issue, and revoke.
   - **Public Verification Page**:
     - `apps/web/app/[locale]/verify/[number]/page.tsx`
     - Rewrites in `next.config.ts` so `/verify/:number` routes seamlessly to `/bn/verify/:number`.
     - Displays Participant Name, Event Title, Issue Date, Validity Status (`বৈধ / VALID` vs `বাতিলকৃত / REVOKED`), and revocation reason if applicable.

4. **Testing & Verification**:
   - Unit tests covering:
     - Certificate number formatting & uniqueness
     - Template interpolation with Bengali placeholders
     - PDF generation with Bengali conjunct shaping
     - Re-issuance & revocation transitions
   - Playwright E2E tests covering:
     - Admin template & certificate management
     - Trainee portal certificate download
     - Public verification navigation via `/verify/<number>` and QR code link.
