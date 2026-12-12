export interface CertificateItem {
  id: string;
  certificateNumber: string;
  traineeName: string;
  eventTitle: string;
  issueDate: string;
  grade: string;
  status: 'VALID' | 'REVOKED';
  version: number;
  revocationReason?: string | null;
  template?: { id: string; title: string };
  event?: { id: string; title: string };
  [key: string]: unknown;
}

export interface TemplateItem {
  id: string;
  title: string;
  layout: string;
  wording: string;
  signatoryName: string;
  signatoryTitle: string;
  signatureUrl?: string | null;
  logoUrl?: string | null;
  isDefault: boolean;
  event?: { id: string; title: string } | null;
  _count?: { certificates: number };
  [key: string]: unknown;
}
