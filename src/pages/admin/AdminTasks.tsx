import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import {
  assignTask,
  cancelTask,
  computeVolunteerDirectory,
  publishTaskToOpenPool,
  reopenFailedTask,
  subscribeAllTasks,
  subscribeVolunteers,
} from '../../services/blanketRunService';
import { formatDate, formatItemLabel, shortId } from '../../lib/format';
import { CANCELLATION_REASONS } from '../../lib/validation';
import { StatusBadge } from '../../components/StatusBadge';
import { ActionModal } from '../../components/ActionModal';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { UserProfile, VolunteerTask } from '../../types';

function formatTaskProgressLabel(task: VolunteerTask): string {
  if (task.issueCategory && task.issueReason) {
    return `${task.issueCategory}: ${task.issueReason}`;
  }
  if (task.issueReason) return task.issueReason;
  switch (task.status) {
    case 'IN_PROGRESS':
      return task.taskType === 'DELIVERY' ? 'In transit' : 'Pickup in progress';
    case 'PICKED_UP':
      return 'Collected — heading to warehouse';
    case 'DELIVERED':
      return 'Delivered — awaiting shelter';
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    case 'FAILED':
      return 'Failed';
    default:
      return '—';
  }
}

export function AdminTasks() {
  const { activeActor } = useAuth();
  const [tasks, setTasks] = useState<VolunteerTask[]>([]);
  const [volunteers, setVolunteers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [assignTarget, setAssignTarget] = useState<VolunteerTask | null>(null);
  const [assignVolId, setAssignVolId] = useState('');
  const [assignInstructions, setAssignInstructions] = useState('');

  const [cancelTarget, setCancelTarget] = useState<VolunteerTask | null>(null);
  const [cancelReasonKey, setCancelReasonKey] = useState<string>(CANCELLATION_REASONS[0]);
  const [cancelExplanation, setCancelExplanation] = useState('');
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    const unsubTasks = subscribeAllTasks(
      (data) => {
        setTasks(data);
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to load volunteer tasks.');
        setLoading(false);
      }
    );
    const unsubVols = subscribeVolunteers(setVolunteers, () => undefined);
    return () => {
      unsubTasks();
      unsubVols();
    };
  }, [retryKey]);

  const load = () => setRetryKey((k) => k + 1);

  const volunteerDirectory = useMemo(
    () => computeVolunteerDirectory(volunteers, tasks),
    [volunteers, tasks]
  );

  const eligibleVolunteers = useMemo(
    () => volunteerDirectory.filter((v) => v.status === 'Available'),
    [volunteerDirectory]
  );

  const openAssign = (task: VolunteerTask) => {
    setModalError('');
    setAssignVolId(task.volunteerId || eligibleVolunteers[0]?.profile.uid || '');
    setAssignInstructions(task.assignmentInstructions || '');
    setAssignTarget(task);
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeActor || !assignTarget) return;
    const vol = volunteers.find((v) => v.uid === assignVolId);
    if (!vol) {
      setModalError('Please select an available volunteer.');
      return;
    }
    setModalError('');
    setBusyId(assignTarget.taskId);
    try {
      await assignTask(
        activeActor,
        assignTarget.taskId,
        { uid: vol.uid, fullName: vol.fullName },
        assignInstructions
      );
      toast.success(`Assigned task to ${vol.fullName}.`);
      setAssignTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not assign task.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handlePublishOpen = async (task: VolunteerTask) => {
    if (!activeActor) return;
    setBusyId(task.taskId);
    try {
      await publishTaskToOpenPool(activeActor, task.taskId);
      toast.success('Task published for available volunteers to claim.');
      setAssignTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not publish task.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleReopen = async (task: VolunteerTask) => {
    if (!activeActor) return;
    setBusyId(task.taskId);
    try {
      await reopenFailedTask(activeActor, task.taskId);
      toast.success('Failed task reopened and returned to the open pool.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reopen task.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeActor || !cancelTarget) return;
    const combined = `${cancelReasonKey}${cancelExplanation.trim() ? `: ${cancelExplanation.trim()}` : ''}`;
    setBusyId(cancelTarget.taskId);
    try {
      await cancelTask(activeActor, cancelTarget.taskId, combined);
      toast.success('Task cancelled.');
      setCancelTarget(null);
      setCancelExplanation('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel task.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Volunteer Tasks
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Assign available pickup and delivery tasks, monitor live volunteer availability, and reopen failed tasks.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-1.5 text-[#15803D]">
            Available: {volunteerDirectory.filter((v) => v.status === 'Available').length}
          </span>
          <span className="rounded-xl border border-[#FED7AA] bg-[#FFF7ED] px-3 py-1.5 text-[#C2410C]">
            Busy/Assigned:{' '}
            {volunteerDirectory.filter((v) => v.status === 'Assigned' || v.status === 'Busy').length}
          </span>
          <span className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[#64748B]">
            Unavailable: {volunteerDirectory.filter((v) => v.status === 'Unavailable').length}
          </span>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title="No volunteer tasks yet"
          description="Approve a donation or start a shelter distribution to generate pickup and delivery tasks."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold text-[#64748B]">
                  <th className="px-4 py-3">Task</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3">Volunteer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {tasks.map((t) => {
                  const canAssign = ['AVAILABLE', 'ASSIGNED', 'ACCEPTED'].includes(t.status);
                  return (
                    <tr key={t.taskId} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-[#0F172A]">
                          {t.taskType === 'PICKUP' ? 'Pickup' : 'Delivery'} · {formatItemLabel(t.itemType)}
                        </p>
                        <p className="font-mono text-[11px] font-medium text-[#64748B]">
                          #{shortId(t.taskId)} · {t.counterpartyName}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                        {t.pickupArea} → {t.destinationArea}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#0F172A]">
                        {t.actualQuantity > 0
                          ? `${t.actualQuantity}/${t.assignedQuantity}`
                          : t.assignedQuantity}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#334155]">
                        {t.volunteerName || 'Unassigned'}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-[#64748B]">
                        {formatDate(t.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {canAssign ? (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={busyId === t.taskId}
                              onClick={() => openAssign(t)}
                              className="rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#6D28D9] disabled:opacity-50"
                            >
                              {t.volunteerId ? 'Reassign' : 'Assign'}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === t.taskId}
                              onClick={() => {
                                setCancelReasonKey(CANCELLATION_REASONS[0]);
                                setCancelExplanation('');
                                setCancelTarget(t);
                              }}
                              className="rounded-lg bg-[#F1F5F9] px-2.5 py-1.5 text-xs font-bold text-[#475569] hover:bg-[#E2E8F0]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : t.status === 'FAILED' ? (
                          <div className="flex flex-col items-end gap-1">
                            <button
                              type="button"
                              disabled={busyId === t.taskId}
                              onClick={() => handleReopen(t)}
                              className="rounded-lg bg-[#1D5BF5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                            >
                              Reopen Task
                            </button>
                            <span className="max-w-[200px] truncate text-[11px] font-medium text-[#B91C1C]">
                              {formatTaskProgressLabel(t)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-[#64748B]">
                            {formatTaskProgressLabel(t)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Assign / Reassign Task Modal */}
      <ActionModal
        open={Boolean(assignTarget)}
        title={assignTarget?.volunteerId ? 'Reassign Volunteer Task' : 'Assign Volunteer Task'}
        subtitle={assignTarget ? `${assignTarget.taskType} · ${assignTarget.taskId}` : ''}
        onClose={() => setAssignTarget(null)}
      >
        {assignTarget && (
          <form onSubmit={handleAssignSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-3.5 text-xs">
              <div>
                <p className="font-bold text-[#64748B]">Item &amp; Quantity</p>
                <p className="mt-0.5 font-extrabold text-[#0F172A]">
                  {assignTarget.assignedQuantity}{' '}
                  {formatItemLabel(assignTarget.itemType, assignTarget.assignedQuantity)}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Counterparty</p>
                <p className="mt-0.5 font-extrabold text-[#0F172A]">
                  {assignTarget.counterpartyName}
                </p>
              </div>
              <div className="col-span-2">
                <p className="font-bold text-[#64748B]">Route</p>
                <p className="mt-0.5 font-semibold text-[#0F172A]">
                  {assignTarget.pickupArea} → {assignTarget.destinationArea}
                </p>
              </div>
            </div>

            {eligibleVolunteers.length === 0 && (
              <p className="rounded-xl border border-[#FED7AA] bg-[#FFF7ED] px-3.5 py-2.5 text-xs font-bold text-[#9A3412]">
                No volunteers are currently Available. Publish this task to the open pool so the next free volunteer can claim it.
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
                Assignment Instructions <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <textarea
                rows={3}
                maxLength={300}
                value={assignInstructions}
                onChange={(e) => setAssignInstructions(e.target.value)}
                placeholder="Priority notes, contact window, vehicle reminders..."
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            {modalError && (
              <p className="rounded-xl bg-[#FEE2E2] px-3.5 py-2 text-xs font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={busyId === assignTarget.taskId}
                onClick={() => handlePublishOpen(assignTarget)}
                className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 text-xs font-bold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-50"
              >
                Publish to Open Pool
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
                  disabled={busyId === assignTarget.taskId || !assignVolId}
                  className="rounded-xl bg-[#7C3AED] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#6D28D9] disabled:opacity-60"
                >
                  {busyId === assignTarget.taskId ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </div>
          </form>
        )}
      </ActionModal>

      {/* Cancel Task Modal */}
      <ActionModal
        open={Boolean(cancelTarget)}
        title="Cancel Task"
        subtitle="Cancels this pre-pickup/pre-dispatch task so volunteers can no longer claim it."
        onClose={() => setCancelTarget(null)}
      >
        {cancelTarget && (
          <form onSubmit={handleCancelSubmit} className="space-y-4">
            <div className="rounded-xl bg-[#F8FAFC] p-3.5 text-xs">
              <p className="font-bold text-[#64748B]">Task</p>
              <p className="mt-0.5 font-extrabold text-[#0F172A]">
                {cancelTarget.taskType} · {cancelTarget.assignedQuantity}{' '}
                {formatItemLabel(cancelTarget.itemType, cancelTarget.assignedQuantity)} ·{' '}
                {cancelTarget.counterpartyName}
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
                Explanation <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={cancelExplanation}
                onChange={(e) => setCancelExplanation(e.target.value)}
                placeholder="Additional details..."
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155]"
              >
                Keep Task
              </button>
              <button
                type="submit"
                disabled={busyId === cancelTarget.taskId}
                className="rounded-xl bg-[#DC2626] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#B91C1C] disabled:opacity-60"
              >
                {busyId === cancelTarget.taskId ? 'Cancelling...' : 'Cancel Task'}
              </button>
            </div>
          </form>
        )}
      </ActionModal>
    </div>
  );
}
