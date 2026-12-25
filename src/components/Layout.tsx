import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  QrCode,
  MessageSquareText,
  Zap,
  Layers,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Dumbbell,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const navItems = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/members', label: 'Members', icon: Users },
  { to: '/dashboard/qr', label: 'QR Onboarding', icon: QrCode },
  { to: '/dashboard/whatsapp', label: 'WhatsApp Simulator', icon: MessageSquareText },
  { to: '/dashboard/automation', label: 'Reminders & Webhooks', icon: Zap },
  { to: '/dashboard/plans', label: 'Plans & Settings', icon: Layers },
];

export function DashboardLayout() {
  const { owner, gym, config, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-200">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm">
            <Dumbbell className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-extrabold tracking-tight text-white">FitKhata</div>
            <div className="text-[11px] font-medium text-slate-400">Gym SaaS &amp; WhatsApp</div>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Active Gym Tenant Pill */}
      <div className="mx-3 mb-4 rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold text-white">{gym?.name}</span>
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" title="Active tenant" />
        </div>
        <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-400">
          <span className="truncate font-mono">/{gym?.slug}</span>
          <span>{gym?.city}</span>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 px-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        <div className="pt-4">
          <a
            href={`/join/${gym?.slug ?? ''}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-xl border border-slate-800 px-3 py-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:bg-slate-900 hover:text-white"
          >
            <span>Open Public Join Form</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </a>
        </div>
      </nav>

      {/* Footer / Provider Status & Owner */}
      <div className="border-t border-slate-800 p-3">
        <div className="mb-2.5 flex items-center gap-1.5 px-2 text-[10px] font-medium uppercase tracking-wider text-slate-500">
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-400">
            WA: {config?.whatsappProvider ?? 'mock'}
          </span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-400">
            PAY: {config?.paymentProvider ?? 'mock'}
          </span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
            {config?.databaseDriver ?? 'sqlite'}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-slate-900 px-3 py-2.5">
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-white">{owner?.name}</div>
            <div className="truncate text-[11px] text-slate-400">{owner?.email}</div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="ml-2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-rose-400"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f7f8fa]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[85vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500 text-white">
              <Dumbbell className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold text-slate-900">{gym?.name ?? 'FitKhata'}</span>
          </div>
          <div className="w-8" />
        </header>

        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
