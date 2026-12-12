import { describe, it, expect } from "vitest";
import { isAllowedMeetingUrl, validateMeetingUrl } from "./meeting-url.util";
import {
  fetchWithSsrfGuard,
  isBlockedIpAddress,
  validateAndPinTarget,
} from "./ssrf-proxy.util";

describe("SEC-005: Meeting URL Open-Redirect Validator", () => {
  it("refuses unsafe schemes, protocol-relative, suffix-spoofed, and credentialed URLs", () => {
    const bad = [
      "http://evil.example/join",
      "http://zoom.us/j/123",
      "javascript:alert(1)",
      "//evil.example/join",
      "https://zoom.us.evil.example/j/123",
      "https://evilzoom.us/j/123",
      "https://user:pass@zoom.us/j/123",
    ];
    for (const url of bad) {
      expect(isAllowedMeetingUrl(url)).toBe(false);
      expect(() => validateMeetingUrl(url, "test")).toThrow();
    }
  });

  it("allows https Zoom, Google Meet, and Microsoft Teams URLs", () => {
    const good = [
      "https://zoom.us/j/123456789",
      "https://us02web.zoom.us/j/987654321?pwd=abc",
      "https://meet.google.com/abc-defg-hij",
      "https://teams.microsoft.com/l/meetup-join/123",
    ];
    for (const url of good) {
      expect(isAllowedMeetingUrl(url)).toBe(true);
      expect(validateMeetingUrl(url, "test")).toBe(url);
    }
  });
});

describe("SEC-006: SSRF Image Proxy Validator & Pinned Fetch", () => {
  it("blocks all private, loopback, link-local, multicast, and unique-local IPs", () => {
    const blocked = [
      "127.0.0.1",
      "10.0.0.1",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.169.254",
      "0.0.0.1",
      "224.0.0.1",
      "::1",
      "::",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "ff02::1",
      "::ffff:127.0.0.1",
      "::ffff:169.254.169.254",
    ];
    for (const ip of blocked) {
      expect(isBlockedIpAddress(ip), `Expected ${ip} to be blocked`).toBe(true);
    }
    expect(isBlockedIpAddress("157.240.1.35")).toBe(false);
  });

  it("rejects allow-listed hostname resolving to private/loopback IP", async () => {
    for (const badIp of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.5.4",
      "192.168.0.10",
      "169.254.169.254",
      "::1",
      "fc00::1",
    ]) {
      await expect(
        validateAndPinTarget(
          "https://scontent.xx.fbcdn.net/photo.jpg",
          async () => [{ address: badIp, family: badIp.includes(":") ? 6 : 4 }],
        ),
      ).rejects.toThrow(/Blocked resolved IP/);
    }
  });

  it("rejects HTTP redirects pointing to a private IP or disallowed host", async () => {
    const lookup = async (host: string) => {
      if (host === "evil-redir.fbcdn.net") {
        return [{ address: "157.240.1.35", family: 4 }];
      }
      if (host === "internal.fbcdn.net") {
        return [{ address: "127.0.0.1", family: 4 }];
      }
      return [{ address: "157.240.1.35", family: 4 }];
    };

    const transport = async () => ({
      status: 302,
      headers: { location: "https://internal.fbcdn.net/secret" },
      body: Buffer.alloc(0),
    });

    await expect(
      fetchWithSsrfGuard(
        "https://evil-redir.fbcdn.net/start.jpg",
        { Accept: "image/jpeg" },
        lookup,
        transport,
      ),
    ).rejects.toThrow(/Blocked resolved IP/);
  });

  it("enforces max 3 redirects", async () => {
    const lookup = async () => [{ address: "157.240.1.35", family: 4 }];
    const transport = async () => ({
      status: 302,
      headers: { location: "https://scontent.xx.fbcdn.net/next.jpg" },
      body: Buffer.alloc(0),
    });

    await expect(
      fetchWithSsrfGuard(
        "https://scontent.xx.fbcdn.net/start.jpg",
        { Accept: "image/jpeg" },
        lookup,
        transport,
      ),
    ).rejects.toThrow(/Too many redirects/);
  });

  it("pins validated public IP and succeeds for valid image", async () => {
    let seenPinnedIp = "";
    const lookup = async () => [{ address: "157.240.1.35", family: 4 }];
    const transport = async (_url: URL, pinnedIp: string) => {
      seenPinnedIp = pinnedIp;
      return {
        status: 200,
        headers: { "content-type": "image/jpeg" },
        body: Buffer.from("fake-jpeg-bytes"),
      };
    };

    const res = await fetchWithSsrfGuard(
      "https://scontent.xx.fbcdn.net/valid.jpg",
      { Accept: "image/jpeg" },
      lookup,
      transport,
    );
    expect(seenPinnedIp).toBe("157.240.1.35");
    expect(res.status).toBe(200);
  });
});
