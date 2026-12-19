import { renderCertificatePdf } from './pdfTemplate.ts';
import type { CertificateSnapshot } from './types.ts';

/**
 * Storage boundary separating PDF rendering from persistence/delivery.
 * To adopt AWS S3 later, implement this interface with an S3 adapter
 * and swap the exported singleton without modifying API routes or templates.
 */
export interface CertificateStorageAdapter {
  getPdfBuffer(certificate: CertificateSnapshot): Promise<Buffer>;
}

export class InMemoryPdfStorageAdapter implements CertificateStorageAdapter {
  async getPdfBuffer(certificate: CertificateSnapshot): Promise<Buffer> {
    return renderCertificatePdf(certificate);
  }
}

export const certificateStorage: CertificateStorageAdapter = new InMemoryPdfStorageAdapter();
