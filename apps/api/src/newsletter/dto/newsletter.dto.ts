import { IsEmail, IsOptional, IsString } from "class-validator";

export class SubscribeNewsletterDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  mobile?: string;

  @IsOptional()
  @IsString()
  captchaToken?: string;
}
