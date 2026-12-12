// Module: Virus Scanner Service Unit Tests
// Purpose: Test threat detection (EICAR standard string, PE binary headers, active PDF script patterns)
// Key Features: Clean file pass-through, infected file isolation, database status synchronization

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { VirusScannerService } from '../virus-scanner.service';
import * as fs from 'fs';
import * as path from 'path';

describe('VirusScannerService', () => {
  let service: VirusScannerService;
  let mockPrisma: any;
  const testDir = path.join(process.cwd(), 'virus_scan_test');

  beforeEach(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }
    mockPrisma = {
      resource: {
        update: vi.fn(),
      },
    };
    service = new VirusScannerService(mockPrisma);
  });

  afterEach(async () => {
    if (fs.existsSync(testDir)) {
      await fs.promises.rm(testDir, { recursive: true, force: true });
    }
  });

  it('should mark a clean benign PDF file as CLEAN', async () => {
    const cleanPath = path.join(testDir, 'clean.pdf');
    await fs.promises.writeFile(cleanPath, '%PDF-1.4\n1 0 obj\n<< /Title (Jummah Khutba) >>\nendobj\n%%EOF');

    const result = await service.scanFile(cleanPath);
    expect(result.status).toBe('CLEAN');
    expect(result.threatFound).toBeUndefined();
  });

  it('should detect the standard EICAR anti-virus test file string and mark INFECTED', async () => {
    const eicarPath = path.join(testDir, 'eicar.txt');
    const eicarString = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
    await fs.promises.writeFile(eicarPath, eicarString);

    const result = await service.scanFile(eicarPath);
    expect(result.status).toBe('INFECTED');
    expect(result.threatFound).toBe('EICAR-Test-Signature');
  });

  it('should detect a disguised Windows PE executable header (MZ) and mark INFECTED', async () => {
    const fakePdfPath = path.join(testDir, 'disguised_exe.pdf');
    // MZ header: 0x4D 0x5A followed by binary bytes
    const buffer = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
    await fs.promises.writeFile(fakePdfPath, buffer);

    const result = await service.scanFile(fakePdfPath);
    expect(result.status).toBe('INFECTED');
    expect(result.threatFound).toBe('Disguised-Executable-Binary');
  });

  it('should detect malicious active embedded script tags in document streams', async () => {
    const scriptDocPath = path.join(testDir, 'xss_doc.pdf');
    const content = '%PDF-1.4\n<</S /JavaScript /JS (app.alert("malicious"))>>\n%%EOF';
    await fs.promises.writeFile(scriptDocPath, content);

    const result = await service.scanFile(scriptDocPath);
    expect(result.status).toBe('INFECTED');
    expect(result.threatFound).toBe('Malicious-Active-Script');
  });

  it('scanAndUpdateResource should update database status', async () => {
    const cleanPath = path.join(testDir, 'clean2.pdf');
    await fs.promises.writeFile(cleanPath, '%PDF-1.4 clean content');

    await service.scanAndUpdateResource('res-123', cleanPath);

    expect(mockPrisma.resource.update).toHaveBeenCalledWith({
      where: { id: 'res-123' },
      data: { virusScanStatus: 'CLEAN' },
    });
  });

  it('should detect malicious active embedded scripts even when placed beyond 512KB offset (evasion attempt)', async () => {
    const deepDocPath = path.join(testDir, 'deep_payload.pdf');
    // Generate 600KB of harmless PDF comments followed by malicious /JavaScript payload
    const padding = '% Harmless PDF comment line repeated for padding\n'.repeat(12000);
    const content = `%PDF-1.4\n${padding}\n<</S /JavaScript /JS (app.alert("hidden_deep"))>>\n%%EOF`;
    await fs.promises.writeFile(deepDocPath, content);

    const result = await service.scanFile(deepDocPath);
    expect(result.status).toBe('INFECTED');
    expect(result.threatFound).toBe('Malicious-Active-Script');
  });
});
