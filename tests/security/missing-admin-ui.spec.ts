import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

test.describe("Missing / Stubbed Admin UIs (Expected RED until Batch 3/4)", () => {
  test("FEAT-08: /admin/events must provide an Event Create button/form", async () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "apps/web/app/admin/events/page.tsx"),
      "utf8",
    );
    expect(src).toMatch(/নতুন ইভেন্ট|Create Event|POST.*\/events/i);
  });

  test("FEAT-07: /admin/events/[id] or /admin/forms must provide Custom Form Builder UI", async () => {
    const eventDetail = fs.readFileSync(
      path.join(process.cwd(), "apps/web/app/admin/events/[id]/page.tsx"),
      "utf8",
    );
    expect(eventDetail).toMatch(/ফর্ম বিল্ডার|Form Builder|\/forms/i);
  });

  test("FEAT-02: /admin/events/[id] must provide Screening criteria & override controls", async () => {
    const eventDetail = fs.readFileSync(
      path.join(process.cwd(), "apps/web/app/admin/events/[id]/page.tsx"),
      "utf8",
    );
    expect(eventDetail).toMatch(/\/screening\/.*\/override|screeningCriteria/i);
  });

  test("FEAT-09: /admin/trainers page must exist", async () => {
    const exists = fs.existsSync(
      path.join(process.cwd(), "apps/web/app/admin/trainers/page.tsx"),
    );
    expect(exists).toBe(true);
  });

  test("FEAT-10: /admin/users must provide create/edit/role-change/unlock controls", async () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "apps/web/app/admin/users/page.tsx"),
      "utf8",
    );
    expect(src).toMatch(/POST.*\/admin\/users|নতুন অ্যাডমিন তৈরি/i);
  });

  test("FEAT-11: /admin/settings must wire state and save action to backend API", async () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "apps/web/app/admin/settings/page.tsx"),
      "utf8",
    );
    expect(src).toMatch(/fetch\(["'`]\/api\/admin\/settings/i);
  });

  test("FEAT-12: /admin/audit-logs viewer page must exist", async () => {
    const exists = fs.existsSync(
      path.join(process.cwd(), "apps/web/app/admin/audit-logs/page.tsx"),
    );
    expect(exists).toBe(true);
  });
});
