import { useState, type ReactNode } from 'react';
import {
  Box,
  Home,
  LayoutDashboard,
  LogOut,
  Package,
  ShieldCheck,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { DashboardHeader } from '../components/DashboardHeader';
import { useAuth } from '../context/AuthContext';

const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/dashboard/donations', label: 'Donations', icon: ShieldCheck },
  { to: '/admin/dashboard/inventory', label: 'Inventory', icon: Box },
  { to: '/admin/dashboard/requests', label: 'Shelter Requests', icon: Home },
  { to: '/admin/dashboard/tasks', label: 'Volunteer Tasks', icon: Users },
  { to: '/admin/dashboard/distributions', label: 'Distributions', icon: Package },
];

export function AdminDashboardLayout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0F172A] px-3.5 py-6 text-white">
      <div className="flex items-center justify-between px-2 pb-7">
        <NavLink to="/admin/dashboard" className="mx-auto block">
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

      <nav className="flex-1 space-y-1.5" aria-label="Admin Navigation">
        {ADMIN_NAV.map((item) => {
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
      </nav>

      <div className="mt-6 space-y-1.5 border-t border-white/10 pt-4">
        <NavLink
          to="/admin/dashboard/profile"
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors ${
              isActive
                ? 'bg-[#1D5BF5] text-white'
                : 'text-[#CBD5E1] hover:bg-[#1E293B] hover:text-white'
            }`
          }
        >
          <UserIcon className="h-[18px] w-[18px] shrink-0" />
          <span>Profile</span>
        </NavLink>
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
      {/* Desktop Sidebar */}
      <aside className="hidden w-[228px] shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[248px] shrink-0 shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-[#0F172A]/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[1320px] flex-1 p-4 md:p-7">{children}</main>
      </div>
    </div>
  );
}
