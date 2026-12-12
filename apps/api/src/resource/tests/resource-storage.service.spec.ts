// Module: Resource Storage Service Unit Tests
// Purpose: Test resumable chunked upload initiation, chunk persistence, sequential file assembly, and checksum generation
// Key Features: Chunk tracking, SHA-256 validation, temporary directory cleanup

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { ResourceStorageService } from "../resource-storage.service";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";

describe("ResourceStorageService", () => {
  let service: ResourceStorageService;
  const testStorageDir = path.join(process.cwd(), "uploads_test");

  beforeEach(() => {
    process.env.STORAGE_DIR = testStorageDir;
    service = new ResourceStorageService();
  });

  afterEach(async () => {
    if (fs.existsSync(testStorageDir)) {
      await fs.promises.rm(testStorageDir, { recursive: true, force: true });
    }
  });

  it("should initiate a chunked upload and return uploadId and total chunks", async () => {
    const init = await service.initiateChunkedUpload({
      fileName: "khutba_jummah_1.pdf",
      fileSize: 3000,
      totalChunks: 3,
      mimeType: "application/pdf",
    });

    expect(init.uploadId).toBeDefined();
    expect(init.totalChunks).toBe(3);
    expect(init.chunkSize).toBe(1000);
  });

  it("should upload chunks, track chunk indices, and assemble the file with accurate SHA-256", async () => {
    const part1 = Buffer.from(
      "%PDF-1.4\nPart 1 content: Khutba introduction. ",
    );
    const part2 = Buffer.from("Part 2 content: The core sermon body. ");
    const part3 = Buffer.from(
      "Part 3 content: Supplication and concluding remarks.",
    );
    const fullExpectedBuffer = Buffer.concat([part1, part2, part3]);
    const expectedChecksum = crypto
      .createHash("sha256")
      .update(fullExpectedBuffer)
      .digest("hex");

    const init = await service.initiateChunkedUpload({
      fileName: "complete_khutba.pdf",
      fileSize: fullExpectedBuffer.length,
      totalChunks: 3,
      mimeType: "application/pdf",
    });

    await service.uploadChunk(init.uploadId, 0, part1);
    await service.uploadChunk(init.uploadId, 1, part2);
    await service.uploadChunk(init.uploadId, 2, part3);

    const uploadedIndices = await service.getUploadedChunks(init.uploadId);
    expect(uploadedIndices).toEqual([0, 1, 2]);

    const completed = await service.completeChunkedUpload(init.uploadId);

    expect(completed.checksum).toBe(expectedChecksum);
    expect(completed.fileSize).toBe(fullExpectedBuffer.length);
    expect(fs.existsSync(completed.filePath)).toBe(true);

    const assembledContent = await fs.promises.readFile(completed.filePath);
    expect(assembledContent.toString("utf-8")).toBe(
      fullExpectedBuffer.toString("utf-8"),
    );
  });

  it("should directly store small single-part buffers", async () => {
    const buffer = Buffer.from(
      "%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF",
    );
    const result = await service.storeBuffer(
      "single.pdf",
      buffer,
      "application/pdf",
    );

    expect(result.fileSize).toBe(buffer.length);
    expect(result.fileUrl).toContain("/uploads/resources/");
    expect(fs.existsSync(result.filePath)).toBe(true);
  });

  it("should reject assembly when any chunk in the sequence is missing (gapped chunks)", async () => {
    const init = await service.initiateChunkedUpload({
      fileName: "gapped.pdf",
      fileSize: 3000,
      totalChunks: 3,
      mimeType: "application/pdf",
    });

    await service.uploadChunk(
      init.uploadId,
      0,
      Buffer.from("%PDF-1.4\nChunk 0"),
    );
    // Deliberately skip chunk 1
    await service.uploadChunk(init.uploadId, 2, Buffer.from("Chunk 2"));

    await expect(service.completeChunkedUpload(init.uploadId)).rejects.toThrow(
      /Missing chunk index 1/,
    );
  });

  it("should reject invalid or out-of-bounds chunk indices", async () => {
    const init = await service.initiateChunkedUpload({
      fileName: "bounded.pdf",
      fileSize: 2000,
      totalChunks: 2,
      mimeType: "application/pdf",
    });

    // Negative index
    await expect(
      service.uploadChunk(init.uploadId, -1, Buffer.from("bad")),
    ).rejects.toThrow(/Invalid chunk index/);

    // Index >= totalChunks
    await expect(
      service.uploadChunk(init.uploadId, 2, Buffer.from("bad")),
    ).rejects.toThrow(/out of bounds/);
  });

  it("should recover session from disk session.json after simulated service restart", async () => {
    const init = await service.initiateChunkedUpload({
      fileName: "restart_test.pdf",
      fileSize: 2000,
      totalChunks: 2,
      mimeType: "application/pdf",
    });

    const firstChunk = Buffer.from("%PDF-1.4\nFirst part. ");
    await service.uploadChunk(init.uploadId, 0, firstChunk);

    // Simulate service restart by instantiating a fresh service instance with empty in-memory sessions
    const restartedService = new ResourceStorageService();

    // Verify restarted service can still read session from disk and upload remaining chunk
    await restartedService.uploadChunk(
      init.uploadId,
      1,
      Buffer.from("Second part."),
    );

    const completed = await restartedService.completeChunkedUpload(
      init.uploadId,
    );
    expect(completed.fileSize).toBe(firstChunk.length + "Second part.".length);
    expect(fs.existsSync(completed.filePath)).toBe(true);
  });
});
