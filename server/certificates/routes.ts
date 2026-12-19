import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  commitNewCertificate,
  findCertificateByDonationId,
  getCallerProfile,
  getCertificateById,
  getDonationById,
  isVerifiedAdmin,
  listCertificatesForUser,
  verifyFirebaseIdToken,
  type CallerProfile,
  type VerifiedAuthUser,
} from './firestoreRepo.ts';
import { certificateStorage } from './storage.ts';
import {
  CERTIFICATE_TEMPLATE_VERSION,
  formatCertificateDate,
  formatDonationCategory,
  getIssuingOrganizationName,
  isSafeId,
} from './types.ts';

interface AuthedRequest extends Request {
  authUser?: VerifiedAuthUser;
  callerProfile?: CallerProfile | null;
  isAdmin?: boolean;
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required. Missing bearer token.' });
      return;
    }
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({ error: 'Invalid or expired authentication session.' });
      return;
    }
    const profile = await getCallerProfile(verified);
    const admin = isVerifiedAdmin(verified, profile);
    if (!admin && (!profile || !profile.isActive)) {
      res.status(403).json({ error: 'Account is inactive or missing a registered profile.' });
      return;
    }
    req.authUser = verified;
    req.callerProfile = profile;
    req.isAdmin = admin;
    next();
  } catch (err) {
    console.error('Certificate auth error:', err);
    res.status(500).json({ error: 'Unable to verify authentication session.' });
  }
}

export const certificatesRouter = express.Router();

// GET /api/v1/certificates/me
certificatesRouter.get('/me', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const admin = Boolean(req.isAdmin);
    const certificates = await listCertificatesForUser(user, admin);
    res.json({ certificates });
  } catch (err) {
    const code = (err as { statusCode?: number })?.statusCode || 500;
    res.status(code).json({
      error: code === 403 ? 'Not authorized to list certificates.' : 'Failed to load certificates.',
    });
  }
});

// POST /api/v1/certificates/generate/:donationId
certificatesRouter.post(
  '/generate/:donationId',
  requireAuth,
  async (req: AuthedRequest, res: Response) => {
    try {
      const donationId = String(req.params.donationId || '').trim();
      if (!isSafeId(donationId)) {
        res.status(400).json({ error: 'Invalid donation ID format.' });
        return;
      }

      const user = req.authUser!;
      const profile = req.callerProfile;
      const admin = Boolean(req.isAdmin);

      // 1. Read donation from Firestore (rules enforce donor/volunteer/admin access)
      const donResult = await getDonationById(user.idToken, donationId);
      if (donResult.status === 404) {
        res.status(404).json({ error: 'Donation record not found.' });
        return;
      }
      if (donResult.status === 403 || !donResult.donation) {
        res.status(403).json({ error: 'You are not authorized to issue a certificate for this donation.' });
        return;
      }
      const donation = donResult.donation;

      // 2. Enforce strict RBAC
      const isOwnerDonor = profile?.role === 'donor' && donation.donorId === user.uid;
      const isAssignedVolunteer =
        profile?.role === 'volunteer' && donation.assignedVolunteerId === user.uid;
      if (!admin && !isOwnerDonor && !isAssignedVolunteer) {
        res.status(403).json({ error: 'You are not authorized to generate this certificate.' });
        return;
      }

      // 3. Enforce completion trigger: ONLY COLLECTED donations with actual received quantity > 0
      if (donation.status !== 'COLLECTED') {
        res.status(400).json({
          error: 'Certificate can only be generated after the donation is successfully received at the warehouse.',
        });
        return;
      }
      if (donation.collectedQuantity <= 0) {
        res.status(400).json({
          error: 'Certificate cannot be issued because the actual received quantity is zero.',
        });
        return;
      }

      // 4. Idempotency: if already linked, return existing certificate without creating a new UUID
      if (donation.certificateId) {
        if (admin || isOwnerDonor) {
          const existing = await getCertificateById(user.idToken, donation.certificateId);
          if (existing.certificate) {
            res.json({ certificate: existing.certificate, alreadyIssued: true });
            return;
          }
        } else {
          // Volunteer completing a retry should not read private donor certificate content
          res.json({
            certificate: {
              certificateId: donation.certificateId,
              donationId: donation.donationId,
              status: 'ISSUED',
            },
            alreadyIssued: true,
          });
          return;
        }
      }

      // Double-check certificates collection by donationId for donor/admin backfill safety
      if (admin || isOwnerDonor) {
        const existingByDon = await findCertificateByDonationId(user, donationId, admin);
        if (existingByDon) {
          res.json({ certificate: existingByDon, alreadyIssued: true });
          return;
        }
      }

      // 5. Generate new UUID v4 and commit immutable snapshot + link donation atomically
      const certificateId = crypto.randomUUID();
      const orgName = getIssuingOrganizationName();
      const issuedDateObj = donation.collectedAt ? new Date(donation.collectedAt) : new Date();
      const snapshot = {
        certificateId,
        donorId: donation.donorId,
        donationId: donation.donationId,
        donorName: (donation.donorName.trim() ? donation.donorName : 'Valued Donor').slice(0, 100),
        itemType: donation.itemType,
        donationCategory: formatDonationCategory(donation.itemType, donation.collectedQuantity),
        actualQuantity: donation.collectedQuantity,
        organizationName: orgName,
        issuedDate: formatCertificateDate(
          Number.isNaN(issuedDateObj.getTime()) ? new Date() : issuedDateObj
        ),
        status: 'ISSUED' as const,
        templateVersion: CERTIFICATE_TEMPLATE_VERSION,
      };

      const commit = await commitNewCertificate(user.idToken, snapshot, donResult.updateTime);

      if (commit.status === 200) {
        res.status(201).json({
          certificate: { ...snapshot, createdAt: new Date().toISOString() },
          alreadyIssued: false,
        });
        return;
      }

      // Handle concurrent race where another request just issued the certificate for this donation
      if (commit.status === 400 || commit.status === 409) {
        const retryDon = await getDonationById(user.idToken, donationId);
        if (retryDon.donation?.certificateId) {
          if (admin || isOwnerDonor) {
            const existing = await getCertificateById(user.idToken, retryDon.donation.certificateId);
            if (existing.certificate) {
              res.json({ certificate: existing.certificate, alreadyIssued: true });
              return;
            }
          } else {
            res.json({
              certificate: {
                certificateId: retryDon.donation.certificateId,
                donationId,
                status: 'ISSUED',
              },
              alreadyIssued: true,
            });
            return;
          }
        }
      }

      console.error('Certificate commit failed:', commit.status, commit.error);
      res.status(commit.status === 403 ? 403 : 500).json({
        error:
          commit.status === 403
            ? 'Insufficient permission to issue certificate.'
            : 'Unable to issue certificate record. Please retry.',
      });
    } catch (err) {
      console.error('Certificate generation error:', err);
      res.status(500).json({ error: 'Certificate generation failed. Please try again.' });
    }
  }
);

