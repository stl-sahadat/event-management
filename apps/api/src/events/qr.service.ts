import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class QrCodeService {
  constructor(private jwtService: JwtService) {}

  generateQrToken(submissionId: string): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET environment variable is required');
    }
    return this.jwtService.sign({ submissionId }, { secret });
  }

  verifyQrToken(token: string) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET environment variable is required');
    }
    return this.jwtService.verify(token, { secret });
  }
}
