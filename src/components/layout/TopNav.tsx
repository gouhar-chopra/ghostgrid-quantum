import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { APP_NAME, APP_VERSION } from '@/src/constants';
import { useAuth } from '@/src/contexts/AuthContext';
import { useGhostGrid } from '@/src/contexts/GhostGridContext';
import { BrandMark } from '@/src/components/common/BrandMark';
import { NotificationsPanel } from '@/src/components/layout/NotificationsPanel';
import { SearchModal } from '@/src/components/layout/SearchModal';
import type { AppPage } from '@/src/types';

const NAV_ITEMS: Array<{ id: AppPage; label: string }> = [
  { id: 'dashboard', label: 'Overview' },
  { id: 'sessions', label: 'Decoy Sessions' },
  { id: 'logs', label: 'Activity Logs' },
  { id: 'intelligence', label: 'Threat Intel' },
  { id: 'reports', label: 'Reports' },
  { id: 'health', label: 'System Health' },
];

export function TopNav() {
  const { profile, user, logout } = useAuth();
  const { page, navigate, notifications, sessions, terminalPaused } = useGhostGrid();

  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const hasLiveSession = sessions.some((s) => s.status === 'Active' || s.status === 'Monitoring');
  const displayStatus = terminalPaused
    ? 'PAUSED'
    : hasLiveSession
      ? 'DECOY ACTIVE'
      : 'DECOY READY';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const displayName = profile?.displayName || user?.displayName || 'Analyst';
  const email = profile?.email || user?.email || '';

  return (
    <>
      <header className="sticky top-0 z-40 h-14 bg-[#101722]/95 backdrop-blur border-b border-[#263345]">
        <div className="max-w-[1600px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Left: Brand & Version */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20C997] rounded"
            >
              <BrandMark size={26} />
              <span className="font-semibold text-[15px] tracking-tight text-[#E7EDF5] whitespace-nowrap">
                {APP_NAME}
              </span>
            </button>
            <span className="hidden sm:inline font-mono text-[11px] text-[#657386] whitespace-nowrap">
              {APP_VERSION}
            </span>
          </div>

          {/* Center: Navigation Links */}
          <nav className="hidden xl:flex items-center gap-1" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active =
                page === item.id || (item.id === 'sessions' && page === 'session-details');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`px-3 py-1.5 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[#E7EDF5] bg-[#1B2635]'
                      : 'text-[#8996A8] hover:text-[#E7EDF5] hover:bg-[#151E2B]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Status + Utility Actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className={`hidden md:flex items-center gap-1.5 text-[11px] font-mono tracking-wider font-medium whitespace-nowrap ${
                terminalPaused
                  ? 'text-[#F5A623]'
                  : hasLiveSession
                    ? 'text-[#20C997]'
                    : 'text-[#8996A8]'
              }`}
              title="Controlled simulation status"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{displayStatus}</span>
            </div>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search sessions, logs, and reports"
              className="p-2 text-[#8996A8] hover:text-[#E7EDF5] hover:bg-[#1B2635] rounded-md transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label="Open notifications"
                className="relative p-2 text-[#8996A8] hover:text-[#E7EDF5] hover:bg-[#1B2635] rounded-md transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EF6464] text-[#0B0F16] font-mono text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              <NotificationsPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
            </div>

            {/* Profile Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                aria-label="Account menu"
                className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-md hover:bg-[#1B2635] transition-colors cursor-pointer"
              >
                <div className="w-7 h-7 rounded-full bg-[#1B2635] border border-[#263345] flex items-center justify-center overflow-hidden text-[#20C997] shrink-0">
                  {profile?.photoURL ? (
                    <img
                      src={profile.photoURL}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-3.5 h-3.5" />
                  )}
                </div>
                <span className="hidden sm:inline text-xs font-medium text-[#E7EDF5] max-w-[110px] truncate">
                  {displayName}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-[#151E2B] border border-[#263345] rounded-lg shadow-2xl overflow-hidden z-50">
                  <div className="px-3.5 py-3 border-b border-[#263345]">
                    <p className="text-sm font-medium text-[#E7EDF5] truncate">{displayName}</p>
                    <p className="text-xs text-[#657386] truncate">{email}</p>
                  </div>
                  <div className="p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('settings');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#8996A8] hover:text-[#E7EDF5] hover:bg-[#1B2635] rounded-md transition-colors cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      Settings
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setProfileOpen(false);
                        await logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#EF6464] hover:bg-[#EF6464]/10 rounded-md transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="xl:hidden p-2 text-[#8996A8] hover:text-[#E7EDF5] hover:bg-[#1B2635] rounded-md cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Tablet/Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden bg-[#101722] border-b border-[#263345] px-4 py-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const active =
                page === item.id || (item.id === 'sessions' && page === 'session-details');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigate(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'text-[#E7EDF5] bg-[#1B2635]'
                      : 'text-[#8996A8] hover:text-[#E7EDF5] hover:bg-[#151E2B]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                navigate('settings');
                setMobileMenuOpen(false);
              }}
              className={`w-full text-left px-3 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                page === 'settings'
                  ? 'text-[#E7EDF5] bg-[#1B2635]'
                  : 'text-[#8996A8] hover:text-[#E7EDF5] hover:bg-[#151E2B]'
              }`}
            >
              Settings
            </button>
          </div>
        )}
      </header>

      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