// GET /api/v1/certificates/:certificateId
certificatesRouter.get(
  '/:certificateId',
  requireAuth,
  async (req: AuthedRequest, res: Response) => {
    try {
      const certificateId = String(req.params.certificateId || '').trim();
      if (!isSafeId(certificateId)) {
        res.status(400).json({ error: 'Invalid certificate ID format.' });
        return;
      }

      const user = req.authUser!;
      const admin = Boolean(req.isAdmin);
      const result = await getCertificateById(user.idToken, certificateId);
      if (result.status === 404) {
        res.status(404).json({ error: 'Certificate not found.' });
        return;
      }
      if (result.status === 403 || !result.certificate) {
        res.status(403).json({ error: 'You are not authorized to access this certificate.' });
        return;
      }
      if (!admin && result.certificate.donorId !== user.uid) {
        res.status(403).json({ error: 'You are not authorized to access this certificate.' });
        return;
      }
      res.json({ certificate: result.certificate });
    } catch (err) {
      console.error('Certificate lookup error:', err);
      res.status(500).json({ error: 'Failed to retrieve certificate details.' });
    }
  }
);

async function streamCertificatePdf(
  req: AuthedRequest,
  res: Response,
  disposition: 'inline' | 'attachment'
): Promise<void> {
  try {
    const certificateId = String(req.params.certificateId || '').trim();
    if (!isSafeId(certificateId)) {
      res.status(400).json({ error: 'Invalid certificate ID format.' });
      return;
    }

    const user = req.authUser!;
    const admin = Boolean(req.isAdmin);
    const result = await getCertificateById(user.idToken, certificateId);
    if (result.status === 404) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }
    if (result.status === 403 || !result.certificate) {
      res.status(403).json({ error: 'You are not authorized to access this certificate.' });
      return;
    }
    if (!admin && result.certificate.donorId !== user.uid) {
      res.status(403).json({ error: 'You are not authorized to access this certificate.' });
      return;
    }

    const pdfBuffer = await certificateStorage.getPdfBuffer(result.certificate);
    const safeFileName = `BlanketRun_Certificate_${result.certificate.certificateId.replace(
      /[^a-zA-Z0-9_-]/g,
      ''
    )}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeFileName}"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).send(pdfBuffer);
  } catch (err) {
    console.error('PDF generation failed:', err);
    res.status(500).json({ error: 'Failed to generate certificate PDF. Please try again.' });
  }
}

// GET /api/v1/certificates/:certificateId/preview
certificatesRouter.get(
  '/:certificateId/preview',
  requireAuth,
  async (req: AuthedRequest, res: Response) => {
    await streamCertificatePdf(req, res, 'inline');
  }
);

// GET /api/v1/certificates/:certificateId/download
certificatesRouter.get(
  '/:certificateId/download',
  requireAuth,
  async (req: AuthedRequest, res: Response) => {
    await streamCertificatePdf(req, res, 'attachment');
  }
);
