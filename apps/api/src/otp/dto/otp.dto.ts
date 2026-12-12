import { IsEnum, IsOptional, IsString } from "class-validator";
import type { OtpPurpose } from "../otp.service";

const OTP_PURPOSES = ["AUTH", "PHONE_CHANGE", "STEP_UP"] as const;

export class SendOtpDto {
  @IsString()
  mobile!: string;

  @IsOptional()
  @IsEnum(OTP_PURPOSES)
  purpose?: OtpPurpose;

  @IsOptional()
  @IsString()
  captchaToken?: string;
}

export class VerifyOtpDto {
  @IsString()
  mobile!: string;

  @IsString()
  code!: string;

  @IsOptional()
  @IsEnum(OTP_PURPOSES)
  purpose?: OtpPurpose;

  @IsOptional()
  @IsString()
  deviceId?: string;

  @IsOptional()
  @IsString()
  deviceName?: string;
}

export class SendMagicLinkDto {
  @IsString()
  mobile!: string;

  @IsOptional()
  @IsString()
  captchaToken?: string;
}

export class VerifyMagicLinkDto {
  @IsString()
  token!: string;

  @IsOptional()
  @IsString()
  deviceId?: string;

  @IsOptional()
  @IsString()
  deviceName?: string;
}
