import type { MembershipBadge } from '../types';

const MEMBERSHIP_STYLES: Record<MembershipBadge, { label: string; classes: string; dot: string }> = {
  active: {
    label: 'Active',
    classes: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/15',
    dot: 'bg-emerald-500',
  },
  expiring_soon: {
    label: 'Expiring Soon',
    classes: 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20',
    dot: 'bg-amber-500',
  },
  due_today: {
    label: 'Due Today',
    classes: 'bg-orange-50 text-orange-700 ring-1 ring-orange-600/20',
    dot: 'bg-orange-500',
  },
  overdue: {
    label: 'Overdue',
    classes: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20',
    dot: 'bg-rose-500',
  },
  pending: {
    label: 'Pending',
    classes: 'bg-sky-50 text-sky-700 ring-1 ring-sky-600/20',
    dot: 'bg-sky-500',
  },
  cancelled: {
    label: 'Cancelled',
    classes: 'bg-slate-100 text-slate-600 ring-1 ring-slate-500/15',
    dot: 'bg-slate-400',
  },
};

export function MembershipStatusBadge({ status }: { status: MembershipBadge }) {
  const s = MEMBERSHIP_STYLES[status] ?? MEMBERSHIP_STYLES.pending;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.classes}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function StageBadge({ stage }: { stage: string }) {
  const styles: Record<string, string> = {
    'T-5': 'bg-sky-50 text-sky-700 ring-1 ring-sky-600/20',
    'T-2': 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20',
    'T-0': 'bg-orange-50 text-orange-700 ring-1 ring-orange-600/20',
    OVERDUE: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20',
  };
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${styles[stage] ?? 'bg-slate-100 text-slate-700'}`}>
      {stage}
    </span>
  );
}

export function WebhookStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    processed: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
    ignored_duplicate: 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20',
    rejected: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20',
    failed: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20',
    sent: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
    paid: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
    created: 'bg-sky-50 text-sky-700 ring-1 ring-sky-600/20',
  };
  const label = status.replace(/_/g, ' ');
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${map[status] ?? 'bg-slate-100 text-slate-600'}`}>
      {label}
    </span>
  );
}
