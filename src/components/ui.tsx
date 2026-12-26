import React from 'react';
import { X, AlertCircle, CheckCircle2, Clock, ShieldOff, Ban, Package } from 'lucide-react';

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.07]">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F4F7FB]">
          {title}
        </h1>
        {subtitle && <p className="mt-1.5 text-sm text-[#8B9AAF] max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function KpiMetric({
  label,
  value,
  meta,
  accent,
}: {
  label: string;
  value: string | number;
  meta?: string;
  accent?: 'teal' | 'green' | 'amber' | 'red' | 'default';
}) {
  const accentColor =
    accent === 'teal'
      ? 'text-[#19D3C5]'
      : accent === 'green'
      ? 'text-[#22C55E]'
      : accent === 'amber'
      ? 'text-[#F59E0B]'
      : accent === 'red'
      ? 'text-[#EF4444]'
      : 'text-[#F4F7FB]';

  return (
    <div className="rounded-xl bg-[#172336] border border-white/[0.07] p-5">
      <p className="text-xs font-medium text-[#8B9AAF]">{label}</p>
      <p className={`mt-2 font-display text-3xl font-semibold tracking-tight tabular-nums ${accentColor}`}>
        {value}
      </p>
      {meta && <p className="mt-1.5 text-xs text-[#8B9AAF] tabular-nums">{meta}</p>}
    </div>
  );
}

export function StatusText({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const label = normalized.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  let color = 'text-[#8B9AAF]';
  let Icon = Clock;

  if (['active', 'present', 'operational', 'returned', 'good', 'approved', 'issued'].includes(normalized)) {
    color = normalized === 'issued' ? 'text-[#54E8F2]' : 'text-[#22C55E]';
    Icon = CheckCircle2;
  } else if (['late', 'pending', 'maintenance', 'partial_return', 'minor_wear'].includes(normalized)) {
    color = 'text-[#F59E0B]';
    Icon = Clock;
  } else if (['blocked', 'overdue', 'absent', 'damaged', 'rejected'].includes(normalized)) {
    color = 'text-[#EF4444]';
    Icon = normalized === 'blocked' ? ShieldOff : AlertCircle;
  } else if (['inactive', 'retired', 'unassigned'].includes(normalized)) {
    color = 'text-[#8B9AAF]';
    Icon = Ban;
  } else if (normalized === 'checked_out') {
    color = 'text-[#54E8F2]';
    Icon = CheckCircle2;
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl bg-[#101827] border border-white/[0.06] py-14 px-6 text-center">
      <div className="mx-auto mb-3.5 flex h-11 w-11 items-center justify-center rounded-lg bg-[#172336] text-[#19D3C5]">
        {icon || <Package className="h-5 w-5" />}
      </div>
      <h3 className="font-display text-base font-semibold text-[#F4F7FB]">{title}</h3>
      <p className="mt-1 text-sm text-[#8B9AAF] max-w-md mx-auto">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2.5 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 rounded-lg skeleton-shimmer" />
      ))}
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060A12]/80 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="labtrack-modal-title"
    >
      <div className={`w-full ${maxWidth} rounded-xl bg-[#172336] border border-white/[0.1] shadow-2xl shadow-black/50 animate-fade-in-up my-auto`}>
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-white/[0.07]">
          <div>
            <h2 id="labtrack-modal-title" className="font-display text-lg font-semibold text-[#F4F7FB]">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#8B9AAF]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#8B9AAF] hover:text-[#F4F7FB] hover:bg-white/[0.05] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6 max-h-[78vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#172336] to-[#101827] text-[#8B9AAF] ${className}`}
      >
        <Package className="h-7 w-7 text-[#19D3C5]/70 mb-1.5" />
        {fallbackTitle && <span className="text-xs px-3 text-center truncate max-w-full">{fallbackTitle}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function InputField({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[#CBD5E1]">
        {label} {required && <span className="text-[#19D3C5]">*</span>}
      </span>
      {children}
      {error && <span className="block text-xs text-[#EF4444]">{error}</span>}
    </label>
  );
}

export const inputCls =
  'w-full rounded-lg bg-[#101827] border border-white/[0.1] px-3.5 py-2.5 text-sm text-[#F4F7FB] placeholder:text-[#64748B] focus:border-[#19D3C5] transition-colors';

export const btnPrimaryCls =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#19D3C5] px-4 py-2.5 text-sm font-semibold text-[#0A101B] hover:bg-[#54E8F2] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const btnSecondaryCls =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#1C2B40] border border-white/[0.09] px-4 py-2.5 text-sm font-medium text-[#F4F7FB] hover:bg-[#253852] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer';

export const btnGhostCls =
  'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-[#8B9AAF] hover:text-[#F4F7FB] hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer';
