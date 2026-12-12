import { test, expect, request as pwRequest } from "@playwright/test";
import * as jwt from "jsonwebtoken";
import * as fs from "node:fs";
import * as path from "node:path";

import { API_URL, WEB_URL, getAdminSession } from "../test-env";

function getJwtSecret(): string {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const envPath = path.join(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const m = fs
      .readFileSync(envPath, "utf8")
      .match(/^JWT_SECRET=["']?([^"'\n]+)["']?/m);
    if (m) return m[1];
  }
  throw new Error("JWT_SECRET not found");
}

test.describe("Form Builder E2E: all 12 field types, conditional rule, versioning & validation", () => {
  test("admin builds & publishes form, public applies, v2 preserves old v1 answer, invalid rejected", async ({
    page,
  }) => {
    test.setTimeout(90000);
    const adminSession = await getAdminSession();

    // 1. Create an APPLICATIONS_OPEN event via API
    const now = Date.now();
    const start = new Date(now + 4 * 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const winStart = new Date(now - 60 * 60 * 1000);
    const winEnd = new Date(start.getTime() - 60 * 60 * 1000);

    const evRes = await page.request.post(`${API_URL}/events`, {
      headers: adminSession.authHeaders,
      data: {
        title: `ফর্ম বিল্ডার E2E ${now}`,
        type: "OFFLINE",
        objective: "Form builder E2E test",
        scheduleStart: start.toISOString(),
        scheduleEnd: end.toISOString(),
        venue: "Dhaka",
        duration: "2h",
        eligibility: "All",
        content: "Details",
        seats: 50,
        applicationWindowStart: winStart.toISOString(),
        applicationWindowEnd: winEnd.toISOString(),
        instructions: "Bring ID",
        state: "APPLICATIONS_OPEN",
      },
    });
    expect(evRes.status()).toBe(201);
    const ev = await evRes.json();

    // 2. Authenticate browser for /admin/events/[id]
    await page.context().addCookies(adminSession.cookies);
    await page.addInitScript((tok: string) => {
      window.localStorage.setItem("token", tok);
      window.localStorage.setItem("admin_token", tok);
    }, adminSession.accessToken);

    await page.goto(`${WEB_URL}/admin/events/${ev.id}`, {
      waitUntil: "domcontentloaded",
    });
    await page.getByTestId("tab-form-builder").click();
    await expect(page.getByTestId("form-builder-panel")).toBeVisible();

    // 3. Add all 12 field types + 1 conditional field
    const fieldSpecs: {
      id: string;
      label: string;
      type: string;
      required?: boolean;
      options?: string;
      cond?: { fieldId: string; op: string; val: string };
    }[] = [
      { id: "fullName", label: "পূর্ণ নাম", type: "short-text", required: true },
      { id: "bio", label: "পরিচিতি", type: "long-text", required: false },
      { id: "age", label: "বয়স", type: "number", required: true },
      {
        id: "edu",
        label: "শিক্ষাগত যোগ্যতা",
        type: "dropdown",
        required: true,
        options: "দাওরা, আলিম",
      },
      {
        id: "skills",
        label: "দক্ষতা",
        type: "multi-select",
        required: false,
        options: "খুতবা, দাওয়াহ",
      },
      {
        id: "shift",
        label: "শিফট",
        type: "radio",
        required: true,
        options: "সকাল, বিকাল",
      },
      {
        id: "days",
        label: "সম্ভাব্য দিন",
        type: "checkbox",
        required: false,
        options: "শুক্রবার, শনিবার",
      },
      { id: "dob", label: "জন্ম তারিখ", type: "date", required: false },
      {
        id: "has_exp",
        label: "পূর্ব অভিজ্ঞতা আছে?",
        type: "yes-no",
        required: true,
      },
      {
        id: "exp_note",
        label: "অভিজ্ঞতার বিবরণ",
        type: "short-text",
        required: true,
        cond: { fieldId: "has_exp", op: "equals", val: "yes" },
      },
      {
        id: "district",
        label: "জেলা",
        type: "district-selector",
        required: false,
      },
      {
        id: "cv_file",
        label: "সিভি ফাইল",
        type: "file-upload",
        required: false,
      },
      {
        id: "consent",
        label: "আমি সকল শর্তে সম্মত",
        type: "consent-checkbox",
        required: true,
      },
    ];

    for (let i = 0; i < fieldSpecs.length; i++) {
      const spec = fieldSpecs[i];
      await page.getByTestId("fb-add-field-btn").click();
      await page.getByTestId(`fb-field-id-${i}`).fill(spec.id);
      await page.getByTestId(`fb-field-label-${i}`).fill(spec.label);
      await page.getByTestId(`fb-field-type-${i}`).selectOption(spec.type);
      if (spec.required) {
        await page.getByTestId(`fb-field-required-${i}`).check();
      }
      if (spec.options) {
        await page.getByTestId(`fb-field-options-${i}`).fill(spec.options);
      }
      if (spec.cond) {
        await page
          .getByTestId(`fb-cond-field-${i}`)
          .selectOption(spec.cond.fieldId);
        await page.getByTestId(`fb-cond-op-${i}`).selectOption(spec.cond.op);
        await page.getByTestId(`fb-cond-val-${i}`).fill(spec.cond.val);
      }
    }

    // Live preview check
    await page.getByTestId("fb-preview-toggle").click();
    await expect(page.getByTestId("fb-live-preview")).toContainText("পূর্ণ নাম");
    await page.getByTestId("fb-preview-toggle").click();

    // Publish v1
    await page.getByTestId("fb-publish-version-btn").click();
    await expect(page.getByText("নতুন সংস্করণ (v1)")).toBeVisible({
      timeout: 10000,
    });

    // 4. Server-side invalid submission rejected (missing required fields & invalid number)
    const anonCtx = await pwRequest.newContext();
    const invalidRes = await anonCtx.post(`${API_URL}/forms/submit`, {
      data: {
        eventId: ev.id,
        mobile: "01712345678",
        data: { fullName: "Test", age: "not-a-number" },
      },
    });
    expect(invalidRes.status()).toBe(400);
    await anonCtx.dispose();

    // 5. Public apply form renders v1, enforces conditional rule, and submits (fresh anonymous session)
    await page.context().clearCookies();
    await page.goto(`${WEB_URL}/bn/events/${ev.id}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByTestId("dynamic-apply-form")).toBeVisible({
      timeout: 10000,
    });

    // Conditional field exp_note should initially be hidden
    await expect(page.getByTestId("apply-field-exp_note")).toBeHidden();

    // Invalid empty submit on UI shows error
    await page.getByTestId("dynamic-apply-submit-btn").click();
    await expect(
      page.getByText("অনুগ্রহ করে লাল চিহ্নিত ক্ষেত্রগুলো সঠিকভাবে পূরণ করুন।"),
    ).toBeVisible();

    // Fill valid values
    const applicantMobile = `01788${String(now).slice(-6)}`;
    await page.getByTestId("apply-input-mobile").fill(applicantMobile);
    await page.getByTestId("apply-field-fullName").fill("আব্দুল্লাহ আল মামুন");
    await page.getByTestId("apply-field-age").fill("28");
    await page.getByTestId("apply-field-edu").selectOption("দাওরা");
    await page.getByTestId("apply-field-shift-সকাল").check();
    await page.getByTestId("apply-field-has_exp").selectOption("yes");

    // Conditional field exp_note now becomes visible!
    await expect(page.getByTestId("apply-field-exp_note")).toBeVisible();
    await page
      .getByTestId("apply-field-exp_note")
      .fill("৫ বছরের ইমামতি অভিজ্ঞতা");
    await page.getByTestId("apply-field-consent").check();

    await page.getByTestId("dynamic-apply-submit-btn").click();
    await expect(page.getByTestId("dynamic-form-success")).toBeVisible({
      timeout: 10000,
    });

    // 6. Admin verifies submission appears in Applicants view with v1, then publishes v2
    await page.context().addCookies(adminSession.cookies);
    await page.goto(`${WEB_URL}/admin/events/${ev.id}`, {
      waitUntil: "domcontentloaded",
    });
    await page.getByTestId("tab-form-builder").click();
    await page.getByTestId("fb-tab-applicants").click();
    await expect(page.getByTestId("fb-applicants-list")).toContainText(
      applicantMobile,
    );
    await expect(page.getByTestId("fb-applicants-list")).toContainText("v1");

    // Switch back to builder, add an extra field, and publish v2
    await page.getByRole("button", { name: /^বিল্ডার/ }).click();
    await page.getByTestId("fb-add-field-btn").click();
    const newIdx = fieldSpecs.length;
    await page.getByTestId(`fb-field-id-${newIdx}`).fill("extra_v2_field");
    await page.getByTestId(`fb-field-label-${newIdx}`).fill("অতিরিক্ত তথ্য v2");
    await page.getByTestId("fb-publish-version-btn").click();
    await expect(page.getByText("নতুন সংস্করণ (v2)")).toBeVisible({
      timeout: 10000,
    });

    // Version history shows v2 and v1 (with 1 submission preserved on v1)
    await page.getByTestId("fb-tab-versions").click();
    await expect(page.getByTestId("fb-versions-list")).toContainText(
      "সংস্করণ v2",
    );
    await expect(page.getByTestId("fb-versions-list")).toContainText(
      "সংস্করণ v1",
    );
    await expect(page.getByTestId("fb-versions-list")).toContainText(
      "আবেদন: 1টি",
    );

    // Old answer in applicants view still shows v1
    await page.getByTestId("fb-tab-applicants").click();
    await expect(page.getByTestId("fb-applicants-list")).toContainText("v1");
  });
});
