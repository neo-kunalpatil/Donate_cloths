import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Box,
  CheckCircle2,
  ClipboardList,
  Database,
  Gift,
  Heart,
  Layers,
  Megaphone,
  Plus,
  ShieldCheck,
  Truck,
  Users,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import {
  approveAdminRequest,
  availableStock,
  rejectAdminRequest,
  subscribeActivityLogs,
  subscribeAdminRequests,
  subscribeAllTasks,
  subscribeDistributions,
  subscribeDonations,
  subscribeInventory,
  subscribeRequests,
} from '../../services/blanketRunService';
import { seedDemoWorkspace } from '../../services/seedService';
import { formatDateTime, formatItemLabel } from '../../lib/format';
import { MEDIA } from '../../lib/media';
import { MediaImage } from '../../components/MediaImage';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorBanner, LoadingSkeleton } from '../../components/States';
import type {
  ActivityLog,
  AdminRegistrationRequest,
  Distribution,
  Donation,
  InventoryItem,
  ShelterRequest,
  VolunteerTask,
} from '../../types';

export function AdminOverview() {
  const { activeActor } = useAuth();
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [requests, setRequests] = useState<ShelterRequest[]>([]);
  const [tasks, setTasks] = useState<VolunteerTask[]>([]);
  const [distributions, setDistributions] = useState<Distribution[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [adminRequests, setAdminRequests] = useState<AdminRegistrationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!activeActor) return;
    setError('');
    setLoading(true);
    let readyCount = 0;
    const markReady = () => {
      readyCount += 1;
      if (readyCount >= 6) setLoading(false);
    };
    const onErr = (err: Error) => {
      setError(err.message || 'Unable to load dashboard overview.');
      setLoading(false);
    };

    const unsubs = [
      subscribeInventory((d) => {
        setInventory(d);
        markReady();
      }, onErr),
      subscribeDonations(activeActor, (d) => {
        setDonations(d);
        markReady();
      }, onErr),
      subscribeRequests(activeActor, (d) => {
        setRequests(d);
        markReady();
      }, onErr),
      subscribeAllTasks((d) => {
        setTasks(d);
        markReady();
      }, onErr),
      subscribeDistributions(activeActor, (d) => {
        setDistributions(d);
        markReady();
      }, onErr),
      subscribeActivityLogs((d) => {
        setLogs(d);
        markReady();
      }, onErr),
      subscribeAdminRequests(
        (d) => setAdminRequests(d),
        () => undefined
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [activeActor, retryKey]);

  const loadData = () => setRetryKey((k) => k + 1);

  const handleSeed = async () => {
    if (!activeActor) return;
    setSeeding(true);
    try {
      const ran = await seedDemoWorkspace(activeActor);
      if (ran) {
        toast.success('Sample Blanket Run data loaded into database.');
      } else {
        toast.info('Sample data was already loaded.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load sample data.');
    } finally {
      setSeeding(false);
    }
  };

  const handleApproveAdmin = async (req: AdminRegistrationRequest) => {
    if (!activeActor) return;
    setReviewBusyId(req.requestId);
    try {
      await approveAdminRequest(activeActor, req.requestId);
      toast.success(`Approved admin access for ${req.fullName}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to approve admin request.');
    } finally {
      setReviewBusyId(null);
    }
  };

  const handleRejectAdmin = async (req: AdminRegistrationRequest) => {
    if (!activeActor) return;
    setReviewBusyId(req.requestId);
    try {
      await rejectAdminRequest(activeActor, req.requestId);
      toast.success(`Declined admin access request for ${req.fullName}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reject admin request.');
    } finally {
      setReviewBusyId(null);
    }
  };

  const blanketInv = inventory.find((i) => i.itemType === 'BLANKET');
  const jacketInv = inventory.find((i) => i.itemType === 'JACKET');
  const availBlankets = availableStock(blanketInv);
  const availJackets = availableStock(jacketInv);
  const pendingRequests = requests.filter((r) => r.status === 'PENDING').length;
  const completedDeliveries = distributions.filter((d) => d.status === 'COMPLETED').length;
  const activeTasks = tasks.filter((t) =>
    ['AVAILABLE', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'PICKED_UP'].includes(t.status)
  );
  const pendingAdminRequests = adminRequests.filter((r) => r.status === 'PENDING');

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-36 animate-pulse rounded-3xl bg-white" />
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {/* Hero Welcome Banner matching reference image */}
      <section className="hero-backdrop relative overflow-hidden rounded-3xl border border-[#E2E8F0] px-6 py-7 shadow-sm md:px-9 md:py-8">
        <div className="relative z-10 max-w-xl">
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A] md:text-[38px]">
            Welcome, {activeActor?.fullName?.split(' ')[0] || 'Admin'}!
          </h1>
          <p className="mt-2 text-base font-medium text-[#334155]">
            Together we can bring warmth to those in need.
          </p>
          {donations.length === 0 && requests.length === 0 && (
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#1D5BF5] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              <Database className="h-4 w-4" />
              {seeding ? 'Loading Sample Data...' : 'Load Sample Data'}
            </button>
          )}
        </div>

        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[44%] md:block">
          <MediaImage
            src={MEDIA.heroBlanketStack}
            alt="Neatly folded blue and red quilted winter blankets"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#F8FAFF] via-[#F8FAFF]/45 to-transparent" />
        </div>
      </section>

      {/* 4 Primary Stat Cards matching reference */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex flex-col items-center rounded-2xl border border-[#E2E8F0] bg-white px-5 py-6 text-center shadow-sm transition-transform hover:-translate-y-0.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1D5BF5]">
            <Gift className="h-7 w-7" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#475569]">Available Blankets</p>
          <p className="mt-1 font-display text-[34px] font-extrabold leading-none tabular-nums text-[#0F172A]">
            {availBlankets}
          </p>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-[#E2E8F0] bg-white px-5 py-6 text-center shadow-sm transition-transform hover:-translate-y-0.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#16A34A]">
            <Layers className="h-7 w-7" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#475569]">Available Jackets</p>
          <p className="mt-1 font-display text-[34px] font-extrabold leading-none tabular-nums text-[#0F172A]">
            {availJackets}
          </p>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-[#E2E8F0] bg-white px-5 py-6 text-center shadow-sm transition-transform hover:-translate-y-0.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF7ED] text-[#EA580C]">
            <Users className="h-7 w-7" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#475569]">Pending Requests</p>
          <p className="mt-1 font-display text-[34px] font-extrabold leading-none tabular-nums text-[#0F172A]">
            {pendingRequests}
          </p>
        </div>

        <div className="flex flex-col items-center rounded-2xl border border-[#E2E8F0] bg-white px-5 py-6 text-center shadow-sm transition-transform hover:-translate-y-0.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#7C3AED]">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#475569]">Completed Deliveries</p>
          <p className="mt-1 font-display text-[34px] font-extrabold leading-none tabular-nums text-[#0F172A]">
            {completedDeliveries}
          </p>
        </div>
      </section>

      {/* Pending Admin Access Requests (visible only when requests await approval) */}
      {pendingAdminRequests.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D5BF5] text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#0F172A]">
                Pending Admin Access Requests ({pendingAdminRequests.length})
              </h2>
              <p className="text-xs font-medium text-[#475569]">
                Review and authorize new NGO administrator accounts before they can sign in.
              </p>
            </div>
          </div>
          <div className="divide-y divide-[#DBEAFE] rounded-xl border border-[#DBEAFE] bg-white">
            {pendingAdminRequests.map((req) => (
              <div
                key={req.requestId}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-[#0F172A]">
                    {req.fullName}{' '}
                    <span className="font-semibold text-[#64748B]">· {req.organizationName}</span>
                  </p>
                  <p className="text-xs font-medium text-[#475569]">
                    {req.email} · {req.phone} · {req.city}
                    {req.invitationCodeHint ? ` · Code: ${req.invitationCodeHint}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={reviewBusyId === req.requestId}
                    onClick={() => handleApproveAdmin(req)}
                    className="rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
                  >
                    Approve Admin
                  </button>
                  <button
                    type="button"
                    disabled={reviewBusyId === req.requestId}
                    onClick={() => handleRejectAdmin(req)}
                    className="rounded-lg bg-[#FEE2E2] px-3 py-1.5 text-xs font-bold text-[#B91C1C] hover:bg-[#FECACA] disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Side-by-side Tables: Recent Donations & Shelter Requests */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Recent Donations */}
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm md:p-6">
          <div className="flex items-center justify-between gap-2 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D5BF5]">
                <Megaphone className="h-4 w-4" />
              </div>
              <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
                Recent Donations
              </h2>
            </div>
            <Link
              to="/admin/dashboard/donations"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1D5BF5] hover:text-[#1D4ED8] whitespace-nowrap"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs font-bold text-[#64748B]">
                  <th className="pb-2.5 pr-3">Donor</th>
                  <th className="pb-2.5 pr-3">Item</th>
                  <th className="pb-2.5 pr-3 text-right">Quantity</th>
                  <th className="pb-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {donations.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm font-medium text-[#64748B]">
                      No donations submitted yet.
                    </td>
                  </tr>
                ) : (
                  donations.slice(0, 4).map((d) => (
                    <tr key={d.donationId} className="transition-colors hover:bg-[#F8FAFC]">
                      <td className="py-3 pr-3 font-bold text-[#0F172A]">{d.donorName}</td>
                      <td className="py-3 pr-3 font-medium text-[#475569]">
                        {formatItemLabel(d.itemType)}
                      </td>
                      <td className="py-3 pr-3 text-right font-bold tabular-nums text-[#0F172A]">
                        {d.submittedQuantity}
                      </td>
                      <td className="py-3 text-right">
                        <StatusBadge status={d.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Shelter Requests */}
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm md:p-6">
          <div className="flex items-center justify-between gap-2 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3E8FF] text-[#7C3AED]">
                <ClipboardList className="h-4 w-4" />
              </div>
              <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
                Shelter Requests
              </h2>
            </div>
            <Link
              to="/admin/dashboard/requests"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1D5BF5] hover:text-[#1D4ED8] whitespace-nowrap"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs font-bold text-[#64748B]">
                  <th className="pb-2.5 pr-3">Shelter</th>
                  <th className="pb-2.5 pr-3">Item</th>
                  <th className="pb-2.5 pr-3 text-right">Quantity</th>
                  <th className="pb-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {requests.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm font-medium text-[#64748B]">
                      No shelter requests submitted yet.
                    </td>
                  </tr>
                ) : (
                  requests.slice(0, 4).map((r) => (
                    <tr key={r.requestId} className="transition-colors hover:bg-[#F8FAFC]">
                      <td className="py-3 pr-3 font-bold text-[#0F172A]">{r.shelterName}</td>
                      <td className="py-3 pr-3 font-medium text-[#475569]">
                        {formatItemLabel(r.itemType)}
                      </td>
                      <td className="py-3 pr-3 text-right font-bold tabular-nums text-[#0F172A]">
                        {r.requestedQuantity}
                      </td>
                      <td className="py-3 text-right">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Bottom Row: Quick Actions + Blanket Run Warmth Card */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm md:p-6 xl:col-span-8">
          <div className="mb-4 flex items-center gap-2">
            <Zap className="h-5 w-5 text-[#F59E0B] fill-[#F59E0B]" />
            <h2 className="font-display text-lg font-extrabold text-[#0F172A]">Quick Actions</h2>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            <Link
              to="/admin/dashboard/donations"
              className="flex flex-col items-center justify-center rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-5 text-center transition-transform hover:-translate-y-0.5 hover:bg-[#DBEAFE]"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1D5BF5] text-white">
                <Plus className="h-5 w-5" />
              </div>
              <span className="mt-2.5 text-xs font-extrabold text-[#1D4ED8]">
                View Donations
              </span>
            </Link>

            <Link
              to="/admin/dashboard/inventory"
              className="flex flex-col items-center justify-center rounded-2xl border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-5 text-center transition-transform hover:-translate-y-0.5 hover:bg-[#DCFCE7]"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A34A] text-white">
                <Box className="h-5 w-5" />
              </div>
              <span className="mt-2.5 text-xs font-extrabold text-[#15803D]">
                Check Inventory
              </span>
            </Link>

            <Link
              to="/admin/dashboard/tasks"
              className="flex flex-col items-center justify-center rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-5 text-center transition-transform hover:-translate-y-0.5 hover:bg-[#EDE9FE]"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C3AED] text-white">
                <Users className="h-5 w-5" />
              </div>
              <span className="mt-2.5 text-xs font-extrabold text-[#6D28D9]">
                Assign Volunteer
              </span>
            </Link>

            <Link
              to="/admin/dashboard/distributions"
              className="flex flex-col items-center justify-center rounded-2xl border border-[#FED7AA] bg-[#FFF7ED] px-3 py-5 text-center transition-transform hover:-translate-y-0.5 hover:bg-[#FFEDD5]"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EA580C] text-white">
                <Truck className="h-5 w-5" />
              </div>
              <span className="mt-2.5 text-xs font-extrabold text-[#C2410C]">
                Track Delivery
              </span>
            </Link>
          </div>
        </div>

        <div className="brand-warmth-card flex flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] p-6 text-center shadow-sm xl:col-span-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white shadow-sm">
            <Heart className="h-8 w-8 text-[#EF4444] fill-[#EF4444]" />
          </div>
          <h3 className="mt-3 font-display text-2xl font-extrabold text-[#0F172A]">
            Blanket Run
          </h3>
          <p className="mt-1 text-sm font-semibold text-[#475569]">
            Warmth. Support. Together.
          </p>
        </div>
      </section>

      {/* Active Volunteer Tasks & Recent Activity */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm md:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
              Active Volunteer Tasks
            </h2>
            <Link
              to="/admin/dashboard/tasks"
              className="text-xs font-bold text-[#1D5BF5] hover:underline"
            >
              Manage Tasks
            </Link>
          </div>
          {activeTasks.length === 0 ? (
            <p className="py-4 text-sm font-medium text-[#64748B]">
              No active pickup or delivery tasks right now.
            </p>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {activeTasks.slice(0, 5).map((t) => (
                <div key={t.taskId} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#0F172A]">
                      {t.taskType === 'PICKUP' ? 'Pickup' : 'Delivery'} · {t.assignedQuantity}{' '}
                      {formatItemLabel(t.itemType, t.assignedQuantity)}
                    </p>
                    <p className="truncate text-xs font-medium text-[#64748B]">
                      {t.pickupArea} → {t.destinationArea}
                      {t.volunteerName ? ` · ${t.volunteerName}` : ' · Unassigned'}
                    </p>
                  </div>
                  <StatusBadge status={t.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm md:p-6">
          <h2 className="mb-4 font-display text-lg font-extrabold text-[#0F172A]">
            Recent Activity
          </h2>
          {logs.length === 0 ? (
            <p className="py-4 text-sm font-medium text-[#64748B]">
              Workflow events will appear here automatically.
            </p>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {logs.slice(0, 5).map((log) => (
                <div key={log.logId} className="py-3">
                  <p className="text-sm font-semibold text-[#0F172A]">{log.description}</p>
                  <p className="mt-0.5 text-xs font-medium text-[#64748B]">
                    {log.userName} · {formatDateTime(log.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
