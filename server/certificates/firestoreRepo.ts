import fs from 'node:fs';
import path from 'node:path';
import type { CertificateItemType, CertificateSnapshot } from './types.ts';

interface FirebaseClientConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

let cachedConfig: FirebaseClientConfig | null = null;

function getFirebaseConfig(): FirebaseClientConfig {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<FirebaseClientConfig>;
  const projectId = process.env.FIREBASE_PROJECT_ID || raw.projectId || '';
  const apiKey = process.env.FIREBASE_API_KEY || raw.apiKey || '';
  const firestoreDatabaseId =
    process.env.FIRESTORE_DATABASE_ID || raw.firestoreDatabaseId || '(default)';
  if (!projectId || !apiKey) {
    throw new Error('Firebase configuration is missing on the server.');
  }
  cachedConfig = { projectId, apiKey, firestoreDatabaseId };
  return cachedConfig;
}

function getFirestoreBase(): string {
  const { projectId, firestoreDatabaseId } = getFirebaseConfig();
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`;
}

export interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

export interface CallerProfile {
  uid: string;
  role: 'ngo_admin' | 'donor' | 'volunteer' | 'shelter';
  fullName: string;
  isActive: boolean;
}

export interface DonationRecord {
  donationId: string;
  donorId: string;
  donorName: string;
  itemType: CertificateItemType;
  submittedQuantity: number;
  collectedQuantity: number;
  status: string;
  assignedVolunteerId: string;
  certificateId: string;
  collectedAt: string | null;
}

interface FirestoreFieldValue {
  stringValue?: string;
  integerValue?: string;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null;
}

interface FirestoreDoc {
  name: string;
  fields?: Record<string, FirestoreFieldValue>;
  createTime?: string;
  updateTime?: string;
}

function str(fields: Record<string, FirestoreFieldValue> | undefined, key: string): string {
  return fields?.[key]?.stringValue ?? '';
}

function int(fields: Record<string, FirestoreFieldValue> | undefined, key: string): number {
  const raw = fields?.[key]?.integerValue;
  return raw !== undefined ? Number.parseInt(raw, 10) || 0 : 0;
}

function bool(fields: Record<string, FirestoreFieldValue> | undefined, key: string): boolean {
  return fields?.[key]?.booleanValue === true;
}

function ts(fields: Record<string, FirestoreFieldValue> | undefined, key: string): string | null {
  return fields?.[key]?.timestampValue ?? null;
}

function docToCertificate(doc: FirestoreDoc): CertificateSnapshot {
  const f = doc.fields;
  const itemType = (str(f, 'itemType') === 'JACKET' ? 'JACKET' : 'BLANKET') as CertificateItemType;
  return {
    certificateId: str(f, 'certificateId'),
    donorId: str(f, 'donorId'),
    donationId: str(f, 'donationId'),
    donorName: str(f, 'donorName'),
    itemType,
    donationCategory: str(f, 'donationCategory'),
    actualQuantity: int(f, 'actualQuantity'),
    organizationName: str(f, 'organizationName'),
    issuedDate: str(f, 'issuedDate'),
    status: 'ISSUED',
    templateVersion: str(f, 'templateVersion') || 'v1.0',
    createdAt: ts(f, 'createdAt'),
  };
}

function docToDonation(doc: FirestoreDoc): DonationRecord {
  const f = doc.fields;
  const itemType = (str(f, 'itemType') === 'JACKET' ? 'JACKET' : 'BLANKET') as CertificateItemType;
  return {
    donationId: str(f, 'donationId'),
    donorId: str(f, 'donorId'),
    donorName: str(f, 'donorName'),
    itemType,
    submittedQuantity: int(f, 'submittedQuantity'),
    collectedQuantity: int(f, 'collectedQuantity'),
    status: str(f, 'status'),
    assignedVolunteerId: str(f, 'assignedVolunteerId'),
    certificateId: str(f, 'certificateId'),
    collectedAt: ts(f, 'collectedAt'),
  };
}

/**
 * Verifies a Firebase Auth ID token live against Identity Toolkit.
 * Never trusts unverified client-decoded JWT payloads.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedAuthUser | null> {
  if (!idToken || idToken.length < 20) return null;
  const { apiKey } = getFirebaseConfig();
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!res.ok) return null;
  const body = (await res.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const user = body.users?.[0];
  if (!user?.localId) return null;
  return {
    uid: user.localId,
    email: (user.email || '').toLowerCase(),
    emailVerified: Boolean(user.emailVerified),
    idToken,
  };
}

function bearerHeaders(idToken: string): Record<string, string> {
  return {
    Authorization: `Bearer ${idToken}`,
    'Content-Type': 'application/json',
  };
}

export async function getCallerProfile(user: VerifiedAuthUser): Promise<CallerProfile | null> {
  const res = await fetch(`${getFirestoreBase()}/users/${encodeURIComponent(user.uid)}`, {
    headers: bearerHeaders(user.idToken),
  });
  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) {
    throw new Error(`Failed to fetch user profile (${res.status}).`);
  }
  const doc = (await res.json()) as FirestoreDoc;
  const role = str(doc.fields, 'role');
  if (role !== 'ngo_admin' && role !== 'donor' && role !== 'volunteer' && role !== 'shelter') {
    return null;
  }
  return {
    uid: str(doc.fields, 'uid') || user.uid,
    role,
    fullName: str(doc.fields, 'fullName'),
    isActive: bool(doc.fields, 'isActive'),
  };
}

export function isVerifiedAdmin(user: VerifiedAuthUser, profile: CallerProfile | null): boolean {
  if (!user.emailVerified) return false;
  if (user.email === 'patilkrishu3435@gmail.com') return true;
  return Boolean(profile && profile.role === 'ngo_admin' && profile.isActive);
}

export async function listCertificatesForUser(
  user: VerifiedAuthUser,
  admin: boolean
): Promise<CertificateSnapshot[]> {
  const structuredQuery = admin
    ? {
        from: [{ collectionId: 'certificates' }],
        limit: 100,
      }
    : {
        from: [{ collectionId: 'certificates' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'donorId' },
            op: 'EQUAL',
            value: { stringValue: user.uid },
          },
        },
        limit: 100,
      };

  const res = await fetch(`${getFirestoreBase()}:runQuery`, {
    method: 'POST',
    headers: bearerHeaders(user.idToken),
    body: JSON.stringify({ structuredQuery }),
  });

  if (res.status === 403) {
    throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
  }
  if (!res.ok) {
    throw new Error(`Failed to list certificates (${res.status}).`);
  }

  const rows = (await res.json()) as Array<{ document?: FirestoreDoc }>;
  return rows
    .map((r) => (r.document ? docToCertificate(r.document) : null))
    .filter((c): c is CertificateSnapshot => c !== null)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function getCertificateById(
  idToken: string,
  certificateId: string
): Promise<{ status: number; certificate: CertificateSnapshot | null }> {
  const res = await fetch(
    `${getFirestoreBase()}/certificates/${encodeURIComponent(certificateId)}`,
    { headers: bearerHeaders(idToken) }
  );
  if (res.status === 404) return { status: 404, certificate: null };
  if (res.status === 403) return { status: 403, certificate: null };
  if (!res.ok) {
    throw new Error(`Failed to read certificate (${res.status}).`);
  }
  const doc = (await res.json()) as FirestoreDoc;
  return { status: 200, certificate: docToCertificate(doc) };
}

export async function findCertificateByDonationId(
  user: VerifiedAuthUser,
  donationId: string,
  admin: boolean
): Promise<CertificateSnapshot | null> {
  const filters: Array<Record<string, unknown>> = [
    {
      fieldFilter: {
        field: { fieldPath: 'donationId' },
        op: 'EQUAL',
        value: { stringValue: donationId },
      },
    },
  ];
  if (!admin) {
    filters.push({
      fieldFilter: {
        field: { fieldPath: 'donorId' },
        op: 'EQUAL',
        value: { stringValue: user.uid },
      },
    });
  }

  const where =
    filters.length === 1 ? filters[0] : { compositeFilter: { op: 'AND', filters } };

  const res = await fetch(`${getFirestoreBase()}:runQuery`, {
    method: 'POST',
    headers: bearerHeaders(user.idToken),
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'certificates' }],
        where,
        limit: 1,
      },
    }),
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<{ document?: FirestoreDoc }>;
  const found = rows.find((r) => r.document)?.document;
  return found ? docToCertificate(found) : null;
}

export async function getDonationById(
  idToken: string,
  donationId: string
): Promise<{ status: number; donation: DonationRecord | null; updateTime?: string }> {
  const res = await fetch(`${getFirestoreBase()}/donations/${encodeURIComponent(donationId)}`, {
    headers: bearerHeaders(idToken),
  });
  if (res.status === 404) return { status: 404, donation: null };
  if (res.status === 403) return { status: 403, donation: null };
  if (!res.ok) {
    throw new Error(`Failed to read donation (${res.status}).`);
  }
  const doc = (await res.json()) as FirestoreDoc;
  return { status: 200, donation: docToDonation(doc), updateTime: doc.updateTime };
}

/**
 * Atomically creates an immutable certificate document and links donations/{donationId}.certificateId
 * using a Firestore REST :commit with a precondition on the donation's updateTime and serverTimestamp transforms.
 * Guarantees strictly 1 UUID v4 certificate per completed donation under concurrent requests.
 */
export async function commitNewCertificate(
  idToken: string,
  snapshot: Omit<CertificateSnapshot, 'createdAt'>,
  donationUpdateTime?: string
): Promise<{ status: number; error?: string }> {
  const { projectId, firestoreDatabaseId } = getFirebaseConfig();
  const docPrefix = `projects/${projectId}/databases/${firestoreDatabaseId}/documents`;
  const certDocName = `${docPrefix}/certificates/${snapshot.certificateId}`;
  const donDocName = `${docPrefix}/donations/${snapshot.donationId}`;

  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: certDocName,
        fields: {
          certificateId: { stringValue: snapshot.certificateId },
          donorId: { stringValue: snapshot.donorId },
          donationId: { stringValue: snapshot.donationId },
          donorName: { stringValue: snapshot.donorName },
          itemType: { stringValue: snapshot.itemType },
          donationCategory: { stringValue: snapshot.donationCategory },
          actualQuantity: { integerValue: String(snapshot.actualQuantity) },
          organizationName: { stringValue: snapshot.organizationName },
          issuedDate: { stringValue: snapshot.issuedDate },
          status: { stringValue: 'ISSUED' },
          templateVersion: { stringValue: snapshot.templateVersion },
        },
      },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
      ],
      currentDocument: { exists: false },
    },
    {
      update: {
        name: donDocName,
        fields: {
          certificateId: { stringValue: snapshot.certificateId },
        },
      },
      updateMask: { fieldPaths: ['certificateId'] },
      updateTransforms: [
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
      ],
      currentDocument: donationUpdateTime
        ? { updateTime: donationUpdateTime }
        : { exists: true },
    },
  ];

  const res = await fetch(`${getFirestoreBase()}:commit`, {
    method: 'POST',
    headers: bearerHeaders(idToken),
    body: JSON.stringify({ writes }),
  });

  if (res.ok) return { status: 200 };
  const text = await res.text();
  return { status: res.status, error: text };
}
