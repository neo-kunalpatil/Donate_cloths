import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { cancelDonation, listDonations } from '../../services/blanketRunService';
import { formatDate, formatItemLabel } from '../../lib/format';
import { MEDIA } from '../../lib/media';
import { MediaImage } from '../../components/MediaImage';
import { StatusBadge } from '../../components/StatusBadge';
import { DonationTimeline } from '../../components/DonationTimeline';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { Donation } from '../../types';

export function MyDonations() {
  const { activeActor } = useAuth();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelTarget, setCancelTarget] = useState<Donation | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeActor) return;
    try {
      setError('');
      setDonations(await listDonations(activeActor));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load donations.');
    } finally {
      setLoading(false);
    }
  }, [activeActor]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCancel = async () => {
    if (!activeActor || !cancelTarget) return;
    setBusyId(cancelTarget.donationId);
    try {
      await cancelDonation(activeActor, cancelTarget.donationId);
      toast.success('Donation cancelled.');
      setCancelTarget(null);
      await load();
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
            </div>
          ))}
        </div>
      )}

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
