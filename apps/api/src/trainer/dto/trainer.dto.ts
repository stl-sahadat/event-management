import { IsArray, IsNotEmpty, IsOptional, IsString } from "class-validator";

export class CreateTrainerDto {
  @IsString()
  @IsNotEmpty({ message: "প্রশিক্ষকের নাম আবশ্যক" })
  name!: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  eventIds?: string[];
}

export class UpdateTrainerDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "প্রশিক্ষকের নাম খালি হতে পারবে না" })
  name?: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  eventIds?: string[];
}

export class UploadTrainerPhotoDto {
  @IsString()
  @IsNotEmpty({ message: "ছবির ডেটা প্রয়োজন" })
  data!: string;
}
