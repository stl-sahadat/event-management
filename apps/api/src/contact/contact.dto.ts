// Module: Contact DTO
// Purpose: Validation schema for public contact submissions

import { z } from "zod";
import { IsEmail, IsOptional, IsString } from "class-validator";

export const createContactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "নাম কমপক্ষে ২ অক্ষরের হতে হবে (Name must be at least 2 characters)"),
  email: z
    .string()
    .trim()
    .email("সঠিক ইমেইল ঠিকানা দিন (Invalid email address)"),
  mobile: z.string().trim().optional().or(z.literal("")),
  subject: z.string().trim().optional().or(z.literal("")),
  message: z
    .string()
    .trim()
    .min(
      10,
      "বার্তা কমপক্ষে ১০ অক্ষরের হতে হবে (Message must be at least 10 characters)",
    ),
  captchaToken: z.string().optional(),
});

export class CreateContactDto {
  @IsString()
  name!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  mobile?: string;

  @IsOptional()
  @IsString()
  subject?: string;

  @IsString()
  message!: string;

  @IsOptional()
  @IsString()
  captchaToken?: string;
}
