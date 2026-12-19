export type CertificateItemType = 'BLANKET' | 'JACKET';

export interface CertificateSnapshot {
  certificateId: string;
  donorId: string;
  donationId: string;
  donorName: string;
  itemType: CertificateItemType;
  donationCategory: string;
  actualQuantity: number;
  organizationName: string;
  issuedDate: string;
  status: 'ISSUED';
  templateVersion: string;
  createdAt: string | null;
}

export const CERTIFICATE_TEMPLATE_VERSION = 'v1.0';

export function getIssuingOrganizationName(): string {
  const fromEnv = (process.env.ORG_NAME || '').trim();
  if (fromEnv.length >= 2 && fromEnv.length <= 120) {
    return fromEnv;
  }
  return 'Blanket Run Foundation';
}

export function formatDonationCategory(itemType: string, quantity: number): string {
  const normalized = itemType.toUpperCase();
  if (normalized === 'BLANKET') {
    return quantity === 1 ? 'blanket' : 'blankets';
  }
  if (normalized === 'JACKET') {
    return quantity === 1 ? 'jacket' : 'jackets';
  }
  const base = itemType.trim().toLowerCase() || 'item';
  return quantity === 1 ? base : `${base}s`;
}

export function formatCertificateDate(date: Date = new Date()): string {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function isSafeId(value: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

export function isUuidV4(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
