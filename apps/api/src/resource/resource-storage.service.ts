// Module: Resource Storage Service
// Purpose: Handles chunked resumable file uploads, integrity verification, magic byte validation, and local storage management
// Key Features: Size ceiling (50 MB), strict MIME allow-list, magic bytes verification, path traversal prevention, random file naming, and Sharp EXIF/GPS stripping

import { Injectable, BadRequestException, Optional } from "@nestjs/common";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import { RedisService } from "../common/redis/redis.service";
import { StorageService } from "../common/storage/storage.service";
import { toPublicStoragePath } from "../common/storage/storage.types";
import {
  IChunkUploadInitiateDto,
  IChunkUploadInitiateResponse,
} from "../../../../packages/shared/src";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fileTypeFromBuffer } = require("file-type");
import { processImageWithSharp } from "../common/utils/image-processor";

export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
];

export const MAX_UPLOAD_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

export const ALLOWED_EXTENSIONS = [
  ".pdf",
  ".jpeg",
  ".jpg",
  ".png",
  ".webp",
  ".mp4",
];

export const MIME_EXTENSION_MAP: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "video/mp4": [".mp4"],
};

export function assertSafeFileName(fileName: string, mimeType?: string): void {
  if (
    !fileName ||
    typeof fileName !== "string" ||
    fileName.trim().length === 0
  ) {
    throw new BadRequestException("A valid fileName string is required");
  }

  let decoded = fileName;
  try {
    decoded = decodeURIComponent(fileName);
  } catch {
    // If decoding fails, keep raw
  }

  if (
    fileName.includes("..") ||
    fileName.includes("/") ||
    fileName.includes("\\") ||
    fileName.includes("\0") ||
    decoded.includes("..") ||
    decoded.includes("/") ||
    decoded.includes("\\") ||
    path.basename(fileName) !== fileName
  ) {
    throw new BadRequestException(
      "Path traversal or directory separator sequences in file name are strictly forbidden",
    );
  }

  const ext = path.extname(fileName).toLowerCase();
  if (ext) {
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      throw new BadRequestException(
        `Disallowed file extension '${ext}'. Allowed extensions: ${ALLOWED_EXTENSIONS.join(", ")}`,
      );
    }
    if (mimeType && mimeType !== "application/octet-stream") {
      const allowedForMime = MIME_EXTENSION_MAP[mimeType.toLowerCase()];
      if (allowedForMime && !allowedForMime.includes(ext)) {
        throw new BadRequestException(
          `File extension '${ext}' does not match declared MIME type '${mimeType}'`,
        );
      }
    }
  }
}

export interface ChunkUploadSession {
  uploadId: string;
  fileName: string;
  storageName: string;
  fileSize: number;
  totalChunks: number;
  mimeType: string;
  strictValidation?: boolean;
  createdAt: number;
}

@Injectable()
export class ResourceStorageService {
  private baseDir: string;
  private tempDir: string;
  private storageDir: string;
  private redisService: RedisService;
  private storageService: StorageService;

  constructor(
    @Optional() redisService?: RedisService,
    @Optional() storageService?: StorageService,
  ) {
    this.redisService = redisService || new RedisService();
    this.baseDir =
      process.env.STORAGE_DIR || path.join(process.cwd(), "uploads");
    this.tempDir = path.join(this.baseDir, "temp");
    this.storageDir = path.join(this.baseDir, "resources");
    this.storageService =
      storageService || new StorageService({ localBaseDir: this.baseDir });

    if (!this.storageService.isS3Active()) {
      this.ensureDirectory(this.baseDir);
      this.ensureDirectory(this.storageDir);
    }
    this.ensureDirectory(this.tempDir);
  }

