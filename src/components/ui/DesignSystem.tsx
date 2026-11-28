import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  X,
} from 'lucide-react';

export const CrescentCrest: React.FC<{ size?: number }> = ({ size = 34 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <circle cx="20" cy="20" r="19" fill="#F1EDFD" stroke="#7050E8" strokeWidth="1.5" />
    <path
      d="M20 9L22.2 13.5L27 14.2L23.5 17.6L24.3 22.4L20 20.1L15.7 22.4L16.5 17.6L13 14.2L17.8 13.5L20 9Z"
      fill="#F59E0B"
    />
    <path
      d="M9 21.5C12.5 20.2 16.5 20.8 20 23.2C23.5 20.8 27.5 20.2 31 21.5V29.5C27.5 28.2 23.5 28.8 20 31.2C16.5 28.8 12.5 28.2 9 29.5V21.5Z"
      fill="#4933A8"
    />
  </svg>
);

export const AvatarBadge: React.FC<{
  initials: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ initials, color = '#7050E8', size = 'md' }) => {
  const dims =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
        ? 'w-14 h-14 text-lg'
        : 'w-10 h-10 text-sm';
  return (
    <div
      className={`${dims} rounded-full flex items-center justify-center font-semibold text-white shrink-0 shadow-xs`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
};

export const SurfaceCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  tone?: 'white' | 'peach' | 'lavender' | 'green' | 'linen';
}> = ({ children, className = '', onClick, tone = 'white' }) => {
  const bg =
    tone === 'peach'
      ? 'bg-[#FFF5EC] border-[#F5D8C5]'
      : tone === 'lavender'
        ? 'bg-[#F4F0FD] border-[#E1D8FA]'
        : tone === 'green'
          ? 'bg-[#EEF9F2] border-[#CBEAD6]'
          : tone === 'linen'
            ? 'bg-[#F4EFE6] border-[#E5DDD0]'
            : 'bg-white border-[#EAE3D8]';

  const interactive = onClick
    ? 'cursor-pointer active:scale-[0.99] transition-transform hover:border-[#7050E8]/40'
    : '';

  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border shadow-[0_2px_10px_rgba(34,31,30,0.04)] ${bg} ${interactive} ${className}`}
    >
      {children}
    </div>
  );
};

export const CircularProgressRing: React.FC<{
  percent: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  label?: string;
  sublabel?: string;
}> = ({
  percent,
  size = 76,
  strokeWidth = 7,
  color = '#7050E8',
  trackColor = '#ECE7F9',
  label,
  sublabel,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="inline-flex flex-col items-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-label={`${clamped}% ${label ?? ''}`}>
          <circle cx={size / 2} cy={size / 2} r={r} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span className="text-base font-bold text-[#221F1E]">{clamped}%</span>
          {sublabel && <span className="text-[10px] text-[#726A66] mt-0.5">{sublabel}</span>}
        </div>
      </div>
      {label && <span className="text-xs font-medium text-[#726A66] mt-1.5">{label}</span>}
    </div>
  );
};

export const SegmentedTabs: React.FC<{
  tabs: { id: string; label: string; badge?: number | string }[];
  activeId: string;
  onChange: (id: string) => void;
  variant?: 'pill' | 'underline';
}> = ({ tabs, activeId, onChange, variant = 'pill' }) => {
  if (variant === 'underline') {
    return (
      <div className="flex items-center gap-1 border-b border-[#EAE3D8] overflow-x-auto no-scrollbar">
        {tabs.map((t) => {
          const active = t.id === activeId;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChange(t.id)}
              className={`px-3 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors flex items-center gap-1.5 ${
                active
                  ? 'border-[#7050E8] text-[#7050E8]'
                  : 'border-transparent text-[#726A66] hover:text-[#221F1E]'
              }`}
            >
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#F1EDFD] text-[#7050E8]">
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-[#F4EFE6] border border-[#EAE3D8] overflow-x-auto no-scrollbar">
      {tabs.map((t) => {
        const active = t.id === activeId;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={`flex-1 min-w-fit px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center justify-center gap-1.5 ${
              active
                ? 'bg-[#7050E8] text-white shadow-xs'
                : 'text-[#726A66] hover:text-[#221F1E]'
            }`}
          >
            <span>{t.label}</span>
            {t.badge !== undefined && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  active ? 'bg-white/20 text-white' : 'bg-white text-[#7050E8]'
                }`}
              >
                {t.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export const StatusChip: React.FC<{
  label: string;
  tone?: 'green' | 'red' | 'amber' | 'purple' | 'neutral';
  icon?: React.ReactNode;
}> = ({ label, tone = 'neutral', icon }) => {
  const styles =
    tone === 'green'
      ? 'bg-[#E9F7EF] text-[#1F7A44] border-[#C6EBD5]'
      : tone === 'red'
        ? 'bg-[#FEECEE] text-[#C82834] border-[#F8CBD0]'
        : tone === 'amber'
          ? 'bg-[#FEF5E4] text-[#B26B09] border-[#F7DFB2]'
          : tone === 'purple'
            ? 'bg-[#F1EDFD] text-[#5B3FD4] border-[#DCD3FA]'
            : 'bg-[#F4EFE6] text-[#5C5552] border-[#E5DDD0]';

  const defaultIcon =
    icon ??
    (tone === 'green' ? (
      <CheckCircle2 className="w-3 h-3 shrink-0" />
    ) : tone === 'red' ? (
      <AlertCircle className="w-3 h-3 shrink-0" />
    ) : tone === 'amber' ? (
      <Clock className="w-3 h-3 shrink-0" />
    ) : null);

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${styles}`}
    >
      {defaultIcon}
      <span>{label}</span>
    </span>
  );
};

export const BottomSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#FAF7F2] rounded-t-3xl sm:rounded-3xl border border-[#EAE3D8] shadow-2xl max-h-[88vh] flex flex-col animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
          <div className="w-10 h-1 rounded-full bg-[#D5CCC0]" />
        </div>
        <div className="px-5 py-3.5 border-b border-[#EAE3D8] flex items-start justify-between gap-3 bg-white rounded-t-3xl">
          <div>
            <h3 className="text-base font-bold text-[#221F1E]">{title}</h3>
            {subtitle && <p className="text-xs text-[#726A66] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-[#F4EFE6] flex items-center justify-center text-[#5C5552] hover:bg-[#EAE3D8]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto space-y-4 pb-8">{children}</div>
      </div>
    </div>
  );
};

export const SwipeCarousel: React.FC<{
  items: React.ReactNode[];
  title?: string;
  onViewAll?: () => void;
}> = ({ items, title, onViewAll }) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const scrollTo = (idx: number) => {
    const clamped = Math.max(0, Math.min(items.length - 1, idx));
    setActiveIndex(clamped);
    const el = scrollerRef.current;
    if (el) {
      el.scrollTo({
        left: clamped * el.clientWidth,
        behavior: 'smooth',
      });
    }
  };

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeIndex && idx >= 0 && idx < items.length) {
      setActiveIndex(idx);
    }
  };

  if (items.length === 0) return null;

  return (
    <div className="space-y-2.5">
      {(title || onViewAll) && (
        <div className="flex items-center justify-between">
          {title && <h3 className="text-sm font-bold text-[#221F1E]">{title}</h3>}
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="text-xs font-semibold text-[#7050E8]"
            >
              View All →
            </button>
          )}
        </div>
      )}

      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 scroll-smooth"
      >
        {items.map((node, i) => (
          <div key={i} className="snap-center shrink-0 w-full px-0.5">
            {node}
          </div>
        ))}
      </div>

      {items.length > 1 && (
        <div className="flex justify-center gap-1.5">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Slide ${i + 1}`}
              onClick={() => scrollTo(i)}
              className={`h-1.5 rounded-full transition-all ${
                i === activeIndex ? 'w-5 bg-[#7050E8]' : 'w-1.5 bg-[#D8CFC3]'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <SurfaceCard className="p-6 text-center space-y-2.5">
    <div className="w-12 h-12 rounded-2xl bg-[#F4EFE6] text-[#7050E8] flex items-center justify-center mx-auto">
      {icon}
    </div>
    <h4 className="text-sm font-bold text-[#221F1E]">{title}</h4>
    <p className="text-xs text-[#726A66] max-w-xs mx-auto">{description}</p>
    {action && <div className="pt-1">{action}</div>}
  </SurfaceCard>
);
