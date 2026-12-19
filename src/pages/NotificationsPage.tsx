import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/blanketRunService';
import { formatDateTime } from '../lib/format';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/States';
import type { NotificationItem } from '../types';

export function NotificationsPage() {
  const { activeActor } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!activeActor) return;
    try {
      setError('');
      setItems(await listNotifications(activeActor.uid));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [activeActor]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMarkAll = async () => {
    if (!activeActor) return;
    try {
      await markAllNotificationsRead(activeActor.uid);
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      toast.success('All notifications marked read.');
    } catch {
      toast.error('Failed to update notifications.');
    }
  };

  const handleRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      setItems((prev) => prev.map((n) => (n.notificationId === id ? { ...n, isRead: true } : n)));
    } catch {
      toast.error('Could not mark notification as read.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Notifications
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Updates on donations, pickups, approvals, and shelter deliveries.
          </p>
        </div>
        {items.some((i) => !i.isRead) && (
          <button
            type="button"
            onClick={handleMarkAll}
            className="inline-flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <CheckCheck className="h-4 w-4 text-[#1D5BF5]" />
            Mark All Read
          </button>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          title="All caught up"
          description="You will receive alerts here when donations, tasks, or requests move forward."
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <button
              key={n.notificationId}
              type="button"
              onClick={() => !n.isRead && handleRead(n.notificationId)}
              className={`flex w-full items-start gap-4 rounded-2xl border p-4 text-left shadow-sm transition-colors ${
                n.isRead
                  ? 'border-[#E2E8F0] bg-white'
                  : 'border-[#BFDBFE] bg-[#EFF6FF]/80 hover:bg-[#EFF6FF]'
              }`}
            >
              <div
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  n.isRead ? 'bg-[#F1F5F9] text-[#64748B]' : 'bg-[#1D5BF5] text-white'
                }`}
              >
                <Bell className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-extrabold text-[#0F172A]">{n.title}</p>
                <p className="mt-0.5 text-sm text-[#475569]">{n.message}</p>
                <p className="mt-1 text-xs font-medium text-[#94A3B8]">
                  {formatDateTime(n.createdAt)}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
