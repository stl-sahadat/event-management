import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsString,
  MinLength,
} from "class-validator";

export const ADMIN_ROLES = [
  "super_admin",
  "admin",
  "event_manager",
  "staff",
  "editor",
  "reviewer",
] as const;

export class CreateAdminUserDto {
  @IsEmail({}, { message: "সঠিক ইমেইল ঠিকানা দিন" })
  email!: string;

  @IsString()
  @IsIn(ADMIN_ROLES, { message: "অবৈধ রোল নির্বাচন করা হয়েছে" })
  role!: string;

  @IsString()
  @MinLength(8, { message: "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে" })
  temporaryPassword!: string;
}

export class ChangeAdminRoleDto {
  @IsString()
  @IsIn(ADMIN_ROLES, { message: "অবৈধ রোল নির্বাচন করা হয়েছে" })
  role!: string;
}

export class ChangeAdminStatusDto {
  @IsBoolean()
  isActive!: boolean;
}

export class ChangeOwnPasswordDto {
  @IsString()
  @IsNotEmpty({ message: "বর্তমান পাসওয়ার্ড আবশ্যক" })
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: "নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে" })
  newPassword!: string;
}
