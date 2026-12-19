import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { cancelShelterRequest, subscribeRequests } from '../../services/blanketRunService';
import { formatDate, formatItemLabel } from '../../lib/format';
import { MEDIA } from '../../lib/media';
import { MediaImage } from '../../components/MediaImage';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { ShelterRequest } from '../../types';

export function MyRequests() {
  const { activeActor } = useAuth();
  const [requests, setRequests] = useState<ShelterRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [cancelTarget, setCancelTarget] = useState<ShelterRequest | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!activeActor) return;
    setLoading(true);
    setError('');
    const unsub = subscribeRequests(
      activeActor,
      (data) => {
        setRequests(data);
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to load requests.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [activeActor, retryKey]);

  const load = () => setRetryKey((k) => k + 1);

  const handleCancel = async () => {
    if (!activeActor || !cancelTarget) return;
    setBusyId(cancelTarget.requestId);
    try {
      await cancelShelterRequest(activeActor, cancelTarget.requestId);
      toast.success('Request cancelled.');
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
            My Requests
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Monitor approval amounts, volunteer dispatch status, and received deliveries.
          </p>
        </div>
        <Link
          to="/dashboard/new-request"
          className="rounded-xl bg-[#1D5BF5] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1D4ED8]"
        >
          Request Items
        </Link>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : requests.length === 0 ? (
        <EmptyState
          title="No requests yet"
          description="Submit your first blanket or jacket request for review."
          action={
            <Link
              to="/dashboard/new-request"
              className="rounded-xl bg-[#1D5BF5] px-5 py-2.5 text-sm font-bold text-white"
            >
              Submit Request
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {requests.map((r) => (
            <div
              key={r.requestId}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm"
            >
              <div className="flex items-center gap-4">
                <MediaImage
                  src={
                    r.itemType === 'BLANKET'
                      ? MEDIA.foldedBlueBlanket
                      : MEDIA.winterPufferJacket
                  }
                  alt={formatItemLabel(r.itemType)}
                  className="h-16 w-16 rounded-2xl border border-[#E2E8F0] object-cover"
                />
                <div>
                  <h3 className="font-display text-xl font-extrabold text-[#0F172A]">
                    {r.requestedQuantity} {formatItemLabel(r.itemType, r.requestedQuantity)}
                  </h3>
                  <p className="text-xs font-medium text-[#64748B]">
                    {formatDate(r.createdAt)} · Approved: {r.approvedQuantity} · Received:{' '}
                    {r.receivedQuantity}
                  </p>
                  {r.assignedVolunteerName && (
                    <p className="mt-0.5 text-xs font-bold text-[#1D4ED8]">
                      Volunteer: {r.assignedVolunteerName}
                    </p>
                  )}
                  {r.rejectionReason && (
                    <p className="mt-1 text-xs font-bold text-[#B91C1C]">
                      Rejected: {r.rejectionReason}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <StatusBadge status={r.urgency} />
                <StatusBadge status={r.status} />
                {r.status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => setCancelTarget(r)}
                    className="rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569] hover:bg-[#F1F5F9]"
                  >
                    Cancel
                  </button>
                )}
                {r.status === 'AWAITING_CONFIRMATION' && (
                  <Link
                    to="/dashboard/received-items"
                    className="rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
                  >
                    Confirm Receipt
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Request"
        description="Cancel this pending shelter request?"
        confirmLabel="Cancel Request"
        variant="danger"
        loading={busyId === cancelTarget?.requestId}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => handleCancel()}
      />
    </div>
  );
}
