import React, { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useSchool } from '@/context/SchoolContext';
import { hasRole } from '@/services/authService';
import { NotificationItem } from '@/types/domain';
import { AvatarBadge, BottomSheet, CrescentCrest, StatusChip } from '@/components/ui/DesignSystem';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

interface AppShellProps {
  title: string;
  subtitle?: string;
  canGoBack?: boolean;
  onBack?: () => void;
  navItems: NavItem[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  rightSlot?: React.ReactNode;
  onNotificationClick?: (notification: NotificationItem) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  title,
  subtitle,
  canGoBack,
  onBack,
  navItems,
  activeTab,
  onTabChange,
  rightSlot,
  onNotificationClick,
  children,
}) => {
  const {
    db,
    actor,
    coordinatorSubView,
    setCoordinatorSubView,
    switchDemoUser,
    resetDemoDatabase,
    markNotificationRead,
    toasts,
    dismissToast,
  } = useSchool();

  const [showRoleSwitcher, setShowRoleSwitcher] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const myNotifications = db.notifications.filter((n) => n.userId === actor.id);
  const unreadCount = myNotifications.filter((n) => !n.read).length;
  const isCoordAndTeacher = hasRole(actor, 'coordinator') && hasRole(actor, 'teacher');

  const demoUsers = [
    { id: 'parent-sarah', roleTag: 'Parent Portal', desc: 'Sarah Ali • Children: Aarav (VII-A), Meera (II-B)' },
    { id: 'teacher-karthik', roleTag: 'Teacher Portal', desc: 'Mr. Karthik • Maths (VII-A, VII-B, VIII-A)' },
    { id: 'incharge-priya', roleTag: 'Teacher + Class In-Charge', desc: 'Mrs. Priya Meena • In-Charge VII-A' },
    { id: 'coordinator-aravind', roleTag: 'Coordinator + Teacher', desc: 'Mr. Aravind • Role Toggle Enabled' },
    { id: 'principal-rajendran', roleTag: 'Principal Portal', desc: 'Dr. Rajendran • Full School Governance' },
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#221F1E] flex flex-col lg:flex-row">
      {/* Desktop Adaptive Sidebar (matching 02_parent_portal_dashboard_reference) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#EAE3D8] px-4 py-5 justify-between z-30">
        <div className="space-y-5">
          <div className="flex items-center gap-2.5 px-2">
            <CrescentCrest size={38} />
            <div>
              <p className="text-sm font-extrabold text-[#221F1E] leading-tight">
                {db.config.name}
              </p>
              <p className="text-[11px] text-[#726A66]">{db.config.academicYear} • {db.config.termLabel}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowRoleSwitcher(true)}
            className="w-full p-2.5 rounded-2xl bg-[#FAF7F2] border border-[#EAE3D8] flex items-center gap-2.5 text-left hover:border-[#7050E8]/50 transition-colors"
          >
            <AvatarBadge initials={actor.avatarInitials} color={actor.avatarColor} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold truncate">{actor.name}</p>
              <p className="text-[11px] text-[#7050E8] font-medium truncate">{actor.designation}</p>
            </div>
            <Users className="w-3.5 h-3.5 text-[#726A66]" />
          </button>

          {isCoordAndTeacher && (
            <div className="p-1 rounded-xl bg-[#F4EFE6] border border-[#EAE3D8] grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setCoordinatorSubView('coordinator')}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  coordinatorSubView === 'coordinator'
                    ? 'bg-[#7050E8] text-white'
                    : 'text-[#726A66]'
                }`}
              >
                Coordinator
              </button>
              <button
                type="button"
                onClick={() => setCoordinatorSubView('teacher')}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  coordinatorSubView === 'teacher' ? 'bg-[#7050E8] text-white' : 'text-[#726A66]'
                }`}
              >
                Teacher
              </button>
            </div>
          )}

          <nav className="space-y-1" aria-label="Sidebar navigation">
            {navItems.map((item) => {
              const active = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    active
                      ? 'bg-[#F1EDFD] text-[#7050E8]'
                      : 'text-[#5C5552] hover:bg-[#FAF7F2]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-2 py-0.5 text-[10px] rounded-full bg-[#DC3F4A] text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-[#EAE3D8]">
          <button
            type="button"
            onClick={() => setShowRoleSwitcher(true)}
            className="w-full py-2 px-3 rounded-xl bg-[#F4EFE6] text-xs font-semibold text-[#221F1E] hover:bg-[#EAE3D8] flex items-center justify-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5 text-[#7050E8]" />
            Switch Account
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Top Mobile-First App Header */}
        <header className="sticky top-0 z-20 bg-[#FAF7F2]/95 backdrop-blur-md border-b border-[#EAE3D8] px-4 py-3">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {canGoBack && onBack ? (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Go back"
                  className="w-9 h-9 rounded-full bg-white border border-[#EAE3D8] flex items-center justify-center text-[#221F1E] active:scale-95 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              ) : (
                <div className="lg:hidden shrink-0">
                  <CrescentCrest size={34} />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-base font-extrabold text-[#221F1E] truncate">{title}</h1>
                {subtitle && <p className="text-[11px] text-[#726A66] truncate">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {rightSlot}
              <button
                type="button"
                onClick={() => setShowRoleSwitcher(true)}
                aria-label="Switch Role Portal"
                className="lg:hidden px-2.5 py-1.5 rounded-full bg-[#F1EDFD] text-[#7050E8] text-[11px] font-bold flex items-center gap-1 border border-[#DCD3FA]"
              >
                <Users className="w-3.5 h-3.5" />
                <span className="max-w-[74px] truncate">
                  {actor.primaryRole === 'class_in_charge'
                    ? 'In-Charge'
                    : actor.primaryRole.charAt(0).toUpperCase() + actor.primaryRole.slice(1)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowNotifications(true)}
                aria-label="Notifications"
                className="relative w-9 h-9 rounded-full bg-white border border-[#EAE3D8] flex items-center justify-center text-[#221F1E]"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#DC3F4A] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Mobile Coordinator / Teacher Dual-Role Switcher Bar */}
          {isCoordAndTeacher && (
            <div className="lg:hidden max-w-3xl mx-auto mt-2.5 p-1 rounded-xl bg-[#F4EFE6] border border-[#EAE3D8] grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setCoordinatorSubView('coordinator')}
                className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                  coordinatorSubView === 'coordinator'
                    ? 'bg-[#7050E8] text-white shadow-xs'
                    : 'text-[#726A66]'
                }`}
              >
                Coordinator Duties
              </button>
              <button
                type="button"
                onClick={() => setCoordinatorSubView('teacher')}
                className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                  coordinatorSubView === 'teacher' ? 'bg-[#7050E8] text-white shadow-xs' : 'text-[#726A66]'
                }`}
              >
                My Teacher Portal
              </button>
            </div>
          )}
        </header>

        {/* Scrollable Body */}
        <main className="flex-1 px-4 py-4 pb-24 lg:pb-8">
          <div className="max-w-3xl mx-auto space-y-4 animate-card-in">{children}</div>
        </main>

        {/* Bottom Tab Bar (Mobile-First, Safe-Area Aware) */}
        <nav
          aria-label="Primary bottom navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#EAE3D8] px-2 pt-1.5 pb-[max(8px,env(safe-area-inset-bottom))]"
        >
          <div className="max-w-md mx-auto flex items-center justify-around">
            {navItems.map((item) => {
              const active = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative flex flex-col items-center justify-center min-w-[58px] py-1 px-1.5 rounded-xl transition-colors ${
                    active ? 'text-[#7050E8]' : 'text-[#726A66]'
                  }`}
                >
                  <div
                    className={`p-1.5 rounded-xl transition-colors ${
                      active ? 'bg-[#F1EDFD]' : 'bg-transparent'
                    }`}
                  >
                    {item.icon}
                  </div>
                  <span className={`text-[10px] mt-0.5 ${active ? 'font-bold' : 'font-medium'}`}>
                    {item.label}
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute top-0.5 right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#DC3F4A] text-white text-[9px] font-bold flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Toast Stack */}
      <div className="fixed top-16 right-4 z-50 space-y-2 max-w-xs w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            onClick={() => dismissToast(t.id)}
            className={`pointer-events-auto px-3.5 py-2.5 rounded-2xl shadow-lg border text-xs font-semibold flex items-center justify-between gap-2 ${
              t.type === 'error'
                ? 'bg-[#FEECEE] border-[#F8CBD0] text-[#B4232E]'
                : t.type === 'info'
                  ? 'bg-[#F1EDFD] border-[#DCD3FA] text-[#4933A8]'
                  : 'bg-[#E9F7EF] border-[#C6EBD5] text-[#1F7A44]'
            }`}
          >
            <span>{t.text}</span>
          </div>
        ))}
      </div>

      {/* Account Switcher Bottom Sheet */}
      <BottomSheet
        open={showRoleSwitcher}
        onClose={() => setShowRoleSwitcher(false)}
        title="Switch Account"
        subtitle={db.config.name}
      >
        <div className="space-y-2.5">
          {demoUsers.map((du) => {
            const u = db.users.find((x) => x.id === du.id);
            if (!u) return null;
            const isCurrent = u.id === actor.id;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  switchDemoUser(u.id);
                  setShowRoleSwitcher(false);
                }}
                className={`w-full p-3 rounded-2xl border flex items-center gap-3 text-left transition-all ${
                  isCurrent
                    ? 'bg-[#F1EDFD] border-[#7050E8]'
                    : 'bg-white border-[#EAE3D8] hover:border-[#7050E8]/40'
                }`}
              >
                <AvatarBadge initials={u.avatarInitials} color={u.avatarColor} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#221F1E]">{du.roleTag}</span>
                    {isCurrent && <Check className="w-4 h-4 text-[#7050E8]" />}
                  </div>
                  <p className="text-xs text-[#726A66] truncate">{du.desc}</p>
                </div>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              resetDemoDatabase();
              setShowRoleSwitcher(false);
            }}
            className="w-full py-2.5 rounded-xl bg-[#F4EFE6] border border-[#EAE3D8] text-xs font-bold text-[#221F1E] flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#7050E8]" />
            Reset All Demo Data
          </button>
        </div>
      </BottomSheet>

      {/* Notifications Bottom Sheet */}
      <BottomSheet
        open={showNotifications}
        onClose={() => setShowNotifications(false)}
        title="Notifications"
        subtitle={`${unreadCount} unread updates`}
      >
        {myNotifications.length === 0 ? (
          <p className="text-xs text-[#726A66] text-center py-6">No notifications yet.</p>
        ) : (
          <div className="space-y-2.5">
            {myNotifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  markNotificationRead(n.id);
                  if (onNotificationClick) {
                    onNotificationClick(n);
                    setShowNotifications(false);
                  }
                }}
                className={`w-full text-left p-3.5 rounded-2xl border transition-colors ${
                  n.read ? 'bg-white border-[#EAE3D8]' : 'bg-[#F4F0FD] border-[#DCD3FA]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#221F1E]">{n.title}</span>
                  {!n.read && <span className="w-2 h-2 rounded-full bg-[#7050E8]" />}
                </div>
                <p className="text-xs text-[#726A66] mt-1">{n.body}</p>
              </button>
            ))}
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
