import { useState, type ReactNode } from 'react';
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  HeartHandshake,
  History,
  LayoutDashboard,
  LogOut,
  PackagePlus,
  PlusCircle,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { DashboardHeader } from '../components/DashboardHeader';
import { useAuth } from '../context/AuthContext';

export function UserDashboardLayout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { activeActor, logout } = useAuth();
  const navigate = useNavigate();

  const role = activeActor?.role || 'donor';

  const roleNav =
    role === 'volunteer'
      ? [
          { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
          { to: '/dashboard/available-tasks', label: 'Available Tasks', icon: ClipboardList },
          { to: '/dashboard/my-tasks', label: 'My Tasks', icon: Truck },
          { to: '/dashboard/task-history', label: 'Task History', icon: History },
        ]
      : role === 'shelter'
        ? [
            { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
            { to: '/dashboard/new-request', label: 'New Request', icon: PlusCircle },
            { to: '/dashboard/my-requests', label: 'My Requests', icon: ClipboardList },
            { to: '/dashboard/received-items', label: 'Received Items', icon: CheckCircle2 },
          ]
        : [
            { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
            { to: '/dashboard/new-donation', label: 'New Donation', icon: PackagePlus },
            { to: '/dashboard/my-donations', label: 'My Donations', icon: HeartHandshake },
          ];

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0F172A] px-3.5 py-6 text-white">
      <div className="flex items-center justify-between px-2 pb-7">
        <NavLink to="/dashboard" className="mx-auto block">
          <BrandLogo stacked size="md" light />
        </NavLink>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-[#1E293B] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1.5" aria-label="User Navigation">
        {roleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#1D5BF5] text-white shadow-sm'
                    : 'text-[#CBD5E1] hover:bg-[#1E293B] hover:text-white'
                }`
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        <NavLink
          to="/dashboard/notifications"
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[#1D5BF5] text-white shadow-sm'
                : 'text-[#CBD5E1] hover:bg-[#1E293B] hover:text-white'
            }`
          }
        >
          <Bell className="h-[18px] w-[18px] shrink-0" />
          <span>Notifications</span>
        </NavLink>

        <NavLink
          to="/dashboard/profile"
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[#1D5BF5] text-white shadow-sm'
                : 'text-[#CBD5E1] hover:bg-[#1E293B] hover:text-white'
            }`
          }
        >
          <UserIcon className="h-[18px] w-[18px] shrink-0" />
          <span>Profile</span>
        </NavLink>
      </nav>

      <div className="mt-6 border-t border-white/10 pt-4">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#CBD5E1] transition-colors hover:bg-[#1E293B] hover:text-white"
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F7FC]">
      <aside className="hidden w-[228px] shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[248px] shrink-0 shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-[#0F172A]/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[1180px] flex-1 p-4 md:p-7">{children}</main>
      </div>
    </div>
  );
}
