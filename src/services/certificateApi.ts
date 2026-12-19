import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import type { ActorIdentity, CertificateRecord } from '../types';

export interface CertificateApiItem {
  certificateId: string;
  donorId: string;
  donationId: string;
  donorName: string;
  itemType: 'BLANKET' | 'JACKET';
  donationCategory: string;
  actualQuantity: number;
  organizationName: string;
  issuedDate: string;
  status: 'ISSUED';
  templateVersion: string;
  createdAt: string | null;
}

function normalizeApiBase(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '/api') return '';
  if (trimmed.endsWith('/api')) return trimmed.slice(0, -4);
  return trimmed;
}

const API_BASE = normalizeApiBase(import.meta.env.VITE_API_BASE_URL as string | undefined);

function apiUrl(route: string): string {
  const normalizedRoute = route.startsWith('/') ? route : `/${route}`;
  const full = `${API_BASE}${normalizedRoute}`;
  return full.replace(/\/api\/api(?=\/|$)/, '/api');
}

async function getBearerHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Your session has expired. Please sign in again.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    ...(extra || {}),
  };
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (data?.error) return data.error;
  } catch {
    // ignore JSON parse failure
  }
  return fallback;
}

export async function listMyCertificatesApi(): Promise<CertificateApiItem[]> {
  const headers = await getBearerHeaders();
  const res = await fetch(apiUrl('/api/v1/certificates/me'), { headers });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to load certificates.'));
  }
  const data = (await res.json()) as { certificates?: CertificateApiItem[] };
  return data.certificates || [];
}

export async function getCertificateApi(certificateId: string): Promise<CertificateApiItem> {
  const headers = await getBearerHeaders();
  const res = await fetch(apiUrl(`/api/v1/certificates/${encodeURIComponent(certificateId)}`), {
    headers,
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Certificate could not be retrieved.'));
  }
  const data = (await res.json()) as { certificate: CertificateApiItem };
  return data.certificate;
}

export async function generateCertificateForDonation(
  donationId: string
): Promise<{ certificate: CertificateApiItem; alreadyIssued: boolean }> {
  const headers = await getBearerHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch(
    apiUrl(`/api/v1/certificates/generate/${encodeURIComponent(donationId)}`),
    {
      method: 'POST',
      headers,
    }
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to generate appreciation certificate.'));
  }
  return (await res.json()) as { certificate: CertificateApiItem; alreadyIssued: boolean };
}

export async function fetchCertificatePdfBlob(
  certificateId: string,
  mode: 'preview' | 'download'
): Promise<Blob> {
  const headers = await getBearerHeaders();
  const res = await fetch(
    apiUrl(`/api/v1/certificates/${encodeURIComponent(certificateId)}/${mode}`),
    { headers }
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to generate certificate PDF.'));
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/pdf')) {
    throw new Error('Unexpected response received while generating certificate PDF.');
  }
  return res.blob();
}

export async function downloadCertificatePdf(certificateId: string): Promise<void> {
  const blob = await fetchCertificatePdfBlob(certificateId, 'download');
  const safeId = certificateId.replace(/[^a-zA-Z0-9_-]/g, '');
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `BlanketRun_Certificate_${safeId}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    // Allow browser time to start download before revoking object URL
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}

export function subscribeCertificates(
  actor: ActorIdentity,
  onData: (items: CertificateRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q =
    actor.role === 'ngo_admin'
      ? query(collection(db, 'certificates'), limit(100))
      : query(collection(db, 'certificates'), where('donorId', '==', actor.uid), limit(100));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs
          .map((d) => d.data() as CertificateRecord)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
      ),
    (err) => onError?.(err)
  );
}
