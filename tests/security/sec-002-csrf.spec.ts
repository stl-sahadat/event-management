import { test, expect } from "@playwright/test";

import { API_URL, getAdminSession } from "../test-env";

async function getAdminCookie(): Promise<string> {
  const session = await getAdminSession();
  return `admin_token=${session.accessToken}`;
}

test.describe("SEC-002 & NEW-00: CsrfGuard Path Normalization & Trainee CSRF", () => {
  const adminMutations = [
    { method: "POST", path: "/events", data: { title: "CSRF Test" } },
    {
      method: "PATCH",
      path: "/events/00000000-0000-0000-0000-000000000001/state",
      data: { state: "DRAFT" },
    },
    {
      method: "POST",
      path: "/notices",
      data: { title: "CSRF Notice", body: "test" },
    },
    {
      method: "POST",
      path: "/admin/articles",
      data: { title: "CSRF Article", content: "test" },
    },
    {
      method: "DELETE",
      path: "/admin/articles/00000000-0000-0000-0000-000000000001",
      data: undefined,
    },
  ];

  const bypassVariants = [
    { label: "normal", suffix: "" },
    { label: "?/trainee/", suffix: "?/trainee/" },
    { label: "?x=/trainee/", suffix: "?x=/trainee/" },
    { label: "#/trainee/", suffix: "#/trainee/" },
    { label: "dot-segment /trainee/..", prefix: "/trainee/.." },
    { label: "encoded %2Ftrainee%2F", suffix: "?x=%2Ftrainee%2F" },
    { label: "double-slash //", suffix: "?x=//trainee//" },
    { label: "uppercase TRAINEE", suffix: "?x=/TRAINEE/" },
    { label: "trailing-slash", suffix: "/?x=/trainee/" },
  ];

  test("All 5 admin mutations with valid admin cookie & NO CSRF token must return 403 across all bypass variants", async ({
    request,
  }) => {
    const cookie = await getAdminCookie();

    for (const mut of adminMutations) {
      for (const variant of bypassVariants) {
        const targetPath = (variant as any).prefix
          ? `${(variant as any).prefix}${mut.path}`
          : `${mut.path}${(variant as any).suffix || ""}`;
        const url = `${API_URL}${targetPath}`;
        const opts: any = {
          headers: {
            Cookie: cookie,
            "Content-Type": "application/json",
          },
        };
        if (mut.data) opts.data = mut.data;

        const res = await request.fetch(url, { method: mut.method, ...opts });
        expect(
          res.status(),
          `${mut.method} ${targetPath} (${variant.label}) expected 403, got ${res.status()}`,
        ).toBe(403);
      }
    }
  });

  test("SEC-002: Cookie-authenticated /trainee/ mutation without CSRF token must return 403", async ({
    request,
  }) => {
    const res = await request.post(
      `${API_URL}/trainee/notifications/read-all`,
      {
        headers: {
          Cookie: "trainee_session=dummy-session-token",
        },
      },
    );
    expect(res.status()).toBe(403);
  });
});