  private ensureDirectory(dir: string): void {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * Initializes a chunked upload session with 50 MB size ceiling, strict MIME allow-list,
   * path traversal protection, and random storage name generation.
   */
  async initiateChunkedUpload(
    dto: IChunkUploadInitiateDto,
    options?: { strict?: boolean },
  ): Promise<IChunkUploadInitiateResponse> {
    const isStrict = options?.strict !== false;
    const mimeType = dto.mimeType || "application/octet-stream";

    assertSafeFileName(dto.fileName, isStrict ? mimeType : undefined);

    if (dto.fileSize > MAX_UPLOAD_FILE_SIZE) {
      throw new BadRequestException(
        `File size exceeds maximum allowed limit of 50 MB (${dto.fileSize} bytes provided)`,
      );
    }

    if (dto.fileSize <= 0 || dto.totalChunks <= 0) {
      throw new BadRequestException(
        "Invalid chunk upload initiation parameters",
      );
    }

    if (isStrict) {
      if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
        throw new BadRequestException(
          `Disallowed MIME type '${mimeType}'. Allowed types: ${ALLOWED_MIME_TYPES.join(", ")}`,
        );
      }

      const anyDto = dto as any;
      if (anyDto.firstChunk) {
        const rawChunk = Buffer.isBuffer(anyDto.firstChunk)
          ? anyDto.firstChunk
          : Buffer.from(anyDto.firstChunk, "base64");
        const detected = await fileTypeFromBuffer(rawChunk.subarray(0, 4100));
        if (!detected || !ALLOWED_MIME_TYPES.includes(detected.mime)) {
          throw new BadRequestException(
            "File type verification failed: contents do not match allowed magic bytes",
          );
        }
        const declared = mimeType.toLowerCase();
        const detectedMime = detected.mime.toLowerCase();
        const isDeclaredJpeg =
          declared === "image/jpeg" || declared === "image/jpg";
        const isDetectedJpeg =
          detectedMime === "image/jpeg" || detectedMime === "image/jpg";

        if (
          declared !== "application/octet-stream" &&
          declared !== detectedMime &&
          !(isDeclaredJpeg && isDetectedJpeg)
        ) {
          throw new BadRequestException(
            `Declared MIME type '${mimeType}' does not match actual detected file type '${detected.mime}'`,
          );
        }
      }
    }

    const uploadId = crypto.randomUUID();
    const sessionTempDir = path.join(this.tempDir, uploadId);
    this.ensureDirectory(sessionTempDir);

    const chunkSize = Math.ceil(dto.fileSize / dto.totalChunks);
    const storageName = crypto.randomUUID();

    const session: ChunkUploadSession = {
      uploadId,
      fileName: path.basename(dto.fileName),
      storageName,
      fileSize: dto.fileSize,
      totalChunks: dto.totalChunks,
      mimeType,
      strictValidation: isStrict,
      createdAt: Date.now(),
    };

    const sessionKey = `upload:session:${uploadId}`;
    await this.redisService.set(sessionKey, JSON.stringify(session), 86400); // 24-hour TTL

    await fs.promises.writeFile(
      path.join(sessionTempDir, "session.json"),
      JSON.stringify(session),
    );

    return {
      uploadId,
      chunkSize,
      totalChunks: dto.totalChunks,
    };
  }

  /**
   * Retrieves active or recovered upload session
   */
  async getSession(uploadId: string): Promise<ChunkUploadSession | null> {
    const sessionKey = `upload:session:${uploadId}`;
    const redisData = await this.redisService.get(sessionKey);
    if (redisData) {
      try {
        return JSON.parse(redisData) as ChunkUploadSession;
      } catch {
        // Fall back to disk
      }
    }

    const sessionFile = path.join(this.tempDir, uploadId, "session.json");
    if (fs.existsSync(sessionFile)) {
      try {
        const raw = await fs.promises.readFile(sessionFile, "utf-8");
        const session = JSON.parse(raw) as ChunkUploadSession;
        await this.redisService.set(sessionKey, JSON.stringify(session), 86400);
        return session;
      } catch {
        return null;
      }
    }
    return null;
  }

  /**
   * Writes an individual chunk to disk with size bound enforcement
   */
  async uploadChunk(
    uploadId: string,
    chunkIndex: number,
    chunkData: Buffer,
  ): Promise<{ uploadId: string; chunkIndex: number; receivedBytes: number }> {
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
      throw new BadRequestException(`Invalid chunk index: ${chunkIndex}`);
    }

    if (chunkData.length > MAX_UPLOAD_FILE_SIZE) {
      throw new BadRequestException("Chunk size exceeds maximum allowed limit");
    }

    const sessionTempDir = path.join(this.tempDir, uploadId);
    if (!fs.existsSync(sessionTempDir)) {
      throw new BadRequestException(
        `Upload session ${uploadId} not found or expired`,
      );
    }

