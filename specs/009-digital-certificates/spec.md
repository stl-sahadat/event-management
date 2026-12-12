# Feature Specification: Digital Certificates (ডিজিটাল সনদপত্র ও ভেরিফিকেশন সিস্টেম)

**Feature Branch:** `specs/009-digital-certificates`  
**Status:** In Progress  
**Priority:** High (Core Certification & Credential Verification)

---

## 1. Overview & Goals

The **Digital Certificates** subsystem provides end-to-end management, dynamic PDF rendering, trainee portal issuance, and public cryptographic/QR verification for As-Sunnah Foundation training programs.

A core non-negotiable requirement is **complex text shaping for Bengali conjuncts (যুক্তাক্ষর)** in generated PDFs. Vowel signs (কার), hasanta, reph, and conjuncts (e.g. `'প্রশিক্ষণ'`, `'আস-সুন্নাহ'`, `'সম্মাননা'`, `'উত্তীর্ণ'`, `'সার্টিফিকেট'`) must render without glyph breaking, overlaps, or inverted vowel signs.

---

## 2. User Stories & Acceptance Criteria

### User Story 1: Admin Certificate Template Management (P1)
**As an** administrator or training director,  
**I want to** configure certificate templates with customizable layouts, Bengali wording containing placeholders, signatory details, signature images, and logos,  
**So that** certificates match Foundation brand standards and course requirements.
- **AC 1.1**: Admin API and UI allow creating, viewing, updating, and setting default templates.
- **AC 1.2**: Placeholders support `{{trainee_name}}`, `{{event_title}}`, `{{completion_date}}`, `{{certificate_number}}`, `{{grade}}`, `{{signatory_name}}`, and `{{signatory_title}}`.
- **AC 1.3**: Templates store signatory name, signatory title, signature image path/URL, and logo URL.

### User Story 2: High-Fidelity Bangla PDF Generation with Bengali Conjuncts (P0)
**As a** system or trainee,  
**I want** generated certificate PDFs to render Bengali Unicode conjuncts flawlessly,  
**So that** certificates are elegant, authentic, and respectful of Bangla typography.
- **AC 2.1**: PDF generation uses embedded Google Noto Sans Bengali / Hind Siliguri Unicode fonts.
- **AC 2.2**: Complex conjuncts (e.g., 'প্রশিক্ষণ', 'আস-সুন্নাহ', 'সম্মাননা', 'উত্তীর্ণ', 'সার্টিফিকেট') render with full OpenType GSUB/GPOS shaping.
- **AC 2.3**: Headless Chrome rendering engine ensures exact vector/print output with no header/footer artifacts.
- **AC 2.4**: Embedded QR code links directly to public verification URL `/verify/<certificateNumber>`.

### User Story 3: Trainee Portal Certificate Download (P1)
**As an** authenticated trainee,  
**I want to** view my earned certificates and download the official signed PDF certificate directly from my portal,  
**So that** I have physical and digital proof of course completion.
- **AC 3.1**: Trainee portal `/bn/trainee/certificates` lists all valid certificates for the logged-in trainee.
- **AC 3.2**: "পিডিএফ পাস" / "পিডিএফ ডাউনলোড" button streams or downloads the real generated PDF certificate file.
- **AC 3.3**: Preview modal displays formatted certificate details, certificate number, and verification QR code.

### User Story 4: Admin Bulk Generation, Re-issue & Revocation (P1)
**As an** administrator,  
**I want to** auto-generate certificates for all completed event attendees, re-issue modified certificates, and revoke invalid/compromised certificates,  
**So that** certification records remain accurate and audit-compliant.
- **AC 4.1**: Event completion workflow or Admin bulk action generates certificates for all attendees of an event who checked in (`CheckInStatus.CHECKED_IN` or `WALK_IN`).
- **AC 4.2**: Admin re-issue updates the issue date, increments the certificate `version`, regenerates the PDF, and preserves the same or updated number.
- **AC 4.3**: Admin revoke marks status as `REVOKED`, records `revocationReason` and `revokedAt`, and invalidates public verification status.

### User Story 5: Public Verification Page (P1)
**As an** employer, institution, or member of the public scanning a certificate QR code,  
**I want to** verify certificate validity by visiting `/verify/<certificateNumber>` (or `/bn/verify/<certificateNumber>`),  
**So that** I can verify authentic credentials without exposing sensitive trainee private data.
- **AC 5.1**: Displays minimal public verification data: Participant Name (`traineeName`), Event Title (`eventTitle`), Issue Date (`issueDate`), and Validity Status (`VALID` / `বৈধ` vs `REVOKED` / `বাতিলকৃত`).
- **AC 5.2**: If revoked, displays revocation notice and reason in Bangla.
- **AC 5.3**: Does NOT expose mobile numbers, National ID, private notes, or internal profile metadata.
