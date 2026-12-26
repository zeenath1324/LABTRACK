import React, { useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bell,
  CalendarCheck,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Radio,
  RotateCcw,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AppRoute, AppUser } from '../types/models';

interface NavGroup {
  label: string;
  items: {
    id: AppRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    roles: ('admin' | 'staff' | 'student')[];
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'staff'] },
      { id: 'my-portal', label: 'Student Portal', icon: Activity, roles: ['student'] },
      { id: 'scanner', label: 'RFID Scanner', icon: Radio, roles: ['admin', 'staff'] },
    ],
  },
  {
    label: 'Directory',
    items: [
      { id: 'students', label: 'Students', icon: Users, roles: ['admin', 'staff'] },
      { id: 'staff', label: 'Staff & Roles', icon: UserCheck, roles: ['admin'] },
      { id: 'rfid-cards', label: 'RFID Cards', icon: CreditCard, roles: ['admin', 'staff'] },
      { id: 'attendance', label: 'Attendance', icon: CalendarCheck, roles: ['admin', 'staff'] },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { id: 'equipment', label: 'Equipment', icon: Package, roles: ['admin', 'staff', 'student'] },
      { id: 'transactions', label: 'Issue & Requests', icon: ArrowLeftRight, roles: ['admin', 'staff'] },
      { id: 'returns', label: 'Returns', icon: RotateCcw, roles: ['admin', 'staff'] },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { id: 'reports', label: 'Reports', icon: BarChart3, roles: ['admin', 'staff'] },
      { id: 'notifications', label: 'Notifications', icon: Bell, roles: ['admin', 'staff', 'student'] },
      { id: 'settings', label: 'Settings', icon: Settings, roles: ['admin'] },
    ],
  },
];

const ROUTE_TITLES: Record<AppRoute, string> = {
  dashboard: 'Command Center',
  'my-portal': 'Student Portal',
  scanner: 'RFID Scanner Simulation',
  students: 'Student Directory',
  staff: 'Staff & Role Management',
  'rfid-cards': 'RFID Card Registry',
  attendance: 'Attendance Management',
  equipment: 'Equipment Inventory',
  transactions: 'Equipment Issue & Requests',
  returns: 'Equipment Return Desk',
  reports: 'Reports & Analytics',
  notifications: 'Notification Center',
  settings: 'System Settings',
};

export default function AppShell({
  user,
  route,
  unreadCount,
  onNavigate,
  onLogout,
  children,
}: {
  user: AppUser;
  route: AppRoute;
  unreadCount: number;
  onNavigate: (next: AppRoute) => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const initials = (user.displayName || user.email || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSelect = (id: AppRoute) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#101827] border-r border-white/[0.07]">
      <div className="flex h-16 items-center justify-between px-5 border-b border-white/[0.06] shrink-0">
        <button
          type="button"
          onClick={() => handleSelect(user.role === 'student' ? 'my-portal' : 'dashboard')}
          className="inline-flex items-center gap-2.5 cursor-pointer"
        >
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="28" height="28" rx="7" fill="#0A101B" stroke="#19D3C5" strokeWidth="1.75" />
            <circle cx="16" cy="16" r="7" stroke="#54E8F2" strokeWidth="1.5" strokeDasharray="3 3" />
            <circle cx="16" cy="16" r="2.75" fill="#19D3C5" />
          </svg>
          <span className="font-display text-lg font-bold tracking-tight text-[#F4F7FB]">
            LABTRACK
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden rounded-lg p-1.5 text-[#8B9AAF] hover:text-[#F4F7FB]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => {
          const visible = group.items.filter((item) => item.roles.includes(user.role));
          if (!visible.length) return null;
          return (
            <div key={group.label}>
              <p className="px-3 mb-2 text-[11px] font-medium text-[#64748B] tracking-wide">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {visible.map((item) => {
                  const Icon = item.icon;
                  const active = route === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#19D3C5]/12 text-[#54E8F2] font-medium'
                          : 'text-[#8B9AAF] hover:text-[#F4F7FB] hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'notifications' && unreadCount > 0 && (
                        <span className="text-xs font-mono tabular-nums text-[#54E8F2]">
                          {unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/[0.07] p-4 shrink-0">
        <div className="flex items-center gap-3">
          {user.photoUrl ? (
            <img
              src={user.photoUrl}
              alt={user.displayName}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg object-cover shrink-0 bg-[#172336]"
            />
          ) : (
            <div className="h-9 w-9 rounded-lg bg-[#172336] text-[#19D3C5] flex items-center justify-center font-display text-xs font-semibold shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-[#F4F7FB] truncate">{user.displayName}</p>
            <p className="text-xs text-[#8B9AAF] capitalize truncate">
              {user.role} · {user.department || 'Laboratory'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 text-[#8B9AAF] hover:text-[#EF4444] hover:bg-white/[0.04] transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0A101B] text-[#F4F7FB] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-[252px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-[#0A101B]/90 backdrop-blur-md border-b border-white/[0.07] px-4 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-2 text-[#8B9AAF] hover:text-[#F4F7FB] hover:bg-white/[0.05]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#8B9AAF] hidden sm:inline">LABTRACK</span>
              <span className="text-[#475569] hidden sm:inline">/</span>
              <span className="font-medium text-[#F4F7FB] truncate">{ROUTE_TITLES[route]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              aria-label="Open notifications"
              className="relative inline-flex items-center justify-center rounded-lg h-9 w-9 text-[#8B9AAF] hover:text-[#F4F7FB] hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#19D3C5] text-[#0A101B] text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {user.role !== 'student' ? (
              <button
                type="button"
                onClick={() => onNavigate('scanner')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#19D3C5] px-3.5 py-2 text-xs font-semibold text-[#0A101B] hover:bg-[#54E8F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Radio className="h-3.5 w-3.5" />
                <span>Open Scanner</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('equipment')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#19D3C5] px-3.5 py-2 text-xs font-semibold text-[#0A101B] hover:bg-[#54E8F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Package className="h-3.5 w-3.5" />
                <span>Browse Lab Gear</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto animate-fade-in-up">
          {children}
        </main>
      </div>
    </div>
  );
}