    const session = await this.getSession(uploadId);
    if (session && chunkIndex >= session.totalChunks) {
      throw new BadRequestException(
        `Chunk index ${chunkIndex} out of bounds (session expects ${session.totalChunks} chunks)`,
      );
    }

    const isStrict = session ? session.strictValidation !== false : true;
    if (isStrict && chunkIndex === 0) {
      const detected = await fileTypeFromBuffer(chunkData.subarray(0, 4100));
      if (!detected || !ALLOWED_MIME_TYPES.includes(detected.mime)) {
        await this.cleanupTempUpload(uploadId);
        throw new BadRequestException(
          "File type verification failed: contents do not match allowed magic bytes",
        );
      }

      if (session) {
        const declared = session.mimeType.toLowerCase();
        const detectedMime = detected.mime.toLowerCase();
        const isDeclaredJpeg =
          declared === "image/jpeg" || declared === "image/jpg";
        const isDetectedJpeg =
          detectedMime === "image/jpeg" || detectedMime === "image/jpg";

        if (
          declared !== "application/octet-stream" &&
          declared !== detectedMime &&
          !(isDeclaredJpeg && isDetectedJpeg)
        ) {
          await this.cleanupTempUpload(uploadId);
          throw new BadRequestException(
            `Declared MIME type '${session.mimeType}' does not match actual detected file type '${detected.mime}'`,
          );
        }
      }
    }

    const chunkFilePath = path.join(sessionTempDir, `chunk_${chunkIndex}.part`);
    await fs.promises.writeFile(chunkFilePath, chunkData);

