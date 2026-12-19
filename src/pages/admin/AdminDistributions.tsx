import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import {
  assignTask,
  cancelDistribution,
  computeVolunteerDirectory,
  publishTaskToOpenPool,
  resolveDiscrepancy,
  subscribeAllTasks,
  subscribeDistributions,
  subscribeVolunteers,
} from '../../services/blanketRunService';
import { formatDate, formatDateTime, formatItemLabel, shortId } from '../../lib/format';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ActionModal } from '../../components/ActionModal';
import { DistributionTimeline } from '../../components/DistributionTimeline';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { Distribution, UserProfile, VolunteerTask } from '../../types';

const PRE_DISPATCH_STATUSES = [
  'AWAITING_VOLUNTEER_ASSIGNMENT',
  'ALLOCATED',
  'VOLUNTEER_ASSIGNED',
  'ACCEPTED',
];

export function AdminDistributions() {
  const { activeActor } = useAuth();
  const [distributions, setDistributions] = useState<Distribution[]>([]);
  const [volunteers, setVolunteers] = useState<UserProfile[]>([]);
  const [tasks, setTasks] = useState<VolunteerTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [detailTarget, setDetailTarget] = useState<Distribution | null>(null);
  const [assignTarget, setAssignTarget] = useState<Distribution | null>(null);
  const [assignVolId, setAssignVolId] = useState('');
  const [assignInstructions, setAssignInstructions] = useState('');
  const [assignError, setAssignError] = useState('');

  const [cancelTarget, setCancelTarget] = useState<Distribution | null>(null);
  const [resolveTarget, setResolveTarget] = useState<Distribution | null>(null);

  useEffect(() => {
    if (!activeActor) return;
    setLoading(true);
    setError('');
    const unsubDist = subscribeDistributions(
      activeActor,
      (data) => {
        setDistributions(data);
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to load distributions.');
        setLoading(false);
      }
    );
    const unsubVol = subscribeVolunteers(setVolunteers, () => undefined);
    const unsubTasks = subscribeAllTasks(setTasks, () => undefined);
    return () => {
      unsubDist();
      unsubVol();
      unsubTasks();
    };
  }, [activeActor, retryKey]);

  const load = () => setRetryKey((k) => k + 1);

  const volunteerDirectory = useMemo(
    () => computeVolunteerDirectory(volunteers, tasks),
    [volunteers, tasks]
  );

  const eligibleVolunteers = useMemo(
    () => volunteerDirectory.filter((v) => v.status === 'Available'),
    [volunteerDirectory]
  );

  const openAssign = (dist: Distribution) => {
    setAssignError('');
    setAssignVolId(dist.volunteerId || eligibleVolunteers[0]?.profile.uid || '');
    setAssignInstructions(dist.deliveryInstructions || '');
    setAssignTarget(dist);
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeActor || !assignTarget) return;
    const vol = volunteers.find((v) => v.uid === assignVolId);
    if (!vol) {
      setAssignError('Please select an available volunteer.');
      return;
    }
    setAssignError('');
    setBusyId(assignTarget.distributionId);
    try {
      await assignTask(
        activeActor,
        assignTarget.volunteerTaskId,
        { uid: vol.uid, fullName: vol.fullName },
        assignInstructions
      );
      toast.success(`Assigned delivery to ${vol.fullName}.`);
      setAssignTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not assign volunteer.';
      setAssignError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handlePublishOpen = async (dist: Distribution) => {
    if (!activeActor) return;
    setBusyId(dist.distributionId);
    try {
      await publishTaskToOpenPool(activeActor, dist.volunteerTaskId);
      toast.success('Delivery task published for available volunteers to claim.');
      setAssignTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not publish task.';
      setAssignError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelConfirm = async (reason: string) => {
    if (!activeActor || !cancelTarget) return;
    setBusyId(cancelTarget.distributionId);
    try {
      await cancelDistribution(activeActor, cancelTarget.distributionId, reason);
      toast.success('Distribution cancelled and reserved stock released.');
      setCancelTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel distribution.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (returnedQty: number, lostQty: number, note: string) => {
    if (!activeActor || !resolveTarget) return;
    setBusyId(resolveTarget.distributionId);
    try {
      await resolveDiscrepancy(
        activeActor,
        resolveTarget.distributionId,
        returnedQty,
        lostQty,
        note
      );
      toast.success('Discrepancy resolved and inventory updated.');
      setResolveTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not resolve discrepancy.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Distributions
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          Track every shelter shipment from approval to confirmed delivery, assign volunteers, and resolve mismatches.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : distributions.length === 0 ? (
        <EmptyState
          title="No distributions yet"
          description="Approve a shelter request and click Start Distribution to create a tracked shipment."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1020px] text-left">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold text-[#64748B]">
                  <th className="px-4 py-3">Distribution ID</th>
                  <th className="px-4 py-3">Shelter</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-right">Approved</th>
                  <th className="px-4 py-3 text-right">Dispatched</th>
                  <th className="px-4 py-3 text-right">Received</th>
                  <th className="px-4 py-3">Volunteer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {distributions.map((dist) => {
                  const needsAssign = ['AWAITING_VOLUNTEER_ASSIGNMENT', 'ALLOCATED'].includes(
                    dist.status
                  );
                  const canReassign = ['VOLUNTEER_ASSIGNED', 'ACCEPTED'].includes(dist.status);
                  const canCancel = PRE_DISPATCH_STATUSES.includes(dist.status);

                  return (
                    <tr key={dist.distributionId} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3.5 font-mono text-xs font-bold text-[#0F172A]">
                        #{shortId(dist.distributionId)}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-[#0F172A]">{dist.shelterName}</td>
                      <td className="px-4 py-3.5 font-semibold text-[#334155]">
                        {formatItemLabel(dist.itemType)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#0F172A]">
                        {dist.allocatedQuantity}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#C2410C]">
                        {dist.dispatchedQuantity}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#15803D]">
                        {dist.receivedQuantity}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                        {dist.volunteerName || 'Unassigned'}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={dist.status} />
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-[#64748B]">
                        {formatDate(dist.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(dist)}
                            className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-bold text-[#334155] hover:bg-[#F1F5F9]"
                          >
                            Track
                          </button>
                          {(needsAssign || canReassign) && (
                            <button
                              type="button"
                              disabled={busyId === dist.distributionId}
                              onClick={() => openAssign(dist)}
                              className="rounded-lg bg-[#7C3AED] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#6D28D9] disabled:opacity-50"
                            >
                              {needsAssign ? 'Assign Volunteer' : 'Reassign'}
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              disabled={busyId === dist.distributionId}
                              onClick={() => setCancelTarget(dist)}
                              className="rounded-lg bg-[#F1F5F9] px-2.5 py-1.5 text-xs font-bold text-[#475569] hover:bg-[#E2E8F0] disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          )}
                          {dist.status === 'DISCREPANCY' && (
                            <button
                              type="button"
                              onClick={() => setResolveTarget(dist)}
                              className="rounded-lg bg-[#DC2626] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#B91C1C]"
                            >
                              Resolve ({dist.dispatchedQuantity - dist.receivedQuantity})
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

      {/* Distribution Details & 9-Step Progress Modal */}
      <ActionModal
        open={Boolean(detailTarget)}
        title={detailTarget ? `Distribution · ${detailTarget.shelterName}` : 'Distribution Details'}
        subtitle={detailTarget ? `ID: ${detailTarget.distributionId}` : ''}
        onClose={() => setDetailTarget(null)}
        maxWidthClass="max-w-2xl"
      >
        {detailTarget && (
          <div className="space-y-4">
            <DistributionTimeline status={detailTarget.status} />

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-4 text-xs sm:grid-cols-4">
              <div>
                <p className="font-bold text-[#64748B]">Item</p>
                <p className="mt-0.5 font-extrabold text-[#0F172A]">
                  {formatItemLabel(detailTarget.itemType)}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Approved</p>
                <p className="mt-0.5 font-extrabold tabular-nums text-[#0F172A]">
                  {detailTarget.allocatedQuantity}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Dispatched</p>
                <p className="mt-0.5 font-extrabold tabular-nums text-[#C2410C]">
                  {detailTarget.dispatchedQuantity}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Received</p>
                <p className="mt-0.5 font-extrabold tabular-nums text-[#15803D]">
                  {detailTarget.receivedQuantity}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Volunteer Reported</p>
                <p className="mt-0.5 font-extrabold tabular-nums text-[#0F172A]">
                  {detailTarget.volunteerDeliveredQuantity ?? '—'}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Volunteer</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {detailTarget.volunteerName || 'Unassigned'}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Delivered At</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {detailTarget.deliveredAt ? formatDateTime(detailTarget.deliveredAt) : '—'}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Receiver</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {detailTarget.receiverName || '—'}
                </p>
              </div>
              {detailTarget.deliveryAddress && (
                <div className="col-span-2 sm:col-span-4">
                  <p className="font-bold text-[#64748B]">Delivery Address</p>
                  <p className="mt-0.5 font-semibold text-[#0F172A]">
                    {detailTarget.deliveryAddress}
                  </p>
                </div>
              )}
            </div>

            {(detailTarget.deliveryInstructions ||
              detailTarget.deliveryNotes ||
              detailTarget.confirmationNotes ||
              detailTarget.discrepancyReason) && (
              <div className="space-y-1.5 text-xs text-[#475569]">
                {detailTarget.deliveryInstructions && (
                  <p>
                    <span className="font-bold text-[#0F172A]">Instructions:</span>{' '}
                    {detailTarget.deliveryInstructions}
                  </p>
                )}
                {detailTarget.deliveryNotes && (
                  <p>
                    <span className="font-bold text-[#0F172A]">Volunteer Notes:</span>{' '}
                    {detailTarget.deliveryNotes}
                  </p>
                )}
                {detailTarget.confirmationNotes && (
                  <p>
                    <span className="font-bold text-[#0F172A]">Confirmation Notes:</span>{' '}
                    {detailTarget.confirmationNotes}
                  </p>
                )}
                {detailTarget.discrepancyReason && (
                  <p className="rounded-xl bg-[#FEF2F2] px-3 py-2 font-bold text-[#B91C1C]">
                    Discrepancy Reason: {detailTarget.discrepancyReason}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </ActionModal>

      {/* Assign / Reassign Volunteer Modal */}
      <ActionModal
        open={Boolean(assignTarget)}
        title={
          assignTarget?.volunteerId
            ? `Reassign Volunteer · ${assignTarget.shelterName}`
            : `Assign Volunteer · ${assignTarget?.shelterName || ''}`
        }
        subtitle={assignTarget ? `Distribution ID: ${assignTarget.distributionId}` : ''}
        onClose={() => setAssignTarget(null)}
      >
        {assignTarget && (
          <form onSubmit={handleAssignSubmit} className="space-y-4">
            <div className="rounded-xl bg-[#F8FAFC] p-3.5 text-xs">
              <p className="font-bold text-[#64748B]">Shipment</p>
              <p className="mt-0.5 font-extrabold text-[#0F172A]">
                {assignTarget.allocatedQuantity}{' '}
                {formatItemLabel(assignTarget.itemType, assignTarget.allocatedQuantity)} →{' '}
                {assignTarget.shelterName}
              </p>
              {assignTarget.deliveryAddress && (
                <p className="mt-1 text-[#475569]">{assignTarget.deliveryAddress}</p>
              )}
            </div>

            {eligibleVolunteers.length === 0 && (
              <p className="rounded-xl border border-[#FED7AA] bg-[#FFF7ED] px-3.5 py-2.5 text-xs font-bold text-[#9A3412]">
                No volunteers are currently Available. Publish this delivery to the open pool so the next free volunteer can claim it.
              </p>
            )}

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Select Volunteer <span className="text-[#DC2626]">*</span>
              </label>
              <select
                value={assignVolId}
                onChange={(e) => setAssignVolId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              >
                <option value="">Choose available volunteer...</option>
                {volunteerDirectory.map((v) => {
                  const isCurrent = v.profile.uid === assignTarget.volunteerId;
                  const disabled = v.status !== 'Available' && !isCurrent;
                  return (
                    <option key={v.profile.uid} value={v.profile.uid} disabled={disabled}>
                      {v.profile.fullName} · {v.status}
                      {v.serviceArea ? ` · ${v.serviceArea}` : ''} · {v.completedTaskCount} completed
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Delivery Instructions <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <textarea
                rows={3}
                maxLength={300}
                value={assignInstructions}
                onChange={(e) => setAssignInstructions(e.target.value)}
                placeholder="Gate number, preferred drop-off hours, authorized receiver..."
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            {assignError && (
              <p className="rounded-xl bg-[#FEE2E2] px-3.5 py-2 text-xs font-bold text-[#B91C1C]">
                {assignError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={busyId === assignTarget.distributionId}
                onClick={() => handlePublishOpen(assignTarget)}
                className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 text-xs font-bold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-50"
              >
                Publish for Volunteers to Claim
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAssignTarget(null)}
                  className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === assignTarget.distributionId || !assignVolId}
                  className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#6D28D9] disabled:opacity-50"
                >
                  {busyId === assignTarget.distributionId ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </div>
          </form>
        )}
      </ActionModal>

      {cancelTarget && (
        <ConfirmDialog
          open
          title={`Cancel Distribution · ${cancelTarget.shelterName}`}
          description="Cancels this pre-dispatch distribution, cancels its delivery task, and releases the reserved stock back to available inventory."
          confirmLabel="Cancel & Release Stock"
          loading={busyId === cancelTarget.distributionId}
          reasonLabel="Cancellation Reason"
          reasonPlaceholder="Explain why this distribution is being cancelled..."
          onCancel={() => setCancelTarget(null)}
          onConfirm={({ reason }) => handleCancelConfirm(reason)}
        />
      )}

      {resolveTarget && (
        <ConfirmDialog
          open
          title={`Resolve Delivery Discrepancy · ${resolveTarget.shelterName}`}
          description={`Dispatched ${resolveTarget.dispatchedQuantity}, received ${resolveTarget.receivedQuantity}. Account for all ${
            resolveTarget.dispatchedQuantity - resolveTarget.receivedQuantity
          } missing items below.${
            resolveTarget.discrepancyReason ? ` Shelter note: "${resolveTarget.discrepancyReason}".` : ''
          }`}
          confirmLabel="Resolve & Finalize"
          loading={busyId === resolveTarget.distributionId}
          numberField={{
            label: 'Returned to Warehouse',
            defaultValue: resolveTarget.dispatchedQuantity - resolveTarget.receivedQuantity,
            min: 0,
            max: resolveTarget.dispatchedQuantity - resolveTarget.receivedQuantity,
            helperText: 'Returned + Lost must equal the exact missing count.',
          }}
          secondaryNumberField={{
            label: 'Confirmed Lost / Damaged',
            defaultValue: 0,
            min: 0,
            max: resolveTarget.dispatchedQuantity - resolveTarget.receivedQuantity,
          }}
          reasonLabel="Resolution Notes"
          reasonPlaceholder="Explain return inspection or loss verification..."
          onCancel={() => setResolveTarget(null)}
          onConfirm={({ value, secondaryValue, reason }) =>
            handleResolve(value, secondaryValue, reason)
          }
        />
      )}
    </div>
  );
}
