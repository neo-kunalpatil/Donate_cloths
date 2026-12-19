import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import {
  approveDonation,
  cancelDonation,
  listDonations,
  rejectDonation,
} from '../../services/blanketRunService';
import { formatDate, formatItemLabel, shortId } from '../../lib/format';
import { MEDIA } from '../../lib/media';
import { CANCELLATION_REASONS, DONATION_REJECTION_REASONS } from '../../lib/validation';
import { MediaImage } from '../../components/MediaImage';
import { StatusBadge } from '../../components/StatusBadge';
import { ActionModal } from '../../components/ActionModal';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import { DonationTimeline } from '../../components/DonationTimeline';
import type { Donation } from '../../types';

const FILTERS = ['ALL', 'PENDING', 'APPROVED', 'PICKUP_ASSIGNED', 'PICKED_UP', 'COLLECTED', 'REJECTED', 'CANCELLED'];

export function AdminDonations() {
  const { activeActor } = useAuth();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Donation | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Donation | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Donation | null>(null);

  const [rejectReasonKey, setRejectReasonKey] = useState<string>(DONATION_REJECTION_REASONS[0]);
  const [rejectExplanation, setRejectExplanation] = useState('');
  const [cancelReasonKey, setCancelReasonKey] = useState<string>(CANCELLATION_REASONS[0]);
  const [cancelNote, setCancelNote] = useState('');
  const [modalError, setModalError] = useState('');

  const load = useCallback(async () => {
    if (!activeActor) return;
    try {
      setError('');
      setDonations(await listDonations(activeActor));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load donations.');
    } finally {
      setLoading(false);
    }
  }, [activeActor]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    return donations.filter((d) => {
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          d.donorName.toLowerCase().includes(q) ||
          d.donationId.toLowerCase().includes(q) ||
          d.pickupArea.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [donations, search, statusFilter]);

  const handleApprove = async (don: Donation) => {
    if (!activeActor) return;
    setBusyId(don.donationId);
    try {
      await approveDonation(activeActor, don.donationId);
      toast.success(`Approved ${don.donorName}'s donation and created pickup task.`);
      setSelected(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not approve donation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeActor || !rejectTarget) return;
    if (rejectExplanation.trim().length < 5) {
      setModalError('Please add a brief explanation for the donor.');
      return;
    }
    const combined = `${rejectReasonKey}: ${rejectExplanation.trim()}`;
    setModalError('');
    setBusyId(rejectTarget.donationId);
    try {
      await rejectDonation(activeActor, rejectTarget.donationId, combined);
      toast.success('Donation rejected.');
      setRejectTarget(null);
      setRejectExplanation('');
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not reject donation.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeActor || !cancelTarget) return;
    setBusyId(cancelTarget.donationId);
    try {
      await cancelDonation(activeActor, cancelTarget.donationId);
      toast.success(`Donation cancelled (${cancelReasonKey}).`);
      setCancelTarget(null);
      setCancelNote('');
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not cancel donation.';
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
          Donation Management
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          Review donor submissions, approve items for volunteer pickup, and track warehouse arrival.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by donor, area, or ID..."
            className="w-full rounded-xl border border-[#CBD5E1] py-2 pl-9 pr-3 text-sm font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm font-bold text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
        >
          {FILTERS.map((f) => (
            <option key={f} value={f}>
              {f === 'ALL' ? 'All Statuses' : f.replace('_', ' ')}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No donations found"
          description="Try clearing your filters or wait for donors to submit blankets and jackets."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold text-[#64748B]">
                  <th className="px-4 py-3">Donation</th>
                  <th className="px-4 py-3">Donor</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3">Condition</th>
                  <th className="px-4 py-3">Pickup Area</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {filtered.map((d) => (
                  <tr key={d.donationId} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <MediaImage
                          src={
                            d.itemType === 'BLANKET'
                              ? MEDIA.foldedBlueBlanket
                              : MEDIA.winterPufferJacket
                          }
                          alt={formatItemLabel(d.itemType)}
                          className="h-10 w-10 rounded-lg border border-[#E2E8F0] object-cover"
                        />
                        <div>
                          <p className="font-bold text-[#0F172A]">
                            {d.blanketType || d.jacketSize
                              ? `${formatItemLabel(d.itemType)} · ${d.blanketType || d.jacketSize}`
                              : formatItemLabel(d.itemType)}
                          </p>
                          <p className="font-mono text-[11px] font-medium text-[#64748B]">
                            #{shortId(d.donationId)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[#0F172A]">{d.donorName}</td>
                    <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#0F172A]">
                      {d.collectedQuantity > 0 && d.collectedQuantity !== d.submittedQuantity
                        ? `${d.collectedQuantity}/${d.submittedQuantity}`
                        : d.submittedQuantity}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={d.condition} />
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                      {d.pickupArea}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-[#64748B]">
                      {formatDate(d.createdAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelected(d)}
                          className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-bold text-[#334155] hover:bg-[#F1F5F9]"
                        >
                          Review
                        </button>
                        {d.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === d.donationId}
                              onClick={() => handleApprove(d)}
                              className="rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === d.donationId}
                              onClick={() => {
                                setModalError('');
                                setRejectReasonKey(DONATION_REJECTION_REASONS[0]);
                                setRejectExplanation('');
                                setRejectTarget(d);
                              }}
                              className="rounded-lg bg-[#FEE2E2] px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA] disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {['APPROVED', 'PICKUP_ASSIGNED'].includes(d.status) && (
                          <button
                            type="button"
                            disabled={busyId === d.donationId}
                            onClick={() => {
                              setModalError('');
                              setCancelReasonKey(CANCELLATION_REASONS[0]);
                              setCancelNote('');
                              setCancelTarget(d);
                            }}
                            className="rounded-lg bg-[#F1F5F9] px-2.5 py-1.5 text-xs font-bold text-[#475569] hover:bg-[#E2E8F0]"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detailed Donation Review Modal */}
      <ActionModal
        open={Boolean(selected)}
        title={selected ? `Donation Review · ${selected.donorName}` : 'Donation Details'}
        subtitle={selected ? `ID: ${selected.donationId}` : ''}
        onClose={() => setSelected(null)}
        maxWidthClass="max-w-xl"
      >
        {selected && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-4 text-xs sm:grid-cols-3">
              <div>
                <p className="font-bold text-[#64748B]">Item</p>
                <p className="mt-0.5 font-extrabold text-[#0F172A]">
                  {formatItemLabel(selected.itemType)}
                  {selected.blanketType ? ` (${selected.blanketType})` : ''}
                  {selected.jacketSize ? ` (${selected.jacketSize})` : ''}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Quantity</p>
                <p className="mt-0.5 font-extrabold tabular-nums text-[#0F172A]">
                  {selected.submittedQuantity}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Condition</p>
                <p className="mt-0.5 font-extrabold text-[#0F172A]">{selected.condition}</p>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <p className="font-bold text-[#64748B]">Pickup Address</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">{selected.pickupAddress}</p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Contact</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {selected.contactPersonName || selected.donorName} · {selected.contactPhone}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Preferred Slot</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {selected.preferredPickupDate || 'Flexible'} ·{' '}
                  {selected.preferredPickupTime || 'Anytime'}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Volunteer</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {selected.assignedVolunteerName || 'Unassigned'}
                </p>
              </div>
            </div>

            {(selected.notes || selected.pickupInstructions) && (
              <p className="text-xs font-medium text-[#475569]">
                <span className="font-bold text-[#0F172A]">Notes:</span>{' '}
                {[selected.notes, selected.pickupInstructions].filter(Boolean).join(' · ')}
              </p>
            )}

            {selected.rejectionReason && (
              <p className="rounded-xl bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-bold text-[#B91C1C]">
                Rejection reason: {selected.rejectionReason}
              </p>
            )}

            <div className="border-t border-[#F1F5F9] pt-4">
              <DonationTimeline status={selected.status} />
            </div>

            {selected.status === 'PENDING' && (
              <div className="flex justify-end gap-2.5 border-t border-[#F1F5F9] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    const target = selected;
                    setSelected(null);
                    setModalError('');
                    setRejectReasonKey(DONATION_REJECTION_REASONS[0]);
                    setRejectExplanation('');
                    setRejectTarget(target);
                  }}
                  className="rounded-xl bg-[#FEE2E2] px-4 py-2 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]"
                >
                  Reject
                </button>
                <button
                  type="button"
                  disabled={busyId === selected.donationId}
                  onClick={() => handleApprove(selected)}
                  className="rounded-xl bg-[#16A34A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#15803D]"
                >
                  Approve &amp; Queue Pickup
                </button>
              </div>
            )}
          </div>
        )}
      </ActionModal>

      {/* Reject Donation Modal */}
      <ActionModal
        open={Boolean(rejectTarget)}
        title="Reject Donation"
        subtitle={rejectTarget ? `${rejectTarget.donorName} · ${rejectTarget.donationId}` : ''}
        onClose={() => setRejectTarget(null)}
      >
        {rejectTarget && (
          <form onSubmit={handleReject} className="space-y-4">
            <div className="rounded-xl bg-[#F8FAFC] p-3.5 text-xs">
              <p className="font-bold text-[#64748B]">Donation Summary</p>
              <p className="mt-0.5 font-extrabold text-[#0F172A]">
                {rejectTarget.submittedQuantity}{' '}
                {formatItemLabel(rejectTarget.itemType, rejectTarget.submittedQuantity)} (
                {rejectTarget.condition})
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Rejection Reason <span className="text-[#DC2626]">*</span>
              </label>
              <select
                value={rejectReasonKey}
                onChange={(e) => setRejectReasonKey(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              >
                {DONATION_REJECTION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Explanation for Donor <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={rejectExplanation}
                onChange={(e) => setRejectExplanation(e.target.value)}
                placeholder="Share clear context so the donor understands why this submission was rejected..."
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            {modalError && (
              <p className="rounded-xl bg-[#FEE2E2] px-3.5 py-2 text-xs font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === rejectTarget.donationId}
                className="rounded-xl bg-[#DC2626] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#B91C1C] disabled:opacity-60"
              >
                {busyId === rejectTarget.donationId ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </form>
        )}
      </ActionModal>

      {/* Cancel Donation Modal */}
      <ActionModal
        open={Boolean(cancelTarget)}
        title="Cancel Donation"
        subtitle="Cancels the donation and any linked pre-pickup volunteer task."
        onClose={() => setCancelTarget(null)}
      >
        {cancelTarget && (
          <form onSubmit={handleCancel} className="space-y-4">
            <div className="rounded-xl bg-[#F8FAFC] p-3.5 text-xs">
              <p className="font-bold text-[#64748B]">Resource</p>
              <p className="mt-0.5 font-extrabold text-[#0F172A]">
                {cancelTarget.donorName} · {cancelTarget.submittedQuantity}{' '}
                {formatItemLabel(cancelTarget.itemType, cancelTarget.submittedQuantity)}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Cancellation Reason <span className="text-[#DC2626]">*</span>
              </label>
              <select
                value={cancelReasonKey}
                onChange={(e) => setCancelReasonKey(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              >
                {CANCELLATION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Additional Explanation <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={cancelNote}
                onChange={(e) => setCancelNote(e.target.value)}
                placeholder="Notes for internal audit..."
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155]"
              >
                Keep Donation
              </button>
              <button
                type="submit"
                disabled={busyId === cancelTarget.donationId}
                className="rounded-xl bg-[#DC2626] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#B91C1C] disabled:opacity-60"
              >
                {busyId === cancelTarget.donationId ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </form>
        )}
      </ActionModal>
    </div>
  );
}
