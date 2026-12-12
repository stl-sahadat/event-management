import { Allow, IsOptional } from "class-validator";
// Module: Certificate DTOs
// Purpose: Data transfer objects for certificate templates, issuance, re-issue, and revocation

export class CreateTemplateDto {
  @Allow()
  title!: string;
  @IsOptional()
  @Allow()
  eventId?: string;
  @IsOptional()
  @Allow()
  layout?: string;
  @Allow()
  wording!: string;
  @Allow()
  signatoryName!: string;
  @Allow()
  signatoryTitle!: string;
  @IsOptional()
  @Allow()
  signatureUrl?: string;
  @IsOptional()
  @Allow()
  logoUrl?: string;
  @IsOptional()
  @Allow()
  isDefault?: boolean;
}

export class UpdateTemplateDto {
  @IsOptional()
  @Allow()
  title?: string;
  @IsOptional()
  @Allow()
  eventId?: string;
  @IsOptional()
  @Allow()
  layout?: string;
  @IsOptional()
  @Allow()
  wording?: string;
  @IsOptional()
  @Allow()
  signatoryName?: string;
  @IsOptional()
  @Allow()
  signatoryTitle?: string;
  @IsOptional()
  @Allow()
  signatureUrl?: string;
  @IsOptional()
  @Allow()
  logoUrl?: string;
  @IsOptional()
  @Allow()
  isDefault?: boolean;
}

export class BulkIssueDto {
  @Allow()
  eventId!: string;
  @IsOptional()
  @Allow()
  templateId?: string;
  @IsOptional()
  @Allow()
  grade?: string;
}

export class ReissueCertificateDto {
  @IsOptional()
  @Allow()
  grade?: string;
  @IsOptional()
  @Allow()
  templateId?: string;
  @IsOptional()
  @Allow()
  reason?: string;
}

export class RevokeCertificateDto {
  @Allow()
  reason!: string;
}
