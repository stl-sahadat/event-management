// Module: Auth
// Purpose: Authentication module configuration
// Key Features: Exports AuthService, EncryptionService, JwtModule, CsrfGuard and provides AuthController

import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { AuthService } from "./auth.service";
import { JwtStrategy } from "./jwt.strategy";
import { EncryptionService } from "./encryption.service";
import { CsrfGuard } from "./csrf.guard";
import { AuthController } from "./auth.controller";
import { AdminUsersController } from "./admin-users.controller";
import { AdminUsersService } from "./admin-users.service";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";

@Module({
  imports: [
    PassportModule,
    PrismaModule,
    AuditModule,
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret) {
          throw new Error("JWT_SECRET environment variable is required");
        }
        return {
          secret,
          signOptions: { expiresIn: "24h" },
        };
      },
    }),
  ],
  controllers: [AuthController, AdminUsersController],
  providers: [
    AuthService,
    AdminUsersService,
    JwtStrategy,
    EncryptionService,
    CsrfGuard,
  ],
  exports: [
    AuthService,
    AdminUsersService,
    JwtModule,
    EncryptionService,
    CsrfGuard,
  ],
})
export class AuthModule {}
