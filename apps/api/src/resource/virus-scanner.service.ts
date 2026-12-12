// Module: Virus Scanner Service
// Purpose: Inspects uploaded resources for malicious signatures, shell scripts, and malicious document payloads
// Key Features: EICAR test string detection, binary header analysis, embedded PDF script detection, database status synchronization

import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import { PrismaService } from '../prisma/prisma.service';
import { VirusScanStatus } from '../../../../packages/shared/src';

export interface ScanResult {
  status: VirusScanStatus;
  threatFound?: string;
  scannedAt: Date;
}

@Injectable()
export class VirusScannerService {
  private readonly logger = new Logger(VirusScannerService.name);

  // EICAR standard anti-virus test file signature
  private readonly EICAR_SIGNATURE = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

  // Dangerous script patterns in documents
  private readonly DANGEROUS_PATTERNS = [
    /\/JavaScript/i,
    /\/Launch\s*<</i,
    /<script[\s\S]*?>[\s\S]*?<\/script>/i,
    /javascript:/i,
    /powershell(?:\.exe)?\s+-[eE]/i,
    /cmd(?:\.exe)?\s+\/[cC]/i,
  ];

  constructor(private prisma: PrismaService) {}

  /**
   * Scans a file on disk for security threats
   */
  async scanFile(filePath: string): Promise<ScanResult> {
    const scannedAt = new Date();

    if (!fs.existsSync(filePath)) {
      return { status: 'INFECTED', threatFound: 'File missing or unreadable', scannedAt };
    }

    try {
      const buffer = await fs.promises.readFile(filePath);
      // 1. Check for EICAR signature (scan full buffer)
      if (buffer.includes(Buffer.from(this.EICAR_SIGNATURE))) {
        this.logger.warn(`EICAR test signature detected in file: ${filePath}`);
        return { status: 'INFECTED', threatFound: 'EICAR-Test-Signature', scannedAt };
      }

      // 2. Check for unexpected Windows PE Executable (MZ) or Linux ELF header masquerading as PDF/Doc
      if (buffer.length >= 4) {
        // MZ header: 0x4D 0x5A
        if (buffer[0] === 0x4d && buffer[1] === 0x5a) {
          this.logger.warn(`Disguised Windows executable header detected in: ${filePath}`);
          return { status: 'INFECTED', threatFound: 'Disguised-Executable-Binary', scannedAt };
        }
        // ELF header: 0x7F 'E' 'L' 'F'
        if (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
          this.logger.warn(`Disguised Linux ELF binary detected in: ${filePath}`);
          return { status: 'INFECTED', threatFound: 'Disguised-ELF-Binary', scannedAt };
        }
      }

      // 3. Check for dangerous script execution payloads across the entire document
      const maxDirectScanSize = 16 * 1024 * 1024; // 16MB
      if (buffer.length <= maxDirectScanSize) {
        const textContent = buffer.toString('utf-8');
        for (const pattern of this.DANGEROUS_PATTERNS) {
          if (pattern.test(textContent)) {
            this.logger.warn(`Suspicious active script payload detected in: ${filePath}`);
            return { status: 'INFECTED', threatFound: 'Malicious-Active-Script', scannedAt };
          }
        }
      } else {
        // Sliding window scan with 2KB overlap for large files
        const chunkSize = 2 * 1024 * 1024;
        const overlap = 2048;
        for (let offset = 0; offset < buffer.length; offset += (chunkSize - overlap)) {
          const sliceEnd = Math.min(buffer.length, offset + chunkSize);
          const chunkText = buffer.toString('utf-8', offset, sliceEnd);
          for (const pattern of this.DANGEROUS_PATTERNS) {
            if (pattern.test(chunkText)) {
              this.logger.warn(`Suspicious active script payload detected at offset ${offset} in: ${filePath}`);
              return { status: 'INFECTED', threatFound: 'Malicious-Active-Script', scannedAt };
            }
          }
        }
      }

      return { status: 'CLEAN', scannedAt };
    } catch (error) {
      this.logger.error(`Error during virus scan of ${filePath}:`, error);
      return { status: 'INFECTED', threatFound: 'Scan-Error', scannedAt };
    }
  }

  /**
   * Scans a resource file and updates its database status
   */
  async scanAndUpdateResource(resourceId: string, filePath: string): Promise<ScanResult> {
    const result = await this.scanFile(filePath);

    await this.prisma.resource.update({
      where: { id: resourceId },
      data: {
        virusScanStatus: result.status,
      },
    });

    return result;
  }
}
