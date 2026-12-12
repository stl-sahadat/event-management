import { IsObject, IsString } from "class-validator";

export class CreateFormDto {
  @IsString()
  title!: string;

  @IsString()
  eventId!: string;
}

export class CreateFormVersionDto {
  @IsObject()
  schema!: Record<string, any>;
}

export class DuplicateFormDto {
  @IsString()
  sourceEventId!: string;

  @IsString()
  targetEventId!: string;
}
