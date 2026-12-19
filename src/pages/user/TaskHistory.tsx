import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { subscribeMyTasks } from '../../services/blanketRunService';
import { formatDate, formatItemLabel } from '../../lib/format';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { VolunteerTask } from '../../types';

export function TaskHistory() {
  const { activeActor } = useAuth();
  const [tasks, setTasks] = useState<VolunteerTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!activeActor) return;
    setLoading(true);
    setError('');
    const unsub = subscribeMyTasks(
      activeActor.uid,
      (all) => {
        setTasks(
          all.filter((t) =>
            ['COMPLETED', 'CANCELLED', 'FAILED', 'DELIVERED'].includes(t.status)
          )
        );
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to load task history.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [activeActor, retryKey]);

  const load = () => setRetryKey((k) => k + 1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Task History
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          Completed, cancelled, and failed pickup and delivery runs.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title="No completed tasks yet"
          description="Your finished pickup and delivery runs will be logged here."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold text-[#64748B]">
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-right">Qty Handled</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {tasks.map((t) => (
                  <tr key={t.taskId} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3.5 font-bold text-[#0F172A]">
                      {t.taskType === 'PICKUP' ? 'Pickup' : 'Delivery'}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#334155]">
                      {formatItemLabel(t.itemType)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#0F172A]">
                      {t.actualQuantity || t.assignedQuantity}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                      {t.pickupArea} → {t.destinationArea}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-[#64748B]">
                      {formatDate(t.completedAt || t.updatedAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
