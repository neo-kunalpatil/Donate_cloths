import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertCircle, MapPin } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  claimTask,
  subscribeAvailableTasks,
  subscribeMyTasks,
  VOLUNTEER_ACTIVE_STATUSES,
} from '../../services/blanketRunService';
import { formatDate, formatItemLabel } from '../../lib/format';
import { MEDIA } from '../../lib/media';
import { MediaImage } from '../../components/MediaImage';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { VolunteerTask } from '../../types';

export function AvailableTasks() {
  const { activeActor, profile } = useAuth();
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<VolunteerTask[]>([]);
  const [myTasks, setMyTasks] = useState<VolunteerTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError('');
    const unsubAvail = subscribeAvailableTasks(
      (data) => {
        setTasks(data);
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to load available tasks.');
        setLoading(false);
      }
    );
    const unsubMine = activeActor
      ? subscribeMyTasks(activeActor.uid, setMyTasks, () => undefined)
      : () => undefined;
    return () => {
      unsubAvail();
      unsubMine();
    };
  }, [activeActor, retryKey]);

  const load = () => setRetryKey((k) => k + 1);

  const activeTask = myTasks.find((t) =>
    (VOLUNTEER_ACTIVE_STATUSES as readonly string[]).includes(t.status)
  );
  const isUnavailable = Boolean(profile?.manualUnavailable || (profile && !profile.isActive));
  const claimBlocked = Boolean(activeTask || isUnavailable);

  const handleClaim = async (taskId: string) => {
    if (!activeActor || claimBlocked) return;
    setBusyId(taskId);
    try {
      await claimTask(activeActor, taskId);
      toast.success('Task claimed! Full pickup/delivery address is now unlocked in My Tasks.');
      navigate('/dashboard/my-tasks');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not claim task.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Available Tasks
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          Only general neighborhood areas are shown before claiming to protect donor privacy. Exact addresses unlock immediately after assignment.
        </p>
      </div>

      {isUnavailable && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-sm font-bold text-[#92400E]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Your account is currently marked Unavailable. Switch to Available in Profile to claim tasks.</span>
          </div>
          <Link to="/dashboard/profile" className="rounded-lg bg-[#92400E] px-3 py-1.5 text-xs text-white">
            Open Profile
          </Link>
        </div>
      )}

      {!isUnavailable && activeTask && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-sm font-bold text-[#1E3A8A]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#1D5BF5]" />
            <span>
              You already have an active {activeTask.taskType.toLowerCase()} task ({activeTask.status}). Finish it before claiming another.
            </span>
          </div>
          <Link to="/dashboard/my-tasks" className="rounded-lg bg-[#1D5BF5] px-3 py-1.5 text-xs text-white">
            Go to My Tasks
          </Link>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title="No open tasks available"
          description="Approved donations and shelter deliveries will appear here as soon as they are ready for volunteers."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {tasks.map((t) => (
            <div
              key={t.taskId}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <MediaImage
                      src={
                        t.itemType === 'BLANKET'
                          ? MEDIA.foldedBlueBlanket
                          : MEDIA.winterPufferJacket
                      }
                      alt={formatItemLabel(t.itemType)}
                      className="h-14 w-14 rounded-xl border border-[#E2E8F0] object-cover"
                    />
                    <div>
                      <h3 className="font-display text-lg font-extrabold text-[#0F172A]">
                        {t.taskType === 'PICKUP' ? 'Pickup Run' : 'Delivery Run'}
                      </h3>
                      <p className="text-sm font-bold text-[#1D5BF5]">
                        {t.assignedQuantity} {formatItemLabel(t.itemType, t.assignedQuantity)}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={t.status} />
                </div>

                <div className="mt-4 space-y-1.5 rounded-xl bg-[#F8FAFC] p-3 text-xs font-semibold text-[#334155]">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-[#1D5BF5]" />
                    <span>From: {t.pickupArea}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-[#16A34A]" />
                    <span>To: {t.destinationArea}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between pt-2">
                <span className="text-xs font-medium text-[#64748B]">
                  Posted {formatDate(t.createdAt)}
                </span>
                <button
                  type="button"
                  disabled={busyId === t.taskId || claimBlocked}
                  onClick={() => handleClaim(t.taskId)}
                  className="rounded-xl bg-[#1D5BF5] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {busyId === t.taskId ? 'Claiming...' : 'Claim Task'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
