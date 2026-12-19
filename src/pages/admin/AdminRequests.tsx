import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import {
  approveShelterRequest,
  availableStock,
  cancelShelterRequest,
  rejectShelterRequest,
  startDistribution,
  subscribeInventory,
  subscribeRequests,
} from '../../services/blanketRunService';
import { formatDate, formatItemLabel, shortId } from '../../lib/format';
import { CANCELLATION_REASONS, REQUEST_REJECTION_REASONS } from '../../lib/validation';
import { StatusBadge } from '../../components/StatusBadge';
import { ActionModal } from '../../components/ActionModal';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { InventoryItem, ShelterRequest } from '../../types';

export function AdminRequests() {
  const { activeActor } = useAuth();
  const [requests, setRequests] = useState<ShelterRequest[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [detailTarget, setDetailTarget] = useState<ShelterRequest | null>(null);
  const [approveTarget, setApproveTarget] = useState<ShelterRequest | null>(null);
  const [approveMode, setApproveMode] = useState<'FULL' | 'PARTIAL'>('FULL');
  const [approveQty, setApproveQty] = useState('');
  const [approvalNotes, setApprovalNotes] = useState('');

  const [rejectTarget, setRejectTarget] = useState<ShelterRequest | null>(null);
  const [rejectReasonKey, setRejectReasonKey] = useState<string>(REQUEST_REJECTION_REASONS[0]);
  const [rejectExplanation, setRejectExplanation] = useState('');

  const [cancelTarget, setCancelTarget] = useState<ShelterRequest | null>(null);
  const [cancelReasonKey, setCancelReasonKey] = useState<string>(CANCELLATION_REASONS[0]);
  const [cancelNote, setCancelNote] = useState('');

  const [modalError, setModalError] = useState('');

  useEffect(() => {
    if (!activeActor) return;
    setLoading(true);
    setError('');
    const unsubReqs = subscribeRequests(
      activeActor,
      (data) => {
        setRequests(data);
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to load shelter requests.');
        setLoading(false);
      }
    );
    const unsubInv = subscribeInventory(setInventory, () => undefined);
    return () => {
      unsubReqs();
      unsubInv();
    };
  }, [activeActor, retryKey]);

  const load = () => setRetryKey((k) => k + 1);

  const getInv = (itemType: 'BLANKET' | 'JACKET') =>
    inventory.find((i) => i.itemType === itemType);

  const getAvail = (itemType: 'BLANKET' | 'JACKET') => availableStock(getInv(itemType));

  const filtered = requests.filter((r) => statusFilter === 'ALL' || r.status === statusFilter);

  const openApprove = (r: ShelterRequest, forceMode?: 'FULL' | 'PARTIAL') => {
    const avail = getAvail(r.itemType);
    const canFull = avail >= r.requestedQuantity;
    const mode = forceMode ? (forceMode === 'FULL' && !canFull ? 'PARTIAL' : forceMode) : canFull ? 'FULL' : 'PARTIAL';
    setModalError('');
    setApproveMode(mode);
    setApproveQty(String(mode === 'FULL' ? r.requestedQuantity : Math.max(1, Math.min(r.requestedQuantity, avail))));
    setApprovalNotes('');
    setApproveTarget(r);
  };

  const handleStartDistribution = async (r: ShelterRequest) => {
    if (!activeActor) return;
    setBusyId(r.requestId);
    try {
      const { distributionId } = await startDistribution(activeActor, r.requestId);
      toast.success(`Distribution #${shortId(distributionId)} started. Assign a volunteer in Distributions.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start distribution.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeActor || !approveTarget) return;
    const avail = getAvail(approveTarget.itemType);
    if (avail <= 0) {
      setModalError('Insufficient stock: no units currently available to reserve.');
      return;
    }
    const qty =
      approveMode === 'FULL'
        ? approveTarget.requestedQuantity
        : Math.floor(Number(approveQty));

    if (!Number.isFinite(qty) || qty <= 0) {
      setModalError('Approved quantity must be a positive whole number.');
      return;
    }
    if (qty > approveTarget.requestedQuantity) {
      setModalError(`Cannot exceed requested quantity (${approveTarget.requestedQuantity}).`);
      return;
    }
    if (qty > avail) {
      setModalError(`Insufficient stock: only ${avail} currently available.`);
      return;
    }

    setModalError('');
    setBusyId(approveTarget.requestId);
    try {
      await approveShelterRequest(activeActor, approveTarget.requestId, qty, approvalNotes);
      toast.success(
        qty === approveTarget.requestedQuantity
          ? `Approved full quantity (${qty}) and reserved stock. Click Start Distribution when ready.`
          : `Partially approved (${qty}/${approveTarget.requestedQuantity}) and reserved stock. Click Start Distribution when ready.`
      );
      setApproveTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Approval failed.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeActor || !rejectTarget) return;
    if (rejectExplanation.trim().length < 5) {
      setModalError('Please add a brief explanation for the shelter.');
      return;
    }
    const combined = `${rejectReasonKey}: ${rejectExplanation.trim()}`;
    setModalError('');
    setBusyId(rejectTarget.requestId);
    try {
      await rejectShelterRequest(activeActor, rejectTarget.requestId, combined);
      toast.success('Shelter request rejected.');
      setRejectTarget(null);
      setRejectExplanation('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Rejection failed.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeActor || !cancelTarget) return;
    setBusyId(cancelTarget.requestId);
    try {
      await cancelShelterRequest(activeActor, cancelTarget.requestId);
      toast.success(`Allocation cancelled and stock released (${cancelReasonKey}).`);
      setCancelTarget(null);
      setCancelNote('');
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
            Shelter Requests
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Approve full or partial quantities against real available stock. Reservations happen atomically.
          </p>
        </div>

        <div className="flex items-center gap-3 text-sm font-bold">
          <span className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3.5 py-2 text-[#1D4ED8] tabular-nums">
            Blankets Available: {getAvail('BLANKET')}
          </span>
          <span className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-3.5 py-2 text-[#15803D] tabular-nums">
            Jackets Available: {getAvail('JACKET')}
          </span>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {['ALL', 'PENDING', 'APPROVED', 'PARTIALLY_APPROVED', 'DELIVERY_ASSIGNED', 'IN_TRANSIT', 'AWAITING_CONFIRMATION', 'DISCREPANCY', 'COMPLETED'].map(
          (st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                statusFilter === st
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F1F5F9]'
              }`}
            >
              {st === 'ALL' ? 'All' : st.replace(/_/g, ' ')}
            </button>
          )
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No shelter requests"
          description="Shelter requirements submitted for winter aid will appear here."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold text-[#64748B]">
                  <th className="px-4 py-3">Shelter</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-right">Requested</th>
                  <th className="px-4 py-3 text-right">Approved</th>
                  <th className="px-4 py-3 text-right">Available</th>
                  <th className="px-4 py-3">Urgency</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {filtered.map((r) => {
                  const avail = getAvail(r.itemType);
                  return (
                    <tr key={r.requestId} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-[#0F172A]">{r.shelterName}</p>
                        <p className="font-mono text-[11px] font-medium text-[#64748B]">
                          #{shortId(r.requestId)} · {r.deliveryArea}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#334155]">
                        {formatItemLabel(r.itemType)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#0F172A]">
                        {r.requestedQuantity}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#1D4ED8]">
                        {r.approvedQuantity || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#15803D]">
                        {avail}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={r.urgency} />
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-[#64748B]">
                        {formatDate(r.createdAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(r)}
                            className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-bold text-[#334155] hover:bg-[#F1F5F9]"
                          >
                            View Details
                          </button>
                          {r.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === r.requestId}
                                onClick={() => openApprove(r, avail >= r.requestedQuantity ? 'FULL' : 'PARTIAL')}
                                className="rounded-lg bg-[#1D5BF5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === r.requestId}
                                onClick={() => openApprove(r, 'PARTIAL')}
                                className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1.5 text-xs font-bold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-50"
                              >
                                Partial
                              </button>
                              <button
                                type="button"
                                disabled={busyId === r.requestId}
                                onClick={() => {
                                  setModalError('');
                                  setRejectReasonKey(REQUEST_REJECTION_REASONS[0]);
                                  setRejectExplanation('');
                                  setRejectTarget(r);
                                }}
                                className="rounded-lg bg-[#FEE2E2] px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA] disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {['APPROVED', 'PARTIALLY_APPROVED'].includes(r.status) && !r.distributionId && (
                            <button
                              type="button"
                              disabled={busyId === r.requestId}
                              onClick={() => handleStartDistribution(r)}
                              className="rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
                            >
                              {busyId === r.requestId ? 'Starting...' : 'Start Distribution'}
                            </button>
                          )}
                          {r.distributionId && (
                            <Link
                              to="/admin/dashboard/distributions"
                              className="rounded-lg border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-1.5 text-xs font-bold text-[#15803D] hover:bg-[#DCFCE7]"
                            >
                              View Distribution
                            </Link>
                          )}
                          {['APPROVED', 'PARTIALLY_APPROVED', 'DELIVERY_ASSIGNED'].includes(
                            r.status
                          ) && (
                            <button
                              type="button"
                              disabled={busyId === r.requestId}
                              onClick={() => {
                                setCancelReasonKey(CANCELLATION_REASONS[0]);
                                setCancelNote('');
                                setCancelTarget(r);
                              }}
                              className="rounded-lg bg-[#F1F5F9] px-2.5 py-1.5 text-xs font-bold text-[#475569] hover:bg-[#E2E8F0]"
                            >
                              Release Stock
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Request Details Modal */}
      <ActionModal
        open={Boolean(detailTarget)}
        title={detailTarget ? `Request Details · ${detailTarget.shelterName}` : 'Request Details'}
        subtitle={detailTarget ? `ID: ${detailTarget.requestId}` : ''}
        onClose={() => setDetailTarget(null)}
        maxWidthClass="max-w-xl"
      >
        {detailTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-4 text-xs sm:grid-cols-3">
              <div>
                <p className="font-bold text-[#64748B]">Item</p>
                <p className="mt-0.5 font-extrabold text-[#0F172A]">{formatItemLabel(detailTarget.itemType)}</p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Requested / Approved</p>
                <p className="mt-0.5 font-extrabold tabular-nums text-[#0F172A]">
                  {detailTarget.requestedQuantity} / {detailTarget.approvedQuantity || 0}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Urgency</p>
                <div className="mt-0.5"><StatusBadge status={detailTarget.urgency} /></div>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <p className="font-bold text-[#64748B]">Delivery Address</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">{detailTarget.deliveryAddress}</p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Contact</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {detailTarget.contactPerson || 'Shelter Desk'} · {detailTarget.contactPhone || '—'}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Required By</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {detailTarget.requiredByDate || 'Flexible'}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Beneficiaries</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {detailTarget.beneficiaryCount || '—'} {detailTarget.beneficiaryCategory || ''}
                </p>
              </div>
            </div>
            {(detailTarget.reason || detailTarget.criticalExplanation || detailTarget.deliveryInstructions || detailTarget.notes) && (
              <div className="space-y-1.5 text-xs text-[#475569]">
                {detailTarget.reason && <p><span className="font-bold text-[#0F172A]">Reason:</span> {detailTarget.reason}</p>}
                {detailTarget.criticalExplanation && <p className="rounded-xl bg-[#FEF2F2] px-3 py-2 font-bold text-[#991B1B]">Critical: {detailTarget.criticalExplanation}</p>}
                {detailTarget.deliveryInstructions && <p><span className="font-bold text-[#0F172A]">Instructions:</span> {detailTarget.deliveryInstructions}</p>}
                {detailTarget.notes && <p><span className="font-bold text-[#0F172A]">Notes:</span> {detailTarget.notes}</p>}
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t border-[#F1F5F9] pt-3">
              {detailTarget.status === 'PENDING' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailTarget;
                      setDetailTarget(null);
                      openApprove(target, getAvail(target.itemType) >= target.requestedQuantity ? 'FULL' : 'PARTIAL');
                    }}
                    className="rounded-xl bg-[#1D5BF5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1D4ED8]"
                  >
                    Approve / Reserve Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailTarget;
                      setDetailTarget(null);
                      setModalError('');
                      setRejectReasonKey(REQUEST_REJECTION_REASONS[0]);
                      setRejectExplanation('');
                      setRejectTarget(target);
                    }}
                    className="rounded-xl bg-[#FEE2E2] px-4 py-2 text-xs font-bold text-[#B91C1C]"
                  >
                    Reject
                  </button>
                </>
              )}
              {['APPROVED', 'PARTIALLY_APPROVED'].includes(detailTarget.status) && !detailTarget.distributionId && (
                <button
                  type="button"
                  disabled={busyId === detailTarget.requestId}
                  onClick={() => {
                    const target = detailTarget;
                    setDetailTarget(null);
                    void handleStartDistribution(target);
                  }}
                  className="rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#15803D]"
                >
                  Start Distribution
                </button>
              )}
            </div>
          </div>
        )}
      </ActionModal>

      {/* Approve Shelter Request Modal */}
      <ActionModal
        open={Boolean(approveTarget)}
        title={approveTarget ? `Approve Request · ${approveTarget.shelterName}` : 'Approve Request'}
        subtitle={approveTarget ? `Request ID: ${approveTarget.requestId}` : ''}
        onClose={() => setApproveTarget(null)}
      >
        {approveTarget && (() => {
          const inv = getInv(approveTarget.itemType);
          const wh = inv?.warehouseQuantity ?? 0;
          const res = inv?.reservedQuantity ?? 0;
          const avail = availableStock(inv);
          const maxAllow = Math.min(approveTarget.requestedQuantity, avail);
          const canFull = avail >= approveTarget.requestedQuantity;
          const insufficient = avail <= 0;
          return (
            <form onSubmit={handleApproveSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-3.5 text-xs sm:grid-cols-4">
                <div>
                  <p className="font-bold text-[#64748B]">Requested</p>
                  <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#0F172A]">
                    {approveTarget.requestedQuantity}
                  </p>
                </div>
                <div>
                  <p className="font-bold text-[#64748B]">Warehouse Stock</p>
                  <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#0F172A]">
                    {wh}
                  </p>
                </div>
                <div>
                  <p className="font-bold text-[#64748B]">Already Reserved</p>
                  <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#1D4ED8]">
                    {res}
                  </p>
                </div>
                <div>
                  <p className="font-bold text-[#64748B]">Available Stock</p>
                  <p className={`mt-0.5 text-base font-extrabold tabular-nums ${insufficient ? 'text-[#DC2626]' : 'text-[#15803D]'}`}>
                    {avail}
                  </p>
                </div>
              </div>

              {insufficient && (
                <p className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-extrabold text-[#B91C1C]">
                  Insufficient Stock: No {formatItemLabel(approveTarget.itemType).toLowerCase()} units are currently available to reserve. Collect donations first or reject this request.
                </p>
              )}

              {approveTarget.criticalExplanation && (
                <p className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-bold text-[#991B1B]">
                  Critical note: {approveTarget.criticalExplanation}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={!canFull || insufficient}
                  onClick={() => {
                    setApproveMode('FULL');
                    setApproveQty(String(approveTarget.requestedQuantity));
                  }}
                  className={`rounded-xl border-2 px-3 py-2.5 text-xs font-extrabold transition-all disabled:opacity-40 ${
                    approveMode === 'FULL'
                      ? 'border-[#1D5BF5] bg-[#EFF6FF] text-[#1D5BF5]'
                      : 'border-[#E2E8F0] bg-white text-[#475569]'
                  }`}
                >
                  Full Approval ({approveTarget.requestedQuantity})
                </button>
                <button
                  type="button"
                  disabled={insufficient}
                  onClick={() => {
                    setApproveMode('PARTIAL');
                    setApproveQty(String(Math.max(1, maxAllow)));
                  }}
                  className={`rounded-xl border-2 px-3 py-2.5 text-xs font-extrabold transition-all disabled:opacity-40 ${
                    approveMode === 'PARTIAL'
                      ? 'border-[#1D5BF5] bg-[#EFF6FF] text-[#1D5BF5]'
                      : 'border-[#E2E8F0] bg-white text-[#475569]'
                  }`}
                >
                  Partial Approval
                </button>
              </div>

              {approveMode === 'PARTIAL' && !insufficient && (
                <div>
                  <label className="block text-xs font-bold text-[#0F172A]">
                    Quantity to Approve (max {maxAllow}) <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={maxAllow}
                    required
                    value={approveQty}
                    onChange={(e) => setApproveQty(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-bold tabular-nums focus:border-[#1D5BF5] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#0F172A]">
                  Approval Notes <span className="text-[#94A3B8]">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={approvalNotes}
                  onChange={(e) => setApprovalNotes(e.target.value)}
                  placeholder="Allocation note for shelter and dispatch team..."
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>

              <p className="text-[11px] font-medium text-[#64748B]">
                Reserving stock holds these units immediately without deducting physical warehouse stock. Click <strong>Start Distribution</strong> after approval to queue delivery.
              </p>

              {modalError && (
                <p className="rounded-xl bg-[#FEE2E2] px-3.5 py-2 text-xs font-bold text-[#B91C1C]">
                  {modalError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setApproveTarget(null)}
                  className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === approveTarget.requestId || insufficient}
                  className="rounded-xl bg-[#1D5BF5] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {busyId === approveTarget.requestId ? 'Reserving...' : 'Reserve & Approve'}
                </button>
              </div>
            </form>
          );
        })()}
      </ActionModal>

      {/* Reject Request Modal */}
      <ActionModal
        open={Boolean(rejectTarget)}
        title="Reject Shelter Request"
        subtitle={rejectTarget ? `${rejectTarget.shelterName} · ${rejectTarget.requestId}` : ''}
        onClose={() => setRejectTarget(null)}
      >
        {rejectTarget && (
          <form onSubmit={handleRejectSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Rejection Reason <span className="text-[#DC2626]">*</span>
              </label>
              <select
                value={rejectReasonKey}
                onChange={(e) => setRejectReasonKey(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              >
                {REQUEST_REJECTION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Explanation for Shelter <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={rejectExplanation}
                onChange={(e) => setRejectExplanation(e.target.value)}
                placeholder="Share reason and suggested next steps..."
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
                disabled={busyId === rejectTarget.requestId}
                className="rounded-xl bg-[#DC2626] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#B91C1C] disabled:opacity-60"
              >
                {busyId === rejectTarget.requestId ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </form>
        )}
      </ActionModal>

      {/* Release Stock / Cancel Modal */}
      <ActionModal
        open={Boolean(cancelTarget)}
        title="Release Reserved Stock"
        subtitle="Cancels this pre-dispatch allocation and returns stock to available inventory."
        onClose={() => setCancelTarget(null)}
      >
        {cancelTarget && (
          <form onSubmit={handleCancelSubmit} className="space-y-4">
            <div className="rounded-xl bg-[#F8FAFC] p-3.5 text-xs">
              <p className="font-bold text-[#64748B]">Allocation</p>
              <p className="mt-0.5 font-extrabold text-[#0F172A]">
                {cancelTarget.shelterName} · {cancelTarget.approvedQuantity}{' '}
                {formatItemLabel(cancelTarget.itemType, cancelTarget.approvedQuantity)}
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
                Notes <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={cancelNote}
                onChange={(e) => setCancelNote(e.target.value)}
                placeholder="Reason for releasing reserved units..."
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155]"
              >
                Keep Allocation
              </button>
              <button
                type="submit"
                disabled={busyId === cancelTarget.requestId}
                className="rounded-xl bg-[#DC2626] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#B91C1C] disabled:opacity-60"
              >
                {busyId === cancelTarget.requestId ? 'Releasing...' : 'Confirm Release'}
              </button>
            </div>
          </form>
        )}
      </ActionModal>
    </div>
  );
}
