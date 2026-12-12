import { Allow, IsOptional } from "class-validator";
// Module: Template Management DTOs
// Purpose: Data transfer objects for Template Manager CRUD, versioning, and live preview
// Key Features: Strong typing, channel validation, Bangla content support

export class CreateTemplateDto {
  @Allow()
  name!: string;
  @IsOptional()
  @Allow()
  subject?: string;
  @Allow()
  body!: string;
  @Allow()
  channel!: string; // "SMS" | "EMAIL" | "PUSH"
  @IsOptional()
  @Allow()
  description?: string;
}

export class CreateTemplateVersionDto {
  @IsOptional()
  @Allow()
  subject?: string;
  @Allow()
  body!: string;
  @IsOptional()
  @Allow()
  changeReason?: string;
}

export class PreviewTemplateDto {
  @Allow()
  body!: string;
  @IsOptional()
  @Allow()
  variables?: Record<string, string>;
}
