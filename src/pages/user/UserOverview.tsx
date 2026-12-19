import { useEffect, useState } from 'react';
import { ArrowRight, Gift, Truck, Home as HomeIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  subscribeAvailableTasks,
  subscribeDonations,
  subscribeMyTasks,
  subscribeRequests,
} from '../../services/blanketRunService';
import { formatDate, formatItemLabel } from '../../lib/format';
import { MEDIA } from '../../lib/media';
import { MediaImage } from '../../components/MediaImage';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { Donation, ShelterRequest, VolunteerTask } from '../../types';

export function UserOverview() {
  const { activeActor } = useAuth();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [requests, setRequests] = useState<ShelterRequest[]>([]);
  const [availTasks, setAvailTasks] = useState<VolunteerTask[]>([]);
  const [myTasks, setMyTasks] = useState<VolunteerTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  const role = activeActor?.role || 'donor';

  useEffect(() => {
    if (!activeActor) return;
    setLoading(true);
    setError('');
    const onErr = (err: Error) => {
      setError(err.message || 'Could not load dashboard.');
      setLoading(false);
    };

    if (role === 'donor') {
      const unsub = subscribeDonations(
        activeActor,
        (data) => {
          setDonations(data);
          setLoading(false);
        },
        onErr
      );
      return () => unsub();
    }
    if (role === 'volunteer') {
      let availDone = false;
      let mineDone = false;
      const done = () => {
        if (availDone && mineDone) setLoading(false);
      };
      const u1 = subscribeAvailableTasks((data) => {
        setAvailTasks(data);
        availDone = true;
        done();
      }, onErr);
      const u2 = subscribeMyTasks(
        activeActor.uid,
        (data) => {
          setMyTasks(data);
          mineDone = true;
          done();
        },
        onErr
      );
      return () => {
        u1();
        u2();
      };
    }
    if (role === 'shelter') {
      const unsub = subscribeRequests(
        activeActor,
        (data) => {
          setRequests(data);
          setLoading(false);
        },
        onErr
      );
      return () => unsub();
    }
    setLoading(false);
  }, [activeActor, role, retryKey]);

  const load = () => setRetryKey((k) => k + 1);

  const firstName = activeActor?.fullName?.split(' ')[0] || 'Friend';

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-44 animate-pulse rounded-3xl bg-white" />
        <LoadingSkeleton rows={3} />
      </div>
    );
  }

  const bannerConfig =
    role === 'volunteer'
      ? {
          icon: Truck,
          title: 'Pick Up & Deliver Warmth',
          subtitle: 'Claim available runs and connect donations to shelters.',
          cta: 'View Tasks',
          to: '/dashboard/available-tasks',
        }
      : role === 'shelter'
        ? {
            icon: HomeIcon,
            title: 'Request Blankets or Jackets',
            subtitle: 'Submit winter supply needs for your residents.',
            cta: 'Request Items',
            to: '/dashboard/new-request',
          }
        : {
            icon: Gift,
            title: 'Donate Blankets or Jackets',
            subtitle: 'Help those in need this winter.',
            cta: 'Donate Now',
            to: '/dashboard/new-donation',
          };

  const BannerIcon = bannerConfig.icon;

  return (
    <div className="space-y-6">
      {error && <ErrorBanner message={error} onRetry={load} />}

      {/* Bold Greeting */}
      <div className="pt-1">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A] md:text-[38px]">
          Hello, {firstName}!
        </h1>
        <p className="mt-1 text-base font-medium text-[#475569]">
          Let&apos;s spread warmth together.
        </p>
      </div>

      {/* Soft Blue Action Banner matching reference */}
      <section className="donor-banner-bg relative overflow-hidden rounded-3xl border border-[#C7D8FA] px-6 py-7 shadow-sm md:px-8 md:py-8">
        <div className="relative z-10 max-w-md">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/80 text-[#1D5BF5] shadow-sm">
              <BannerIcon className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold text-[#0F172A] md:text-2xl">
                {bannerConfig.title}
              </h2>
              <p className="mt-1 text-sm font-medium text-[#334155]">
                {bannerConfig.subtitle}
              </p>
            </div>
          </div>

          <Link
            to={bannerConfig.to}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#1D5BF5] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#1D4ED8]"
          >
            {bannerConfig.cta}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[46%] md:block">
          <MediaImage
            src={MEDIA.donorBannerBlankets}
            alt="Stacked blue, red, and gray winter blankets"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#D4E2FF] via-[#D4E2FF]/35 to-transparent" />
        </div>
      </section>

      {/* Role-specific 3 KPI cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {role === 'donor' && (
          <>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-[#64748B]">Total Donations</p>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#0F172A]">
                {donations.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-[#64748B]">Pending Donations</p>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#D97706]">
                {donations.filter((d) => ['PENDING', 'APPROVED', 'PICKUP_ASSIGNED', 'PICKED_UP'].includes(d.status)).length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-[#64748B]">Completed Donations</p>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#16A34A]">
                {donations.filter((d) => d.status === 'COLLECTED').length}
              </p>
            </div>
          </>
        )}

        {role === 'volunteer' && (
          <>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-[#64748B]">Available Tasks</p>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#1D5BF5]">
                {availTasks.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-[#64748B]">My Active Tasks</p>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#D97706]">
                {myTasks.filter((t) => ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'PICKED_UP'].includes(t.status)).length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-[#64748B]">Completed Tasks</p>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#16A34A]">
                {myTasks.filter((t) => t.status === 'COMPLETED' || t.status === 'DELIVERED').length}
              </p>
            </div>
          </>
        )}

        {role === 'shelter' && (
          <>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-[#64748B]">Total Requests</p>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#0F172A]">
                {requests.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-[#64748B]">Pending Requests</p>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#D97706]">
                {requests.filter((r) => r.status === 'PENDING').length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-[#64748B]">Received Items</p>
              <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-[#16A34A]">
                {requests.reduce((acc, r) => acc + r.receivedQuantity, 0)}
              </p>
            </div>
          </>
        )}
      </section>

      {/* Role-specific History List with Blanket / Jacket Photos */}
      <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm md:p-6">
        <div className="flex items-center justify-between pb-4">
          <h2 className="font-display text-xl font-extrabold text-[#0F172A]">
            {role === 'donor'
              ? 'My Donation History'
              : role === 'volunteer'
                ? 'Available Pickup & Delivery Runs'
                : 'My Recent Requests'}
          </h2>
          <Link
            to={
              role === 'donor'
                ? '/dashboard/my-donations'
                : role === 'volunteer'
                  ? '/dashboard/available-tasks'
                  : '/dashboard/my-requests'
            }
            className="inline-flex items-center gap-1 text-xs font-bold text-[#1D5BF5] hover:underline"
          >
            View All <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-[#F1F5F9]">
          {role === 'donor' &&
            (donations.length === 0 ? (
              <p className="py-8 text-center text-sm font-medium text-[#64748B]">
                No donations yet. Click &ldquo;Donate Now&rdquo; to submit your first winter gift.
              </p>
            ) : (
              donations.slice(0, 4).map((d) => (
                <div key={d.donationId} className="flex items-center justify-between gap-4 py-4">
                  <div className="flex items-center gap-4">
                    <MediaImage
                      src={
                        d.itemType === 'BLANKET'
                          ? MEDIA.foldedBlueBlanket
                          : MEDIA.winterPufferJacket
                      }
                      alt={formatItemLabel(d.itemType)}
                      className="h-14 w-14 rounded-xl border border-[#E2E8F0] object-cover"
                    />
                    <div>
                      <p className="font-display text-lg font-extrabold text-[#0F172A]">
                        {d.submittedQuantity} {formatItemLabel(d.itemType, d.submittedQuantity)}
                      </p>
                      <p className="text-xs font-medium text-[#64748B]">
                        {formatDate(d.createdAt)} · {d.pickupArea}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={d.status} />
                </div>
              ))
            ))}

          {role === 'volunteer' &&
            (availTasks.length === 0 ? (
              <p className="py-8 text-center text-sm font-medium text-[#64748B]">
                No open tasks right now. Check back soon!
              </p>
            ) : (
              availTasks.slice(0, 4).map((t) => (
                <div key={t.taskId} className="flex items-center justify-between gap-4 py-4">
                  <div className="flex items-center gap-4">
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
                      <p className="font-display text-lg font-extrabold text-[#0F172A]">
                        {t.taskType === 'PICKUP' ? 'Pickup' : 'Delivery'} · {t.assignedQuantity}{' '}
                        {formatItemLabel(t.itemType, t.assignedQuantity)}
                      </p>
                      <p className="text-xs font-medium text-[#64748B]">
                        {t.pickupArea} → {t.destinationArea}
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/dashboard/available-tasks"
                    className="rounded-xl bg-[#1D5BF5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8]"
                  >
                    Claim Run
                  </Link>
                </div>
              ))
            ))}

          {role === 'shelter' &&
            (requests.length === 0 ? (
              <p className="py-8 text-center text-sm font-medium text-[#64748B]">
                No requests submitted yet. Click &ldquo;Request Items&rdquo; to begin.
              </p>
            ) : (
              requests.slice(0, 4).map((r) => (
                <div key={r.requestId} className="flex items-center justify-between gap-4 py-4">
                  <div className="flex items-center gap-4">
                    <MediaImage
                      src={
                        r.itemType === 'BLANKET'
                          ? MEDIA.foldedBlueBlanket
                          : MEDIA.winterPufferJacket
                      }
                      alt={formatItemLabel(r.itemType)}
                      className="h-14 w-14 rounded-xl border border-[#E2E8F0] object-cover"
                    />
                    <div>
                      <p className="font-display text-lg font-extrabold text-[#0F172A]">
                        {r.requestedQuantity} {formatItemLabel(r.itemType, r.requestedQuantity)}
                      </p>
                      <p className="text-xs font-medium text-[#64748B]">
                        {formatDate(r.createdAt)} · Urgency: {r.urgency}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
              ))
            ))}
        </div>
      </section>

      {/* Bottom Warmth Banner matching reference */}
      <section className="brand-warmth-card flex flex-col items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] px-6 py-5 shadow-sm sm:flex-row">
        <div>
          <h3 className="font-display text-lg font-extrabold text-[#0F172A]">
            Together we can make a difference!
          </h3>
          <p className="mt-0.5 text-sm font-medium text-[#475569]">
            Your contribution brings warmth and hope this winter.
          </p>
        </div>
        <MediaImage
          src={MEDIA.communityWarmthHands}
          alt="Hands cupping a warm glowing heart"
          className="h-24 w-24 shrink-0 rounded-2xl object-cover"
        />
      </section>
    </div>
  );
}
