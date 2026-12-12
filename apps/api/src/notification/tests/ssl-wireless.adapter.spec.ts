// Test: SSL Wireless Adapter Integration Tests
// Purpose: Test real HTTP client against a mocked HTTP server simulating SSL Wireless API,
//          non-production allow-list filtering, bulk sending, balance checking, and sandbox mock mode.

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import * as http from "http";
import { AddressInfo } from "net";
import {
  SSLWirelessAdapter,
  SandboxSSLWirelessAdapter,
  MockSSLWirelessAdapter,
} from "../adapters/ssl-wireless.adapter";

describe("SSLWirelessAdapter (Real HTTP Client)", () => {
  let server: http.Server;
  let serverBaseUrl: string;
  let lastReceivedRequest: {
    method: string;
    url: string;
    headers: http.IncomingHttpHeaders;
    body: any;
  } | null = null;
  let serverResponseStatus = 200;
  let serverResponseBody: any = {};
  let serverRequestCount = 0;

  beforeAll(async () => {
    // Spin up local mock HTTP server simulating SSL Wireless REST API
    server = http.createServer((req, res) => {
      serverRequestCount++;
      let bodyData = "";
      req.on("data", (chunk) => {
        bodyData += chunk;
      });
      req.on("end", () => {
        let parsedBody = {};
        try {
          parsedBody = JSON.parse(bodyData);
        } catch {
          parsedBody = bodyData;
        }
        lastReceivedRequest = {
          method: req.method || "GET",
          url: req.url || "/",
          headers: req.headers,
          body: parsedBody,
        };

        res.writeHead(serverResponseStatus, {
          "Content-Type": "application/json",
        });
        res.end(JSON.stringify(serverResponseBody));
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });

    const port = (server.address() as AddressInfo).port;
    serverBaseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  beforeEach(() => {
    lastReceivedRequest = null;
    serverResponseStatus = 200;
    serverResponseBody = {};
    serverRequestCount = 0;
  });

  describe("Single SMS Send via HTTP", () => {
    it("should send single SMS with correct headers, payload, and normalized MSISDN", async () => {
      serverResponseBody = {
        status: "SUCCESS",
        status_code: 200,
        smsinfo: [
          {
            sms_status: "SUCCESS",
            status_message: "Success",
            msisdn: "8801712345678",
            csms_id: "csms-001",
            reference_id: "SSL-REF-998877",
          },
        ],
      };

      const adapter = new SSLWirelessAdapter({
        apiToken: "test-api-token-xyz",
        sid: "AsSunnahMasking",
        baseUrl: serverBaseUrl,
        allowedMobileList: "+8801712345678",
        useMock: false,
      });

      const response = await adapter.send({
        to: "01712345678", // Unnormalized BD mobile
        templateId: "",
        variables: { idempotencyKey: "csms-001" },
        content: "আপনার নিবন্ধন সফল হয়েছে।",
      });

      expect(response.status).toBe("SENT");
      expect(response.messageId).toBe("SSL-REF-998877");

      // Verify HTTP request details received by the mock server
      expect(lastReceivedRequest).not.toBeNull();
      expect(lastReceivedRequest?.method).toBe("POST");
      expect(lastReceivedRequest?.url).toBe("/api/v3/send-sms");
      expect(lastReceivedRequest?.headers["content-type"]).toContain(
        "application/json",
      );
      expect(lastReceivedRequest?.body).toEqual({
        api_token: "test-api-token-xyz",
        sid: "AsSunnahMasking",
        msisdn: "8801712345678", // 13-digit without leading '+'
        sms: "আপনার নিবন্ধন সফল হয়েছে।",
        csms_id: "csms-001",
      });
    });

    it("should handle gateway error responses gracefully", async () => {
      serverResponseBody = {
        status: "FAILED",
        status_code: 400,
        error_message: "Invalid MSISDN or Insufficient Balance",
      };

      const adapter = new SSLWirelessAdapter({
        apiToken: "test-api-token-xyz",
        sid: "AsSunnahMasking",
        baseUrl: serverBaseUrl,
        allowedMobileList: "+8801712345678",
        useMock: false,
      });

      const response = await adapter.send({
        to: "+8801712345678",
        templateId: "",
        variables: {},
        content: "Test message",
      });

      expect(response.status).toBe("FAILED");
      expect(response.error).toContain(
        "Invalid MSISDN or Insufficient Balance",
      );
    });

    it("should throw when gateway returns HTTP 500 error", async () => {
      serverResponseStatus = 500;
      serverResponseBody = { error: "Internal Gateway Error" };

      const adapter = new SSLWirelessAdapter({
        apiToken: "test-api-token-xyz",
        sid: "AsSunnahMasking",
        baseUrl: serverBaseUrl,
        allowedMobileList: "+8801712345678",
        useMock: false,
      });

      await expect(
        adapter.send({
          to: "+8801712345678",
          templateId: "",
          variables: {},
          content: "Test message",
        }),
      ).rejects.toThrow(/SSL Wireless HTTP error 500/);
    });
  });

  describe("Non-Production Allow-List Safeguard", () => {
    it("should block SMS to non-allowed numbers outside production without calling gateway", async () => {
      // Force non-production environment
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "test";

      try {
        const adapter = new SSLWirelessAdapter({
          apiToken: "test-api-token-xyz",
          sid: "AsSunnah",
          baseUrl: serverBaseUrl,
          allowedMobileList: "+8801711111111, +8801822222222", // Allowed numbers
          useMock: false,
        });

        // Target number is NOT in the allow-list
        const response = await adapter.send({
          to: "+8801999999999",
          templateId: "",
          variables: {},
          content: "Secret production broadcast",
        });

        // Must be safely skipped
        expect(response.status).toBe("SENT");
        expect(response.messageId).toBe("sandbox-skip-allowlist");

        // Critical: Gateway HTTP server must NOT have been called!
        expect(serverRequestCount).toBe(0);
        expect(lastReceivedRequest).toBeNull();
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });

    it("should permit SMS when recipient matches allow-list in non-production", async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "development";

      serverResponseBody = {
        status: "SUCCESS",
        status_code: 200,
        smsinfo: [{ sms_status: "SUCCESS", reference_id: "REF-ALLOWED-1" }],
      };

      try {
        const adapter = new SSLWirelessAdapter({
          apiToken: "token",
          sid: "sid",
          baseUrl: serverBaseUrl,
          allowedMobileList: "01711111111", // Unnormalized in env
          useMock: false,
        });

        // Recipient supplied with +88 prefix
        const response = await adapter.send({
          to: "+8801711111111",
          templateId: "",
          variables: {},
          content: "Allowed message",
        });

        expect(response.status).toBe("SENT");
        expect(response.messageId).toBe("REF-ALLOWED-1");
        expect(serverRequestCount).toBe(1);
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });

    it('should bypass allow-list when NODE_ENV === "production"', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "production";

      serverResponseBody = {
        status: "SUCCESS",
        status_code: 200,
        smsinfo: [{ sms_status: "SUCCESS", reference_id: "REF-PROD-LIVE" }],
      };

      try {
        const adapter = new SSLWirelessAdapter({
          apiToken: "token",
          sid: "sid",
          baseUrl: serverBaseUrl,
          allowedMobileList: "", // Empty allowlist in production
          useMock: false,
        });

        const response = await adapter.send({
          to: "+8801799999999",
          templateId: "",
          variables: {},
          content: "Live customer SMS",
        });

        expect(response.status).toBe("SENT");
        expect(response.messageId).toBe("REF-PROD-LIVE");
        expect(serverRequestCount).toBe(1);
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });
  });

  describe("Bulk SMS Send", () => {
    it("should send bulk SMS and partition allowed vs non-allowed numbers in staging", async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "staging";

      serverResponseBody = {
        status: "SUCCESS",
        status_code: 200,
        smsinfo: [
          {
            msisdn: "8801711111111",
            sms_status: "SUCCESS",
            reference_id: "BULK-REF-1",
          },
          {
            msisdn: "8801822222222",
            sms_status: "SUCCESS",
            reference_id: "BULK-REF-2",
          },
        ],
      };

      try {
        const adapter = new SSLWirelessAdapter({
          apiToken: "token",
          sid: "sid",
          baseUrl: serverBaseUrl,
          allowedMobileList: "+8801711111111, +8801822222222",
          useMock: false,
        });

        const recipients = [
          "+8801711111111", // Allowed
          "+8801999999999", // Blocked (not in allow-list)
          "+8801822222222", // Allowed
          "invalid-phone", // Malformed
        ];

        const bulkResult = await adapter.sendBulk(
          recipients,
          "সম্মেলন বিজ্ঞপ্তি",
          {
            batchId: "batch-test-101",
          },
        );

        expect(bulkResult.total).toBe(4);
        expect(bulkResult.sent).toBe(2);
        expect(bulkResult.skipped).toBe(1);
        expect(bulkResult.failed).toBe(1);

        // Verify that the HTTP gateway ONLY received the 2 allowed numbers
        expect(lastReceivedRequest?.url).toBe("/api/v3/send-sms/bulk");
        expect(lastReceivedRequest?.body.msisdn).toEqual([
          "8801711111111",
          "8801822222222",
        ]);
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });

    it("should not call gateway if all recipients in staging are outside allowlist", async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "test";

      try {
        const adapter = new SSLWirelessAdapter({
          apiToken: "token",
          sid: "sid",
          baseUrl: serverBaseUrl,
          allowedMobileList: "+8801711111111",
          useMock: false,
        });

        const recipients = ["+8801900000001", "+8801900000002"];
        const bulkResult = await adapter.sendBulk(recipients, "Test");

        expect(bulkResult.sent).toBe(0);
        expect(bulkResult.skipped).toBe(2);
        expect(serverRequestCount).toBe(0);
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });
  });

  describe("Balance Check", () => {
    it("should query balance from gateway endpoint", async () => {
      serverResponseBody = {
        status: "SUCCESS",
        status_code: 200,
        balance: 14850.75,
        currency: "BDT",
      };

      const adapter = new SSLWirelessAdapter({
        apiToken: "balance-token-123",
        baseUrl: serverBaseUrl,
        useMock: false,
      });

      const balance = await adapter.checkBalance();

      expect(balance.status).toBe("SUCCESS");
      expect(balance.balance).toBe(14850.75);
      expect(balance.currency).toBe("BDT");

      expect(lastReceivedRequest?.url).toBe("/api/v3/balance");
      expect(lastReceivedRequest?.body.api_token).toBe("balance-token-123");
    });
  });

  describe("Gateway Failures & Environment Edge Cases", () => {
    it("should fail all allowed recipients when bulk gateway returns 400 or FAILED status", async () => {
      serverResponseBody = {
        status: "FAILED",
        status_code: 400,
        error_message: "Gateway quota exceeded",
      };

      const adapter = new SSLWirelessAdapter({
        apiToken: "token",
        sid: "sid",
        baseUrl: serverBaseUrl,
        allowedMobileList: "+8801711111111",
        useMock: false,
      });

      const bulkResult = await adapter.sendBulk(
        ["+8801711111111"],
        "Test message",
      );

      expect(bulkResult.total).toBe(1);
      expect(bulkResult.sent).toBe(0);
      expect(bulkResult.failed).toBe(1);
      expect(bulkResult.results[0].status).toBe("FAILED");
      expect(bulkResult.results[0].error).toContain("Gateway quota exceeded");
    });

    it("should throw in production if credentials are missing", async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "production";

      try {
        const adapter = new SSLWirelessAdapter({
          apiToken: "",
          sid: "",
          baseUrl: serverBaseUrl,
          useMock: false,
        });

        await expect(
          adapter.send({
            to: "+8801711111111",
            templateId: "",
            variables: {},
            content: "Test",
          }),
        ).rejects.toThrow("SSL Wireless credentials");
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });

    it("should safely format variables with special characters without regex errors", async () => {
      const adapter = new SSLWirelessAdapter({
        useMock: true,
      });

      const response = await adapter.send({
        to: "+8801700000000",
        templateId: "Hello {name}, your bill is {amount$}.",
        variables: { name: "Rahim", amount$: "500" },
      });

      expect(response.status).toBe("SENT");
    });

    it("should dynamically respect process.env.ALLOWED_MOBILE_LIST changes", () => {
      const original = process.env.ALLOWED_MOBILE_LIST;
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "development";

      try {
        process.env.ALLOWED_MOBILE_LIST = "+8801799999999";
        const adapter = new SSLWirelessAdapter({ useMock: false });

        expect(adapter.isAllowedInSandbox("+8801799999999")).toBe(true);
        expect(adapter.isAllowedInSandbox("01799999999")).toBe(true);
        expect(adapter.isAllowedInSandbox("+8801711111111")).toBe(false);
      } finally {
        process.env.ALLOWED_MOBILE_LIST = original;
        process.env.NODE_ENV = originalEnv;
      }
    });
  });

  describe("Sandbox / Test Implementation (MockSSLWirelessAdapter)", () => {
    it("should record sent messages in memory and enforce allowlist", async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "test";

      try {
        const sandboxAdapter = new SandboxSSLWirelessAdapter("+8801700000001");

        const allowedResult = await sandboxAdapter.send({
          to: "01700000001",
          templateId: "",
          variables: {},
          content: "Sandbox notification test",
        });

        expect(allowedResult.status).toBe("SENT");
        expect(allowedResult.messageId).toContain("ssl-sandbox-");
        expect(sandboxAdapter.getSentRecords()).toHaveLength(1);
        expect(sandboxAdapter.getSentRecords()[0].to).toBe("+8801700000001");

        // Sending to non-allowed number in sandbox
        const blockedResult = await sandboxAdapter.send({
          to: "01799999999",
          templateId: "",
          variables: {},
          content: "Blocked",
        });

        expect(blockedResult.messageId).toBe("sandbox-skip-allowlist");
        // Record count remains 1 because blocked sends are not recorded as delivered
        expect(sandboxAdapter.getSentRecords()).toHaveLength(1);
      } finally {
        process.env.NODE_ENV = originalEnv;
      }
    });

    it("should support MockSSLWirelessAdapter alias identically", () => {
      const adapter = new MockSSLWirelessAdapter();
      expect(adapter).toBeInstanceOf(SandboxSSLWirelessAdapter);
    });
  });
});
