import { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, LogOut, Menu, User as UserIcon, CheckCheck, Repeat } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth, type PreviewActorKey } from '../context/AuthContext';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/blanketRunService';
import { formatDateTime } from '../lib/format';
import type { NotificationItem } from '../types';
import { toast } from 'sonner';

const ROLE_OPTIONS: { key: PreviewActorKey; label: string; route: string }[] = [
  { key: 'admin', label: 'Admin (NGO)', route: '/admin/dashboard' },
  { key: 'donorKunal', label: 'Donor — Kunal Patil', route: '/dashboard' },
  { key: 'volunteer1', label: 'Volunteer — Aarav Mehta', route: '/dashboard' },
  { key: 'volunteer2', label: 'Volunteer 2 — Priya Nair', route: '/dashboard' },
  { key: 'shelterHope', label: 'Shelter — Hope Shelter', route: '/dashboard' },
];

export function DashboardHeader({
  onOpenMobileMenu,
  unreadCountOverride,
}: {
  onOpenMobileMenu: () => void;
  unreadCountOverride?: number;
}) {
  const {
    activeActor,
    isRealAdmin,
    previewActorKey,
    setPreviewActorKey,
    logout,
  } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);

  const bellRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const roleRef = useRef<HTMLDivElement>(null);

  const unreadCount =
    unreadCountOverride ?? notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    if (!activeActor) {
      setNotifications([]);
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const items = await listNotifications(activeActor.uid);
        if (active) setNotifications(items);
      } catch {
        // Ignore transient notification load issues
      }
    };
    void load();
    const timer = window.setInterval(load, 25000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [activeActor]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) setRoleOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.notificationId === id ? { ...n, isRead: true } : n)));
    } catch {
      toast.error('Could not mark notification as read.');
    }
  };

  const handleMarkAll = async () => {
    if (!activeActor) return;
    try {
      await markAllNotificationsRead(activeActor.uid);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      toast.success('All notifications marked read.');
    } catch {
      toast.error('Failed to update notifications.');
    }
  };

  const handleSwitchRole = (key: PreviewActorKey, route: string) => {
    setPreviewActorKey(key);
    setRoleOpen(false);
    navigate(route);
    toast.success(`Switched active view to ${ROLE_OPTIONS.find((r) => r.key === key)?.label}`);
  };

  const handleLogout = async () => {
    setNotifications([]);
    setBellOpen(false);
    setMenuOpen(false);
    setRoleOpen(false);
    await logout();
    navigate('/', { replace: true });
  };

  const initial = (activeActor?.fullName || 'U').charAt(0).toUpperCase();
  const displayName = activeActor?.fullName?.split(' ')[0] || 'User';

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E2E8F0]/80 bg-white/95 px-4 backdrop-blur md:px-7">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-xl p-2 text-[#0F172A] hover:bg-[#F1F5F9] lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        {isRealAdmin && (
          <div className="relative" ref={roleRef}>
            <button
              type="button"
              onClick={() => setRoleOpen((o) => !o)}
              className="flex items-center gap-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-bold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE] whitespace-nowrap shrink-0"
            >
              <Repeat className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">View Role:</span>
              <span>{ROLE_OPTIONS.find((r) => r.key === previewActorKey)?.label}</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {roleOpen && (
              <div className="absolute left-0 top-11 z-40 w-60 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl">
                <p className="px-3 py-1.5 text-[11px] font-bold text-[#64748B]">
                  Test Complete Workflow
                </p>
                {ROLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleSwitchRole(opt.key, opt.route)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold transition-colors ${
                      previewActorKey === opt.key
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#0F172A] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {/* Notifications Bell */}
        <div className="relative" ref={bellRef}>
          <button
            type="button"
            onClick={() => setBellOpen((o) => !o)}
            className="relative flex h-10 w-10 items-center justify-center rounded-xl text-[#334155] transition-colors hover:bg-[#F1F5F9]"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-extrabold text-white tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="absolute right-0 top-12 z-40 w-80 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                <h4 className="font-display text-sm font-bold text-[#0F172A]">Notifications</h4>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAll}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all
                  </button>
                )}
              </div>
              <div className="max-h-80 divide-y divide-[#F1F5F9] overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs font-medium text-[#64748B]">
                    No notifications yet.
                  </p>
                ) : (
                  notifications.slice(0, 8).map((n) => (
                    <button
                      key={n.notificationId}
                      type="button"
                      onClick={() => handleMarkRead(n.notificationId)}
                      className={`block w-full px-4 py-3 text-left transition-colors hover:bg-[#F8FAFC] ${
                        n.isRead ? 'bg-white' : 'bg-[#EFF6FF]/60'
                      }`}
                    >
                      <p className="text-xs font-bold text-[#0F172A]">{n.title}</p>
                      <p className="mt-0.5 text-xs text-[#475569]">{n.message}</p>
                      <p className="mt-1 text-[11px] font-medium text-[#94A3B8]">
                        {formatDateTime(n.createdAt)}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Avatar Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex items-center gap-2.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] py-1 pl-1 pr-3 transition-colors hover:bg-[#F1F5F9]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0F172A] text-sm font-extrabold text-white">
              {initial}
            </span>
            <span className="max-w-[120px] truncate text-sm font-bold text-[#0F172A]">
              {displayName}
            </span>
            <ChevronDown className="h-4 w-4 text-[#64748B]" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-12 z-40 w-52 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl">
              <div className="border-b border-[#F1F5F9] px-3 py-2">
                <p className="truncate text-xs font-extrabold text-[#0F172A]">
                  {activeActor?.fullName}
                </p>
                <p className="text-[11px] font-semibold capitalize text-[#64748B]">
                  {activeActor?.role?.replace('_', ' ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  navigate(activeActor?.role === 'ngo_admin' ? '/admin/dashboard/profile' : '/dashboard/profile');
                }}
                className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#334155] hover:bg-[#F1F5F9]"
              >
                <UserIcon className="h-4 w-4" />
                Profile
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#DC2626] hover:bg-[#FEF2F2]"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
