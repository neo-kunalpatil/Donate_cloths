import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Info, MapPin, Phone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  acceptTask,
  confirmPickup,
  confirmWarehouseHandover,
  markDelivered,
  reportTaskIssue,
  startTask,
  subscribeMyTasks,
} from '../../services/blanketRunService';
import { formatItemLabel } from '../../lib/format';
import { MEDIA } from '../../lib/media';
import { COLLECTION_CONDITIONS, ISSUE_CATEGORIES } from '../../lib/validation';
import { MediaImage } from '../../components/MediaImage';
import { StatusBadge } from '../../components/StatusBadge';
import { ActionModal } from '../../components/ActionModal';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { VolunteerTask } from '../../types';

export function MyTasks() {
  const { activeActor } = useAuth();
  const [tasks, setTasks] = useState<VolunteerTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [pickupDialog, setPickupDialog] = useState<VolunteerTask | null>(null);
  const [warehouseDialog, setWarehouseDialog] = useState<VolunteerTask | null>(null);
  const [deliverDialog, setDeliverDialog] = useState<VolunteerTask | null>(null);
  const [issueDialog, setIssueDialog] = useState<VolunteerTask | null>(null);

  // Modal form states
  const [pickupQty, setPickupQty] = useState('');
  const [pickupCondition, setPickupCondition] = useState<string>(COLLECTION_CONDITIONS[1]);
  const [pickupNotes, setPickupNotes] = useState('');
  const [pickupDiffReason, setPickupDiffReason] = useState('');
  const [pickupConfirm, setPickupConfirm] = useState(false);

  const [handoverQty, setHandoverQty] = useState('');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [handoverConfirm, setHandoverConfirm] = useState(false);

  const [deliveredQty, setDeliveredQty] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [deliveryDiffReason, setDeliveryDiffReason] = useState('');
  const [deliveryConfirm, setDeliveryConfirm] = useState(false);

  const [issueCategory, setIssueCategory] = useState<string>(ISSUE_CATEGORIES[0]);
  const [issueReason, setIssueReason] = useState('');

  const [modalError, setModalError] = useState('');

  useEffect(() => {
    if (!activeActor) return;
    setLoading(true);
    setError('');
    const unsub = subscribeMyTasks(
      activeActor.uid,
      (all) => {
        setTasks(
          all.filter(
            (t) => !['COMPLETED', 'CANCELLED', 'FAILED', 'DELIVERED'].includes(t.status)
          )
        );
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to load your tasks.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [activeActor, retryKey]);

  const load = () => setRetryKey((k) => k + 1);

  const runAction = async (
    taskId: string,
    fn: () => Promise<void>,
    okMsg: string,
    onDone?: () => void
  ) => {
    setBusyId(taskId);
    try {
      await fn();
      toast.success(okMsg);
      onDone?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed.';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const openPickup = (t: VolunteerTask) => {
    setModalError('');
    setPickupQty(String(t.assignedQuantity));
    setPickupCondition(COLLECTION_CONDITIONS[1]);
    setPickupNotes('');
    setPickupDiffReason('');
    setPickupConfirm(false);
    setPickupDialog(t);
  };

  const openWarehouse = (t: VolunteerTask) => {
    setModalError('');
    setHandoverQty(String(t.actualQuantity || t.assignedQuantity));
    setHandoverNotes('');
    setHandoverConfirm(false);
    setWarehouseDialog(t);
  };

  const openDeliver = (t: VolunteerTask) => {
    setModalError('');
    setDeliveredQty(String(t.assignedQuantity));
    setReceiverName('');
    setDeliveryNotes('');
    setDeliveryDiffReason('');
    setDeliveryConfirm(false);
    setDeliverDialog(t);
  };

  const openIssue = (t: VolunteerTask) => {
    setModalError('');
    setIssueCategory(ISSUE_CATEGORIES[0]);
    setIssueReason('');
    setIssueDialog(t);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
            My Active Tasks
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Accept assigned runs, dispatch reserved shelter supplies, and confirm actual quantities.
          </p>
        </div>
        <Link
          to="/dashboard/available-tasks"
          className="rounded-xl bg-[#1D5BF5] px-4 py-2 text-sm font-bold text-white hover:bg-[#1D4ED8]"
        >
          Browse Open Tasks
        </Link>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title="No active tasks assigned"
          description="Claim a pickup or delivery run from Available Tasks to get started."
          action={
            <Link
              to="/dashboard/available-tasks"
              className="rounded-xl bg-[#1D5BF5] px-5 py-2.5 text-sm font-bold text-white"
            >
              View Available Tasks
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {tasks.map((t) => (
            <div
              key={t.taskId}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm md:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <MediaImage
                    src={
                      t.itemType === 'BLANKET'
                        ? MEDIA.foldedBlueBlanket
                        : MEDIA.winterPufferJacket
                    }
                    alt={formatItemLabel(t.itemType)}
                    className="h-16 w-16 rounded-2xl border border-[#E2E8F0] object-cover"
                  />
                  <div>
                    <p className="font-mono text-[11px] font-bold uppercase text-[#64748B]">
                      Task ID: {t.taskId}
                      {t.distributionId ? ` · Distribution ID: ${t.distributionId}` : ''}
                    </p>
                    <h3 className="font-display text-xl font-extrabold text-[#0F172A]">
                      {t.taskType === 'PICKUP' ? 'Pickup' : 'Delivery'} · {t.assignedQuantity}{' '}
                      {formatItemLabel(t.itemType, t.assignedQuantity)}
                    </h3>
                    <p className="text-sm font-semibold text-[#475569]">
                      {t.counterpartyName}
                      {t.actualQuantity > 0 && ` · Actual qty: ${t.actualQuantity}`}
                    </p>
                  </div>
                </div>
                <StatusBadge status={t.status} />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-[#F8FAFC] p-4 text-xs font-semibold text-[#334155] sm:grid-cols-3">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5BF5]" />
                  <div>
                    <p className="text-[#64748B]">Pickup</p>
                    <p className="text-[#0F172A]">{t.pickupAddress || t.pickupArea}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                  <div>
                    <p className="text-[#64748B]">Destination</p>
                    <p className="text-[#0F172A]">{t.destinationAddress || t.destinationArea}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#7C3AED]" />
                  <div>
                    <p className="text-[#64748B]">Authorized Contact</p>
                    <p className="text-[#0F172A]">{t.contactPhone || 'Coordinator'}</p>
                  </div>
                </div>
              </div>

              {t.assignmentInstructions && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3.5 py-2.5 text-xs font-medium text-[#1E3A8A]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5BF5]" />
                  <p>
                    <span className="font-extrabold">Admin Instructions:</span>{' '}
                    {t.assignmentInstructions}
                  </p>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
                {t.status !== 'DELIVERED' && (
                  <button
                    type="button"
                    disabled={busyId === t.taskId}
                    onClick={() => openIssue(t)}
                    className="rounded-xl bg-[#FEE2E2] px-3.5 py-2 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA]"
                  >
                    Report Issue
                  </button>
                )}

                {t.status === 'ASSIGNED' && (
                  <button
                    type="button"
                    disabled={busyId === t.taskId}
                    onClick={() =>
                      activeActor &&
                      runAction(t.taskId, () => acceptTask(activeActor, t.taskId), 'Task accepted.')
                    }
                    className="rounded-xl bg-[#1D5BF5] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                  >
                    {t.taskType === 'DELIVERY' ? 'Accept Delivery Task' : 'Accept Task'}
                  </button>
                )}

                {t.status === 'ACCEPTED' && (
                  <button
                    type="button"
                    disabled={busyId === t.taskId}
                    onClick={() =>
                      activeActor &&
                      runAction(
                        t.taskId,
                        () => startTask(activeActor, t.taskId),
                        t.taskType === 'DELIVERY'
                          ? 'Delivery dispatched! Stock moved to in-transit.'
                          : 'Pickup started!'
                      )
                    }
                    className="rounded-xl bg-[#1D5BF5] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                  >
                    {t.taskType === 'PICKUP' ? 'Start Pickup' : 'Start Delivery'}
                  </button>
                )}

                {t.taskType === 'PICKUP' && t.status === 'IN_PROGRESS' && (
                  <button
                    type="button"
                    disabled={busyId === t.taskId}
                    onClick={() => openPickup(t)}
                    className="rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                  >
                    Confirm Collected Items
                  </button>
                )}

                {t.taskType === 'PICKUP' && t.status === 'PICKED_UP' && (
                  <button
                    type="button"
                    disabled={busyId === t.taskId}
                    onClick={() => openWarehouse(t)}
                    className="rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                  >
                    Confirm Warehouse Handover
                  </button>
                )}

                {t.taskType === 'DELIVERY' && t.status === 'IN_PROGRESS' && (
                  <button
                    type="button"
                    disabled={busyId === t.taskId}
                    onClick={() => openDeliver(t)}
                    className="rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                  >
                    Mark as Delivered
                  </button>
                )}

                {t.status === 'DELIVERED' && (
                  <span className="text-xs font-bold text-[#B45309]">
                    Awaiting shelter receipt confirmation
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pickup Confirmation Modal */}
      <ActionModal
        open={Boolean(pickupDialog)}
        title="Confirm Pickup"
        subtitle={
          pickupDialog ? `${pickupDialog.counterpartyName} · ${pickupDialog.taskId}` : ''
        }
        onClose={() => setPickupDialog(null)}
      >
        {pickupDialog && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!activeActor) return;
              const qty = Math.floor(Number(pickupQty));
              if (!Number.isFinite(qty) || qty <= 0 || qty > pickupDialog.assignedQuantity) {
                setModalError(`Enter a number between 1 and ${pickupDialog.assignedQuantity}.`);
                return;
              }
              if (qty !== pickupDialog.assignedQuantity && !pickupDiffReason.trim()) {
                setModalError('Please explain why collected quantity differs from expected.');
                return;
              }
              if (!pickupConfirm) {
                setModalError('Please tick the confirmation box to proceed.');
                return;
              }
              setModalError('');
              void runAction(
                pickupDialog.taskId,
                () =>
                  confirmPickup(activeActor, pickupDialog.taskId, qty, {
                    collectionCondition: pickupCondition,
                    pickupNotes,
                    quantityDiffReason: qty !== pickupDialog.assignedQuantity ? pickupDiffReason : '',
                  }),
                `Pickup confirmed (${qty} items). Proceed to warehouse handover.`,
                () => setPickupDialog(null)
              );
            }}
          >
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-3.5 text-xs">
              <div>
                <p className="font-bold text-[#64748B]">Expected Quantity</p>
                <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#0F172A]">
                  {pickupDialog.assignedQuantity} {formatItemLabel(pickupDialog.itemType, pickupDialog.assignedQuantity)}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Item</p>
                <p className="mt-0.5 font-extrabold text-[#0F172A]">
                  {formatItemLabel(pickupDialog.itemType)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[#0F172A]">
                  Actual Collected Qty <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={pickupDialog.assignedQuantity}
                  required
                  value={pickupQty}
                  onChange={(e) => setPickupQty(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-bold tabular-nums focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0F172A]">
                  Collection Condition <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  value={pickupCondition}
                  onChange={(e) => setPickupCondition(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                >
                  {COLLECTION_CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {Number(pickupQty) !== pickupDialog.assignedQuantity && (
              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5">
                <label className="block text-xs font-bold text-[#92400E]">
                  Reason for Quantity Difference <span className="text-[#DC2626]">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={pickupDiffReason}
                  onChange={(e) => setPickupDiffReason(e.target.value)}
                  placeholder="e.g. Donor handed over 2 fewer blankets than pledged..."
                  className="mt-1 w-full rounded-xl border border-[#FCD34D] bg-white px-3 py-2 text-sm font-medium focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Collection Notes <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={pickupNotes}
                onChange={(e) => setPickupNotes(e.target.value)}
                placeholder="Condition observations, packaging notes..."
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#F8FAFC] p-3 text-xs font-bold text-[#334155]">
              <input
                type="checkbox"
                checked={pickupConfirm}
                onChange={(e) => setPickupConfirm(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#16A34A]"
              />
              <span>I verify that the actual collected quantity above was picked up.</span>
            </label>

            {modalError && (
              <p className="rounded-xl bg-[#FEE2E2] px-3.5 py-2 text-xs font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPickupDialog(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === pickupDialog.taskId}
                className="rounded-xl bg-[#16A34A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#15803D] disabled:opacity-60"
              >
                {busyId === pickupDialog.taskId ? 'Saving...' : 'Confirm Pickup'}
              </button>
            </div>
          </form>
        )}
      </ActionModal>

      {/* Warehouse Handover Modal */}
      <ActionModal
        open={Boolean(warehouseDialog)}
        title="Confirm Warehouse Handover"
        subtitle="Adds accepted items to verified warehouse stock and closes this pickup run."
        onClose={() => setWarehouseDialog(null)}
      >
        {warehouseDialog && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!activeActor) return;
              const maxQty = warehouseDialog.actualQuantity || warehouseDialog.assignedQuantity;
              const qty = Math.floor(Number(handoverQty));
              if (!Number.isFinite(qty) || qty <= 0 || qty > maxQty) {
                setModalError(`Enter a number between 1 and ${maxQty}.`);
                return;
              }
              if (!handoverConfirm) {
                setModalError('Please confirm handover to the warehouse.');
                return;
              }
              setModalError('');
              void runAction(
                warehouseDialog.taskId,
                () =>
                  confirmWarehouseHandover(activeActor, warehouseDialog.taskId, qty, handoverNotes),
                `Warehouse handover complete! +${qty} added to available stock.`,
                () => setWarehouseDialog(null)
              );
            }}
          >
            <div className="rounded-xl bg-[#F8FAFC] p-3.5 text-xs">
              <p className="font-bold text-[#64748B]">Collected Quantity (Read-only)</p>
              <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#0F172A]">
                {warehouseDialog.actualQuantity || warehouseDialog.assignedQuantity}{' '}
                {formatItemLabel(
                  warehouseDialog.itemType,
                  warehouseDialog.actualQuantity || warehouseDialog.assignedQuantity
                )}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Actual Handed-Over Quantity <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={warehouseDialog.actualQuantity || warehouseDialog.assignedQuantity}
                required
                value={handoverQty}
                onChange={(e) => setHandoverQty(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-bold tabular-nums focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Handover Notes <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={handoverNotes}
                onChange={(e) => setHandoverNotes(e.target.value)}
                placeholder="Received by warehouse desk staff..."
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#F8FAFC] p-3 text-xs font-bold text-[#334155]">
              <input
                type="checkbox"
                checked={handoverConfirm}
                onChange={(e) => setHandoverConfirm(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#16A34A]"
              />
              <span>I confirm these items were handed over to the Blanket Run warehouse.</span>
            </label>

            {modalError && (
              <p className="rounded-xl bg-[#FEE2E2] px-3.5 py-2 text-xs font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setWarehouseDialog(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === warehouseDialog.taskId}
                className="rounded-xl bg-[#16A34A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#15803D] disabled:opacity-60"
              >
                {busyId === warehouseDialog.taskId ? 'Updating...' : 'Complete Handover'}
              </button>
            </div>
          </form>
        )}
      </ActionModal>

      {/* Delivery Confirmation Modal */}
      <ActionModal
        open={Boolean(deliverDialog)}
        title="Confirm Delivery"
        subtitle={
          deliverDialog ? `${deliverDialog.counterpartyName} · ${deliverDialog.taskId}` : ''
        }
        onClose={() => setDeliverDialog(null)}
      >
        {deliverDialog && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!activeActor) return;
              const qty = Math.floor(Number(deliveredQty));
              if (!Number.isFinite(qty) || qty < 0 || qty > deliverDialog.assignedQuantity) {
                setModalError(`Enter a number between 0 and ${deliverDialog.assignedQuantity}.`);
                return;
              }
              if (qty !== deliverDialog.assignedQuantity && !deliveryDiffReason.trim()) {
                setModalError('Please explain why delivered quantity differs from assigned.');
                return;
              }
              if (!receiverName.trim()) {
                setModalError('Please enter the name of the person who received the delivery.');
                return;
              }
              if (!deliveryConfirm) {
                setModalError('Please confirm delivery to proceed.');
                return;
              }
              setModalError('');
              void runAction(
                deliverDialog.taskId,
                () =>
                  markDelivered(activeActor, deliverDialog.taskId, deliveryNotes, {
                    actualQuantity: qty,
                    receiverName,
                    quantityDiffReason: qty !== deliverDialog.assignedQuantity ? deliveryDiffReason : '',
                  }),
                'Marked as delivered! You are now Available for your next task.',
                () => setDeliverDialog(null)
              );
            }}
          >
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-3.5 text-xs">
              <div>
                <p className="font-bold text-[#64748B]">Shelter</p>
                <p className="mt-0.5 font-extrabold text-[#0F172A]">
                  {deliverDialog.counterpartyName}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#64748B]">Assigned Quantity</p>
                <p className="mt-0.5 text-base font-extrabold tabular-nums text-[#0F172A]">
                  {deliverDialog.assignedQuantity}{' '}
                  {formatItemLabel(deliverDialog.itemType, deliverDialog.assignedQuantity)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[#0F172A]">
                  Actual Delivered Qty <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={deliverDialog.assignedQuantity}
                  required
                  value={deliveredQty}
                  onChange={(e) => setDeliveredQty(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-bold tabular-nums focus:border-[#1D5BF5] focus:outline-none"
                />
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
                  placeholder="Intake officer name"
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
                />
              </div>
            </div>

            {Number(deliveredQty) !== deliverDialog.assignedQuantity && (
              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5">
                <label className="block text-xs font-bold text-[#92400E]">
                  Reason for Quantity Difference <span className="text-[#DC2626]">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={deliveryDiffReason}
                  onChange={(e) => setDeliveryDiffReason(e.target.value)}
                  placeholder="Explain damaged or missing units during transit..."
                  className="mt-1 w-full rounded-xl border border-[#FCD34D] bg-white px-3 py-2 text-sm font-medium focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Delivery Notes <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                placeholder="Handed over at shelter reception desk..."
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#F8FAFC] p-3 text-xs font-bold text-[#334155]">
              <input
                type="checkbox"
                checked={deliveryConfirm}
                onChange={(e) => setDeliveryConfirm(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#16A34A]"
              />
              <span>I confirm these supplies were delivered to the shelter representative.</span>
            </label>

            {modalError && (
              <p className="rounded-xl bg-[#FEE2E2] px-3.5 py-2 text-xs font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeliverDialog(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === deliverDialog.taskId}
                className="rounded-xl bg-[#16A34A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#15803D] disabled:opacity-60"
              >
                {busyId === deliverDialog.taskId ? 'Saving...' : 'Mark Delivered'}
              </button>
            </div>
          </form>
        )}
      </ActionModal>

      {/* Report Issue Modal */}
      <ActionModal
        open={Boolean(issueDialog)}
        title="Report Task Issue"
        subtitle="Describe what happened so NGO Admin can reschedule or resolve safely."
        onClose={() => setIssueDialog(null)}
      >
        {issueDialog && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!activeActor) return;
              if (issueReason.trim().length < 5) {
                setModalError('Please provide a clear description of the issue.');
                return;
              }
              setModalError('');
              void runAction(
                issueDialog.taskId,
                () => reportTaskIssue(activeActor, issueDialog.taskId, issueReason, issueCategory),
                'Issue reported to NGO Admin.',
                () => setIssueDialog(null)
              );
            }}
          >
            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Issue Category <span className="text-[#DC2626]">*</span>
              </label>
              <select
                value={issueCategory}
                onChange={(e) => setIssueCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#1D5BF5] focus:outline-none"
              >
                {ISSUE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Description <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={issueReason}
                onChange={(e) => setIssueReason(e.target.value)}
                placeholder="Share exact details so our coordinator can assist quickly..."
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
                onClick={() => setIssueDialog(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === issueDialog.taskId}
                className="rounded-xl bg-[#DC2626] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#B91C1C] disabled:opacity-60"
              >
                {busyId === issueDialog.taskId ? 'Reporting...' : 'Submit Issue Report'}
              </button>
            </div>
          </form>
        )}
      </ActionModal>
    </div>
  );
}
