import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import {
  confirmDistributionReceipt,
  subscribeDistributions,
} from '../../services/blanketRunService';
import { formatDate, formatDateTime, formatItemLabel } from '../../lib/format';
import { MEDIA } from '../../lib/media';
import { RECEIVED_CONDITIONS } from '../../lib/validation';
import { MediaImage } from '../../components/MediaImage';
import { StatusBadge } from '../../components/StatusBadge';
import { ActionModal } from '../../components/ActionModal';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { Distribution } from '../../types';

export function ReceivedItems() {
  const { activeActor } = useAuth();
  const [distributions, setDistributions] = useState<Distribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Distribution | null>(null);

  // Modal fields
  const [receivedQty, setReceivedQty] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [receivedCondition, setReceivedCondition] = useState<string>(RECEIVED_CONDITIONS[1]);
  const [confirmationNotes, setConfirmationNotes] = useState('');
  const [discrepancyReason, setDiscrepancyReason] = useState('');
  const [confirmedBox, setConfirmedBox] = useState(false);
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    if (!activeActor) return;
    setLoading(true);
    setError('');
    const unsub = subscribeDistributions(
      activeActor,
      (data) => {
        setDistributions(data);
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to load deliveries.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [activeActor, retryKey]);

  const load = () => setRetryKey((k) => k + 1);

  const openConfirm = (dist: Distribution) => {
    setModalError('');
    setReceivedQty(String(dist.volunteerDeliveredQuantity || dist.dispatchedQuantity));
    setReceiverName(dist.receiverName || activeActor?.contactPerson || activeActor?.fullName || '');
    setReceivedCondition(RECEIVED_CONDITIONS[1]);
    setConfirmationNotes('');
    setDiscrepancyReason('');
    setConfirmedBox(false);
    setConfirmTarget(dist);
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeActor || !confirmTarget) return;
    const qty = Math.floor(Number(receivedQty));
    if (!Number.isFinite(qty) || qty < 0 || qty > confirmTarget.dispatchedQuantity) {
      setModalError(`Enter a number between 0 and ${confirmTarget.dispatchedQuantity}.`);
      return;
    }
    if (!receiverName.trim()) {
      setModalError('Please enter the receiver name.');
      return;
    }
    if (qty !== confirmTarget.dispatchedQuantity && !discrepancyReason.trim()) {
      setModalError('Please provide a discrepancy reason for the missing quantity.');
      return;
    }
    if (!confirmedBox) {
      setModalError('Please tick the confirmation checkbox before submitting.');
      return;
    }

    setModalError('');
    setBusyId(confirmTarget.distributionId);
    try {
      const outcome = await confirmDistributionReceipt(
        activeActor,
        confirmTarget.distributionId,
        qty,
        confirmationNotes,
        {
          receiverName,
          receivedCondition,
          discrepancyReason: qty !== confirmTarget.dispatchedQuantity ? discrepancyReason : '',
        }
      );
      if (outcome === 'COMPLETED') {
        toast.success(`All ${qty} items confirmed received!`);
      } else {
        toast.warning('Quantity mismatch flagged. Admin has been notified to resolve the difference.');
      }
      setConfirmTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not confirm receipt.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Received Items
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          Verify actual delivered quantities. If fewer items arrived than dispatched, flag a
          discrepancy so our coordinator can resolve the difference.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : distributions.length === 0 ? (
        <EmptyState
          title="No deliveries yet"
          description="Approved shelter shipments will appear here once allocated and dispatched."
        />
      ) : (
        <div className="space-y-4">
          {distributions.map((dist) => (
            <div
              key={dist.distributionId}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm"
            >
              <div className="flex items-center gap-4">
                <MediaImage
                  src={
                    dist.itemType === 'BLANKET'
                      ? MEDIA.foldedBlueBlanket
                      : MEDIA.winterPufferJacket
                  }
                  alt={formatItemLabel(dist.itemType)}
                  className="h-16 w-16 rounded-2xl border border-[#E2E8F0] object-cover"
                />
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase text-[#64748B]">
                    {dist.distributionId}
                  </p>
                  <h3 className="font-display text-xl font-extrabold text-[#0F172A]">
                    {dist.dispatchedQuantity || dist.allocatedQuantity}{' '}
                    {formatItemLabel(
                      dist.itemType,
                      dist.dispatchedQuantity || dist.allocatedQuantity
                    )}
                  </h3>
                  <p className="text-xs font-medium text-[#64748B]">
                    Approved: {dist.allocatedQuantity} · Dispatched: {dist.dispatchedQuantity}
                    {dist.volunteerDeliveredQuantity !== undefined
                      ? ` · Reported Delivered: ${dist.volunteerDeliveredQuantity}`
                      : ''}{' '}
                    · Received: {dist.receivedQuantity} ·{' '}
                    {formatDate(dist.deliveredAt || dist.updatedAt)}
                  </p>
                  {dist.deliveryNotes && (
                    <p className="mt-1 text-xs font-medium text-[#475569]">
                      Delivery note: {dist.deliveryNotes}
                    </p>
                  )}
                  {dist.discrepancyReason && (
                    <p className="mt-1 text-xs font-bold text-[#B45309]">
                      Discrepancy reason: {dist.discrepancyReason}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <StatusBadge status={dist.status} />
                {dist.status === 'AWAITING_CONFIRMATION' && (
                  <button
                    type="button"
                    onClick={() => openConfirm(dist)}
                    className="rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                  >
                    Confirm Receipt
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ActionModal
        open={Boolean(confirmTarget)}
        title="Confirm Delivery Receipt"
        subtitle={
          confirmTarget ? `Distribution ID: ${confirmTarget.distributionId}` : ''
        }
        onClose={() => setConfirmTarget(null)}
      >
        {confirmTarget && (
          <form onSubmit={handleConfirm} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-3.5 text-xs sm:grid-cols-3">
              <div>
                <p className="font-bold text-[#64748B]">Item Category</p>
                <p className="mt-0.5 font-extrabold text-[#0F172A]">
                  {formatItemLabel(confirmTarget.itemType)}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Approved Qty</p>
                <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#0F172A]">
                  {confirmTarget.allocatedQuantity}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Dispatched Qty</p>
                <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#C2410C]">
                  {confirmTarget.dispatchedQuantity}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Volunteer Reported</p>
                <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#1D4ED8]">
                  {confirmTarget.volunteerDeliveredQuantity ?? confirmTarget.dispatchedQuantity}
                </p>
              </div>
              <div className="col-span-2">
                <p className="font-bold text-[#64748B]">Delivery Date</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {confirmTarget.deliveredAt ? formatDateTime(confirmTarget.deliveredAt) : formatDate(confirmTarget.updatedAt)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[#0F172A]">
                  Actual Received Qty <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={confirmTarget.dispatchedQuantity}
                  required
                  value={receivedQty}
                  onChange={(e) => setReceivedQty(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-bold tabular-nums focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0F172A]">
                  Received Condition <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  value={receivedCondition}
                  onChange={(e) => setReceivedCondition(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                >
                  {RECEIVED_CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Receiver Name <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="text"
                required
                value={receiverName}
                onChange={(e) => setReceiverName(e.target.value)}
                placeholder="Name of shelter staff receiving items"
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            {Number(receivedQty) !== confirmTarget.dispatchedQuantity && (
              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5">
                <label className="block text-xs font-bold text-[#92400E]">
                  Discrepancy Reason <span className="text-[#DC2626]">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={discrepancyReason}
                  onChange={(e) => setDiscrepancyReason(e.target.value)}
                  placeholder="Describe missing or damaged units..."
                  className="mt-1 w-full rounded-xl border border-[#FCD34D] bg-white px-3 py-2 text-sm font-medium focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Confirmation Notes <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={confirmationNotes}
                onChange={(e) => setConfirmationNotes(e.target.value)}
                placeholder="Items inspected and stored safely..."
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#F8FAFC] p-3 text-xs font-bold text-[#334155]">
              <input
                type="checkbox"
                checked={confirmedBox}
                onChange={(e) => setConfirmedBox(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#16A34A]"
              />
              <span>
                I confirm the received count and item condition recorded above are accurate.
              </span>
            </label>

            {modalError && (
              <p className="rounded-xl bg-[#FEE2E2] px-3.5 py-2 text-xs font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === confirmTarget.distributionId}
                className="rounded-xl bg-[#16A34A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#15803D] disabled:opacity-60"
              >
                {busyId === confirmTarget.distributionId ? 'Confirming...' : 'Confirm Receipt'}
              </button>
            </div>
          </form>
        )}
      </ActionModal>
    </div>
  );
}
