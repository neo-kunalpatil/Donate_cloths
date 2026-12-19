import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { listDistributions, resolveDiscrepancy } from '../../services/blanketRunService';
import { formatDate, formatItemLabel, shortId } from '../../lib/format';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { Distribution } from '../../types';

export function AdminDistributions() {
  const { activeActor } = useAuth();
  const [distributions, setDistributions] = useState<Distribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resolveTarget, setResolveTarget] = useState<Distribution | null>(null);

  const load = useCallback(async () => {
    if (!activeActor) return;
    try {
      setError('');
      setDistributions(await listDistributions(activeActor));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load distributions.');
    } finally {
      setLoading(false);
    }
  }, [activeActor]);

  useEffect(() => {
    void load();
  }, [load]);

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
      await load();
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
          Track every shelter shipment from allocation to confirmed delivery and resolve mismatches.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : distributions.length === 0 ? (
        <EmptyState
          title="No distributions yet"
          description="Approve a shelter request to create a tracked distribution record."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold text-[#64748B]">
                  <th className="px-4 py-3">Distribution</th>
                  <th className="px-4 py-3">Shelter</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-right">Allocated</th>
                  <th className="px-4 py-3 text-right">Dispatched</th>
                  <th className="px-4 py-3 text-right">Received</th>
                  <th className="px-4 py-3">Volunteer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {distributions.map((dist) => (
                  <tr key={dist.distributionId} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3.5">
                      <p className="font-mono text-xs font-bold text-[#0F172A]">
                        #{shortId(dist.distributionId)}
                      </p>
                      <p className="text-[11px] font-medium text-[#64748B]">
                        {formatDate(dist.createdAt)}
                      </p>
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
                    <td className="px-4 py-3.5 text-right">
                      {dist.status === 'DISCREPANCY' ? (
                        <div className="flex flex-col items-end gap-1">
                          <button
                            type="button"
                            onClick={() => setResolveTarget(dist)}
                            className="rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#B91C1C]"
                          >
                            Resolve ({dist.dispatchedQuantity - dist.receivedQuantity})
                          </button>
                          {dist.discrepancyReason && (
                            <span className="max-w-[200px] truncate text-[11px] font-semibold text-[#B45309]">
                              {dist.discrepancyReason}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="text-right text-xs font-medium text-[#64748B]">
                          {dist.receiverName && (
                            <p className="font-bold text-[#0F172A]">{dist.receiverName}</p>
                          )}
                          <p>
                            {dist.receivedCondition ? `${dist.receivedCondition} · ` : ''}
                            {dist.confirmationNotes || '—'}
                          </p>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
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