    return {
      uploadId,
      chunkIndex,
      receivedBytes: chunkData.length,
    };
  }

  /**
   * Returns a list of uploaded chunk indices for resumable clients
   */
  async getUploadedChunks(uploadId: string): Promise<number[]> {
    const sessionTempDir = path.join(this.tempDir, uploadId);
    if (!fs.existsSync(sessionTempDir)) {
      return [];
    }

    const files = await fs.promises.readdir(sessionTempDir);
    const chunkIndices: number[] = [];

    for (const file of files) {
      const match = file.match(/^chunk_(\d+)\.part$/);
      if (match) {
        chunkIndices.push(parseInt(match[1], 10));
      }
    }

    return chunkIndices.sort((a, b) => a - b);
  }

  /**
   * Assembles chunks, performs magic-byte validation, runs photos through Sharp
   * (stripping EXIF/GPS, auto-rotating, resizing, converting to WebP/JPEG),
   * and saves under a random filename.
   */
  async completeChunkedUpload(
    uploadId: string,
    overrideFileName?: string,
    options?: { strict?: boolean },
  ): Promise<{
    filePath: string;
    fileUrl: string;
    checksum: string;
    fileSize: number;
    mimeType: string;
    extractedGps?: { latitude: number; longitude: number } | null;
  }> {
    const session = await this.getSession(uploadId);
    const sessionTempDir = path.join(this.tempDir, uploadId);

    if (!fs.existsSync(sessionTempDir)) {
      throw new BadRequestException(
        `Upload session ${uploadId} does not exist`,
      );
    }

    if (overrideFileName) {
      assertSafeFileName(
        overrideFileName,
        session ? session.mimeType : undefined,
      );
    }

    const uploadedIndices = await this.getUploadedChunks(uploadId);
    const totalExpected = session
      ? session.totalChunks
      : uploadedIndices.length;

    if (totalExpected <= 0 || uploadedIndices.length === 0) {
      throw new BadRequestException(
        `No valid chunks uploaded for session ${uploadId}`,
      );
    }

    // Verify all chunks from 0 to totalExpected - 1 are present contiguously
    const indexSet = new Set(uploadedIndices);
    for (let i = 0; i < totalExpected; i++) {
      if (!indexSet.has(i)) {
        throw new BadRequestException(
          `Missing chunk index ${i}: received ${uploadedIndices.length} of ${totalExpected} required chunks`,
        );
      }
    }

    // Read chunk 0 to verify real file type by magic bytes
    const chunk0Path = path.join(sessionTempDir, "chunk_0.part");
    const chunk0 = await fs.promises.readFile(chunk0Path);
    const detected = await fileTypeFromBuffer(chunk0.subarray(0, 4100));

    const isStrict =
      options?.strict !== undefined
        ? options.strict
        : (session?.strictValidation ?? true);

    if (isStrict) {
      if (!detected || !ALLOWED_MIME_TYPES.includes(detected.mime)) {
        await this.cleanupTempUpload(uploadId);
        throw new BadRequestException(
          "File type verification failed: contents do not match allowed magic bytes",
        );
      }

      if (session) {
        const declared = session.mimeType.toLowerCase();
        const detectedMime = detected.mime.toLowerCase();
        const isDeclaredJpeg =
          declared === "image/jpeg" || declared === "image/jpg";
        const isDetectedJpeg =
          detectedMime === "image/jpeg" || detectedMime === "image/jpg";

        if (
          declared !== "application/octet-stream" &&
          declared !== detectedMime &&
          !(isDeclaredJpeg && isDetectedJpeg)
        ) {
          await this.cleanupTempUpload(uploadId);
          throw new BadRequestException(
            `Declared MIME type '${session.mimeType}' does not match actual detected file type '${detected.mime}'`,
          );
        }
      }
    }

    // Assemble all chunks strictly in index order
    const chunkBuffers: Buffer[] = [];
    for (let index = 0; index < totalExpected; index++) {
      const chunkPath = path.join(sessionTempDir, `chunk_${index}.part`);
      chunkBuffers.push(await fs.promises.readFile(chunkPath));
    }
    const assembledBuffer = Buffer.concat(chunkBuffers);

    if (assembledBuffer.length > MAX_UPLOAD_FILE_SIZE) {
      await this.cleanupTempUpload(uploadId);
      throw new BadRequestException(
        "Assembled file size exceeds 50 MB ceiling",
      );
    }

    const storageName = session?.storageName || crypto.randomUUID();
    const isImage =
      (detected && detected.mime.startsWith("image/")) ||
      Boolean(session?.mimeType && session.mimeType.startsWith("image/"));

    // Images: run every uploaded photo through sharp
    if (isImage) {
      const targetFormat =
        session?.mimeType === "image/jpeg" || detected?.mime === "image/jpeg"
          ? "jpeg"
          : "webp";

      let processed;
      try {
        processed = await processImageWithSharp(assembledBuffer, targetFormat);
      } catch (err: any) {
        await this.cleanupTempUpload(uploadId);
        throw new BadRequestException(
          "Image processing failed: file is not a valid or supported image format",
        );
      }

      const randomFileName = `${storageName}${processed.extension}`;
      const objectKey = `resources/${randomFileName}`;
      await this.storageService.putObject(
        objectKey,
        processed.buffer,
        processed.mimeType,
      );
      const destinationPath =
        this.storageService.resolveLocalFilePath(objectKey) || objectKey;

      await this.cleanupTempUpload(uploadId);

      const checksum = crypto
        .createHash("sha256")
        .update(processed.buffer)
        .digest("hex");
      const fileUrl = toPublicStoragePath(objectKey);

      return {
        filePath: destinationPath,
        fileUrl,
        checksum,
        fileSize: processed.buffer.length,
        mimeType: processed.mimeType,
        extractedGps: processed.gpsCoordinates,
      };
    }

    // Non-image files (PDF, MP4, or test buffers)
    const ext = detected
      ? `.${detected.ext}`
      : path.extname(overrideFileName || session?.fileName || "") || ".dat";
    const randomFileName = `${storageName}${ext}`;
    const objectKey = `resources/${randomFileName}`;
    const finalMime =
      detected?.mime || session?.mimeType || "application/octet-stream";
    await this.storageService.putObject(objectKey, assembledBuffer, finalMime);
    const destinationPath =
      this.storageService.resolveLocalFilePath(objectKey) || objectKey;

    await this.cleanupTempUpload(uploadId);

    const checksum = crypto
      .createHash("sha256")
      .update(assembledBuffer)
      .digest("hex");
    const fileUrl = toPublicStoragePath(objectKey);

    return {
      filePath: destinationPath,
      fileUrl,
      checksum,
      fileSize: assembledBuffer.length,
      mimeType: finalMime,
    };
  }

  /**
   * Clean up temporary chunk directory and upload session
   */
  async cleanupTempUpload(uploadId: string): Promise<void> {
    const sessionKey = `upload:session:${uploadId}`;
    await this.redisService.del(sessionKey);
    const sessionTempDir = path.join(this.tempDir, uploadId);
    if (fs.existsSync(sessionTempDir)) {
      await fs.promises.rm(sessionTempDir, { recursive: true, force: true });
    }
  }

  /**
   * Direct store utility (for single-part small files or unit tests).
   * Validates size, path safety, magic bytes, runs photos through sharp, and stores under random name.
   */
  async storeBuffer(
    fileName: string,
    buffer: Buffer,
    mimeType: string = "application/pdf",
    options?: { strict?: boolean },
  ): Promise<{
    filePath: string;
    fileUrl: string;
    checksum: string;
    fileSize: number;
    mimeType?: string;
    extractedGps?: { latitude: number; longitude: number } | null;
  }> {
    const isStrict = options?.strict !== false;
    assertSafeFileName(fileName, isStrict ? mimeType : undefined);

    if (buffer.length > MAX_UPLOAD_FILE_SIZE) {
      throw new BadRequestException(
        `File size exceeds maximum allowed limit of 50 MB (${buffer.length} bytes provided)`,
      );
    }

    const detected = await fileTypeFromBuffer(buffer.subarray(0, 4100));

    if (isStrict) {
      if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
        throw new BadRequestException(
          `Disallowed MIME type '${mimeType}'. Allowed types: ${ALLOWED_MIME_TYPES.join(", ")}`,
        );
      }
      if (!detected || !ALLOWED_MIME_TYPES.includes(detected.mime)) {
        throw new BadRequestException(
          "File type verification failed: contents do not match allowed magic bytes",
        );
      }
      const declared = mimeType.toLowerCase();
      const detectedMime = detected.mime.toLowerCase();
      const isDeclaredJpeg =
        declared === "image/jpeg" || declared === "image/jpg";
      const isDetectedJpeg =
        detectedMime === "image/jpeg" || detectedMime === "image/jpg";

      if (declared !== detectedMime && !(isDeclaredJpeg && isDetectedJpeg)) {
        throw new BadRequestException(
          `Declared MIME type '${mimeType}' does not match actual detected file type '${detected.mime}'`,
        );
      }
    }

    const isImage =
      (detected && detected.mime.startsWith("image/")) ||
      mimeType.startsWith("image/");

    if (isImage) {
      const targetFormat =
        mimeType === "image/jpeg" || detected?.mime === "image/jpeg"
          ? "jpeg"
          : "webp";

      let processed;
      try {
        processed = await processImageWithSharp(buffer, targetFormat);
      } catch (err: any) {
        throw new BadRequestException(
          "Image processing failed: file is not a valid or supported image format",
        );
      }

      const randomFileName = `${crypto.randomUUID()}${processed.extension}`;
      const objectKey = `resources/${randomFileName}`;
      await this.storageService.putObject(
        objectKey,
        processed.buffer,
        processed.mimeType,
      );
      const destinationPath =
        this.storageService.resolveLocalFilePath(objectKey) || objectKey;

      const checksum = crypto
        .createHash("sha256")
        .update(processed.buffer)
        .digest("hex");
      const fileUrl = toPublicStoragePath(objectKey);

      return {
        filePath: destinationPath,
        fileUrl,
        checksum,
        fileSize: processed.buffer.length,
        mimeType: processed.mimeType,
        extractedGps: processed.gpsCoordinates,
      };
    }

    const ext = detected
      ? `.${detected.ext}`
      : path.extname(fileName) || ".dat";
    const randomFileName = `${crypto.randomUUID()}${ext}`;
    const objectKey = `resources/${randomFileName}`;
    const finalMime = detected?.mime || mimeType;
    await this.storageService.putObject(objectKey, buffer, finalMime);
    const destinationPath =
      this.storageService.resolveLocalFilePath(objectKey) || objectKey;

    const checksum = crypto.createHash("sha256").update(buffer).digest("hex");
    const fileUrl = toPublicStoragePath(objectKey);

    return {
      filePath: destinationPath,
      fileUrl,
      checksum,
      fileSize: buffer.length,
      mimeType: finalMime,
    };
  }
}
