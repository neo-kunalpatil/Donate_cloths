import { useEffect, useMemo, useState } from 'react';
import { Award, Download, Eye, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { cancelDonation, subscribeDonations } from '../../services/blanketRunService';
import {
  downloadCertificatePdf,
  generateCertificateForDonation,
  subscribeCertificates,
} from '../../services/certificateApi';
import { formatDate, formatItemLabel } from '../../lib/format';
import { MEDIA } from '../../lib/media';
import { MediaImage } from '../../components/MediaImage';
import { StatusBadge } from '../../components/StatusBadge';
import { DonationTimeline } from '../../components/DonationTimeline';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  CertificatePreviewModal,
  type CertificateViewData,
} from '../../components/CertificatePreviewModal';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { CertificateRecord, Donation } from '../../types';

export function MyDonations() {
  const { activeActor } = useAuth();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [cancelTarget, setCancelTarget] = useState<Donation | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [certBusyId, setCertBusyId] = useState<string | null>(null);
  const [previewCert, setPreviewCert] = useState<CertificateViewData | null>(null);

  useEffect(() => {
    if (!activeActor) return;
    setLoading(true);
    setError('');
    const unsubDon = subscribeDonations(
      activeActor,
      (data) => {
        setDonations(data);
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to load donations.');
        setLoading(false);
      }
    );
    const unsubCert = subscribeCertificates(activeActor, setCertificates, () => undefined);
    return () => {
      unsubDon();
      unsubCert();
    };
  }, [activeActor, retryKey]);

  const certByDonation = useMemo(() => {
    const map = new Map<string, CertificateRecord>();
    certificates.forEach((c) => {
      map.set(c.donationId, c);
    });
    return map;
  }, [certificates]);

  const handleGenerateCertificate = async (donationId: string) => {
    setCertBusyId(donationId);
    try {
      const { certificate, alreadyIssued } = await generateCertificateForDonation(donationId);
      setPreviewCert(certificate);
      toast.success(
        alreadyIssued
          ? 'Your appreciation certificate is ready.'
          : 'Certificate of Appreciation issued successfully!'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to generate certificate.');
    } finally {
      setCertBusyId(null);
    }
  };

  const handleDownloadCertificate = async (certificateId: string) => {
    setCertBusyId(certificateId);
    try {
      await downloadCertificatePdf(certificateId);
      toast.success('Certificate PDF downloaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to download certificate PDF.');
    } finally {
      setCertBusyId(null);
    }
  };

  const load = () => setRetryKey((k) => k + 1);

  const handleCancel = async () => {
    if (!activeActor || !cancelTarget) return;
    setBusyId(cancelTarget.donationId);
    try {
      await cancelDonation(activeActor, cancelTarget.donationId);
      toast.success('Donation cancelled.');
      setCancelTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
            My Donations
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Track every step from submission to verified warehouse receipt.
          </p>
        </div>
        <Link
          to="/dashboard/new-donation"
          className="rounded-xl bg-[#1D5BF5] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1D4ED8]"
        >
          Donate Items
        </Link>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : donations.length === 0 ? (
        <EmptyState
          title="No donations submitted yet"
          description="Share winter warmth by submitting blankets or jackets for pickup."
          action={
            <Link
              to="/dashboard/new-donation"
              className="rounded-xl bg-[#1D5BF5] px-5 py-2.5 text-sm font-bold text-white"
            >
              Submit First Donation
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {donations.map((d) => (
            <div
              key={d.donationId}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <MediaImage
                    src={
                      d.itemType === 'BLANKET'
                        ? MEDIA.foldedBlueBlanket
                        : MEDIA.winterPufferJacket
                    }
                    alt={formatItemLabel(d.itemType)}
                    className="h-16 w-16 rounded-2xl border border-[#E2E8F0] object-cover"
                  />
                  <div>
                    <h3 className="font-display text-xl font-extrabold text-[#0F172A]">
                      {d.submittedQuantity} {formatItemLabel(d.itemType, d.submittedQuantity)}
                    </h3>
                    <p className="text-xs font-medium text-[#64748B]">
                      {formatDate(d.createdAt)} · Condition: {d.condition} · {d.pickupArea}
                    </p>
                    {d.assignedVolunteerName && (
                      <p className="mt-0.5 text-xs font-bold text-[#1D4ED8]">
                        Volunteer: {d.assignedVolunteerName}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <StatusBadge status={d.status} />
                  {d.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(d)}
                      className="rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569] hover:bg-[#F1F5F9]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              {d.rejectionReason && (
                <p className="mt-3 rounded-lg bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#B91C1C]">
                  Rejected: {d.rejectionReason}
                </p>
              )}

              <div className="mt-4 border-t border-[#F1F5F9] pt-3">
                <DonationTimeline status={d.status} />
              </div>

              {/* Appreciation Certificate Section */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                {d.status === 'COLLECTED' && d.collectedQuantity > 0 ? (
                  (() => {
                    const cert = certByDonation.get(d.donationId);
                    if (cert) {
                      return (
                        <>
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F1D3A] text-[#D4B76A]">
                              <Award className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="text-xs font-extrabold text-[#15803D]">
                                Certificate Issued
                              </p>
                              <p className="text-[11px] font-medium text-[#64748B]">
                                For {cert.actualQuantity} {cert.donationCategory} · {cert.issuedDate}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewCert(cert)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View Certificate
                            </button>
                            <button
                              type="button"
                              disabled={certBusyId === cert.certificateId}
                              onClick={() => handleDownloadCertificate(cert.certificateId)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F1D3A] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#1C315E] disabled:opacity-60"
                            >
                              {certBusyId === cert.certificateId ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5" />
                              )}
                              Download Certificate
                            </button>
                          </div>
                        </>
                      );
                    }
                    return (
                      <>
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D5BF5]">
                            <Award className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-xs font-extrabold text-[#0F172A]">
                              Appreciation Certificate Ready
                            </p>
                            <p className="text-[11px] font-medium text-[#64748B]">
                              Generate your official certificate for {d.collectedQuantity}{' '}
                              {formatItemLabel(d.itemType, d.collectedQuantity).toLowerCase()}.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={certBusyId === d.donationId}
                          onClick={() => handleGenerateCertificate(d.donationId)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F1D3A] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#1C315E] disabled:opacity-60"
                        >
                          {certBusyId === d.donationId ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Award className="h-3.5 w-3.5" />
                          )}
                          Generate Certificate
                        </button>
                      </>
                    );
                  })()
                ) : (
                  <p className="text-xs font-medium text-[#64748B]">
                    Certificate will be available after your donation is successfully received.
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <CertificatePreviewModal
        open={Boolean(previewCert)}
        certificate={previewCert}
        onClose={() => setPreviewCert(null)}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Donation"
        description="Are you sure you want to cancel this pending donation?"
        confirmLabel="Cancel Donation"
        variant="danger"
        loading={busyId === cancelTarget?.donationId}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => handleCancel()}
      />
    </div>
  );
}
