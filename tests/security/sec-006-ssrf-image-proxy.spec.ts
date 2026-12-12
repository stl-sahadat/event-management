import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

import { API_URL } from "../test-env";

test.describe("SEC-006: SSRF via HTTP Redirects & Private IPs in GalleryController.proxyImage", () => {
  test("proxyImage must use redirect: manual and enforce https + DNS/IP pinning", async () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "apps/api/src/gallery/gallery.controller.ts"),
      "utf8",
    );
    expect(src).not.toContain('redirect: "follow"');
    expect(src).toContain('redirect: "manual"');
  });

  const ssrfTargets = [
    "http://127.0.0.1/test.jpg",
    "https://127.0.0.1/test.jpg",
    "https://10.0.0.1/test.jpg",
    "https://172.16.0.1/test.jpg",
    "https://192.168.1.1/test.jpg",
    "https://169.254.169.254/latest/meta-data/",
    "https://[::1]/test.jpg",
    "https://[fc00::1]/test.jpg",
    "https://localhost/test.jpg",
    "http://scontent.xx.fbcdn.net/test.jpg",
  ];

  test("proxyImage must refuse private/loopback/link-local/non-https URLs", async ({
    request,
  }) => {
    for (const target of ssrfTargets) {
      const res = await request.get(
        `${API_URL}/gallery/image-proxy?url=${encodeURIComponent(target)}`,
      );
      expect(
        res.status(),
        `proxyImage(${target}) must be refused with 400/403, got ${res.status()}`,
      ).toBe(400);
    }
  });
});
