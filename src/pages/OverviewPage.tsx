import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Clock,
  Banknote,
  CreditCard,
  AlertTriangle,
  QrCode,
  MessageSquareText,
  Zap,
  ArrowRight,
  Copy,
  Check,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateIN, formatDateTimeIN, formatINR } from '../lib/format';
import { StageBadge } from '../components/StatusBadge';
import type { AuditLogItem, HisabSummary, ReminderCandidate } from '../types';

interface OverviewResponse {
  hisab: HisabSummary;
  allTimeHisab: HisabSummary;
  remindersPending: number;
  upcomingRenewals: ReminderCandidate[];
  recentPayments: Array<{
    id: string;
    paymentId: string;
    memberName: string;
    planName: string;
    amountPaise: number;
    method: string;
    paidAt: string;
  }>;
  recentAudit: AuditLogItem[];
  whatsappMessagesSent: number;
  joinUrl: string;
}

export function OverviewPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [scope, setScope] = useState<'this_month' | 'all' | 'today'>('this_month');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch<OverviewResponse>(`/api/admin/overview?scope=${scope}`)
      .then(setData)
      .catch(() => {});
  }, [scope]);

  const copyLink = async () => {
    if (!data?.joinUrl) return;
    await navigator.clipboard.writeText(data.joinUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (!data) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl bg-slate-200/80" />
          ))}
        </div>
      </div>
    );
  }

  const { hisab } = data;
  const total = hisab.totalRevenuePaise || 1;
  const cashPct = Math.round((hisab.cashCollectedPaise / total) * 100);
  const onlinePct = hisab.totalRevenuePaise > 0 ? 100 - cashPct : 0;

  const kpis = [
    {
      label: 'Active Members',
      value: String(hisab.activeMembers),
      sub: `${hisab.pendingOnboardingCount} pending join${hisab.pendingOnboardingCount === 1 ? '' : 's'}`,
      icon: Users,
      tint: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Expiring Soon (7d)',
      value: String(hisab.expiringIn7Days),
      sub: `${hisab.overdueCount} overdue`,
      icon: Clock,
      tint: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Cash Collected',
      value: formatINR(hisab.cashCollectedPaise),
      sub: hisab.scopeLabel,
      icon: Banknote,
      tint: 'bg-slate-100 text-slate-700',
    },
    {
      label: 'Online Collected',
      value: formatINR(hisab.onlineCollectedPaise),
      sub: hisab.scopeLabel,
      icon: CreditCard,
      tint: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'Pending Dues',
      value: formatINR(hisab.pendingDuesPaise),
      sub: `${hisab.overdueCount + hisab.dueTodayCount + hisab.pendingOnboardingCount} unpaid`,
      icon: AlertTriangle,
      tint: 'bg-rose-50 text-rose-600',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Dashboard Overview</h1>
          <p className="text-sm text-slate-500">Live Hisab, renewals &amp; WhatsApp automation for {hisab.gymName}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            {[
              { id: 'today' as const, label: 'Today' },
              { id: 'this_month' as const, label: 'This Month' },
              { id: 'all' as const, label: 'All Time' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setScope(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  scope === tab.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            onClick={copyLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Join Link Copied' : 'Copy QR Link'}
          </button>
        </div>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{k.label}</span>
                <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${k.tint}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                {k.value}
              </div>
              <div className="mt-1 text-xs text-slate-500">{k.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Revenue Split + Quick Actions */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Collection Split ({hisab.scopeLabel})</h2>
              <p className="text-xs text-slate-500">Total revenue: <strong className="text-slate-900 tabular-nums">{formatINR(hisab.totalRevenuePaise)}</strong> across {hisab.paymentsCount} payments</p>
            </div>
            <Link to="/dashboard/whatsapp" className="text-xs font-semibold text-emerald-700 hover:underline">
              Ask bot &quot;report&quot; →
            </Link>
          </div>

          <div className="mt-5 h-3.5 w-full overflow-hidden rounded-full bg-slate-100 flex">
            <div
              className="h-full bg-slate-800 transition-all duration-500"
              style={{ width: `${cashPct}%` }}
              title={`Cash: ${cashPct}%`}
            />
            <div
              className="h-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${onlinePct}%` }}
              title={`Online: ${onlinePct}%`}
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-800" />
                Cash / Front Desk
              </div>
              <div className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
                {formatINR(hisab.cashCollectedPaise)} <span className="text-xs font-semibold text-slate-400">({cashPct}%)</span>
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50/60 p-3.5">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-800">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Online Checkout
              </div>
              <div className="mt-1 text-lg font-extrabold text-emerald-950 tabular-nums">
                {formatINR(hisab.onlineCollectedPaise)} <span className="text-xs font-semibold text-emerald-600">({onlinePct}%)</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-3 lg:col-span-5">
          {[
            {
              to: '/dashboard/whatsapp',
              icon: MessageSquareText,
              title: 'WhatsApp Command Simulator',
              desc: 'Test "paid Rahul" disambiguation & live "report" Hisab',
              badge: `${data.whatsappMessagesSent} logs`,
              accent: 'bg-emerald-50 text-emerald-700',
            },
            {
              to: '/dashboard/automation',
              icon: Zap,
              title: 'Run Renewal Reminder Queue',
              desc: 'Scan T-5, T-2, T-0 & Overdue memberships safely',
              badge: `${data.remindersPending} due`,
              accent: 'bg-amber-50 text-amber-700',
            },
            {
              to: '/dashboard/qr',
              icon: QrCode,
              title: 'QR Poster & Onboarding Link',
              desc: 'Download print-ready desk QR for instant signups',
              badge: 'Download',
              accent: 'bg-sky-50 text-sky-700',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition hover:border-emerald-300"
              >
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold text-slate-900">{item.title}</span>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">
                      {item.badge}
                    </span>
                  </div>
                  <p className="truncate text-xs text-slate-500">{item.desc}</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
              </Link>
            );
          })}
        </div>
      </div>

      {/* Upcoming Renewals + Recent Payments & Audit */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Reminder Queue Candidates</h2>
            <Link to="/dashboard/automation" className="text-xs font-semibold text-emerald-700 hover:underline">
              Manage queue →
            </Link>
          </div>
          {data.upcomingRenewals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              All caught up! No T-5, T-2, T-0, or overdue memberships right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.upcomingRenewals.map((c) => (
                <div key={`${c.membershipId}-${c.stage}`} className="flex items-center justify-between py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{c.memberName}</span>
                      <StageBadge stage={c.stage} />
                      {c.alreadySent && (
                        <span className="text-[10px] font-semibold text-emerald-700">✓ Sent</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {c.planName} · {formatDateIN(c.currentPeriodEnd)}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-slate-900 tabular-nums">{formatINR(c.amountPaise)}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Recent Audit Activity</h2>
            <span className="text-[11px] font-medium text-slate-400">Live ledger</span>
          </div>
          <div className="space-y-3">
            {data.recentAudit.slice(0, 6).map((log) => (
              <div key={log.id} className="flex items-start gap-3 text-xs">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                <div className="min-w-0 flex-1">
                  <p className="text-slate-700 leading-snug">{log.summary}</p>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {log.actorType.replace('_', ' ')} · {formatDateTimeIN(log.createdAt)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
