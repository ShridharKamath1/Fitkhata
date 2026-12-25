import { useEffect, useState } from 'react';
import { X, Phone, ShieldAlert, Calendar, CreditCard, Bell, ExternalLink, RotateCcw } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateIN, formatDateTimeIN, formatINR, formatPhoneDisplay } from '../lib/format';
import { MembershipStatusBadge, StageBadge, WebhookStatusBadge } from './StatusBadge';
import type { MembershipBadge } from '../types';

interface HistoryPayload {
  member: {
    id: string;
    name: string;
    phone: string;
    emergencyContact: string | null;
    notes: string | null;
    createdAt: string;
  };
  memberships: Array<{
    id: string;
    planName: string;
    pricePaise: number;
    durationDays: number;
    status: string;
    badge: MembershipBadge;
    daysLeft: number;
    startDate: string;
    currentPeriodEnd: string;
  }>;
  payments: Array<{
    id: string;
    paymentId: string;
    eventId: string | null;
    checkoutToken: string | null;
    planName: string;
    amountPaise: number;
    method: string;
    provider: string;
    status: string;
    periodStart: string | null;
    periodEnd: string | null;
    paidAt: string | null;
    createdAt: string;
    recordedBy: string | null;
    notes: string | null;
  }>;
  reminders: Array<{
    id: string;
    stage: string;
    periodEndKey: string;
    status: string;
    sentAt: string;
    paymentLink: string | null;
  }>;
}

export function PaymentHistoryDrawer({
  memberId,
  onClose,
  onQuickRenew,
}: {
  memberId: string | null;
  onClose: () => void;
  onQuickRenew?: () => void;
}) {
  const [data, setData] = useState<HistoryPayload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!memberId) return;
    setLoading(true);
    apiFetch<HistoryPayload>(`/api/admin/members/${memberId}/history`)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [memberId]);

  if (!memberId) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-elevated">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {loading ? 'Loading member...' : data?.member.name ?? 'Member History'}
            </h3>
            {data && (
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Phone className="h-3.5 w-3.5" />
                  {formatPhoneDisplay(data.member.phone)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Joined {formatDateIN(data.member.createdAt)}
                </span>
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {loading ? (
            <div className="space-y-3">
              <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : !data ? (
            <div className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">Failed to load member history.</div>
          ) : (
            <>
              {(data.member.emergencyContact || data.member.notes) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-1.5">
                  {data.member.emergencyContact && (
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="h-3.5 w-3.5 text-slate-400" />
                      <span>Emergency: <strong className="text-slate-800">{data.member.emergencyContact}</strong></span>
                    </div>
                  )}
                  {data.member.notes && <p className="text-slate-500">{data.member.notes}</p>}
                </div>
              )}

              {/* Active / Past Memberships */}
              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Membership</h4>
                  {onQuickRenew && (
                    <button
                      onClick={() => {
                        onClose();
                        onQuickRenew();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Manual Renew
                    </button>
                  )}
                </div>
                <div className="space-y-2.5">
                  {data.memberships.map((ms) => (
                    <div key={ms.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-bold text-slate-900">{ms.planName}</div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {formatINR(ms.pricePaise)} · {ms.durationDays} days
                          </div>
                        </div>
                        <MembershipStatusBadge status={ms.badge} />
                      </div>
                      <div className="mt-3 flex justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                        <span>Start: {formatDateIN(ms.startDate)}</span>
                        <span className="font-semibold text-slate-900">
                          Expiry: {ms.status === 'pending' ? 'Pending payment' : formatDateIN(ms.currentPeriodEnd)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment History */}
              <div>
                <div className="mb-2.5 flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-slate-400" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Payment History ({data.payments.length})
                  </h4>
                </div>
                {data.payments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                    No payments recorded yet.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {data.payments.map((p) => (
                      <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 tabular-nums">
                              {formatINR(p.amountPaise)}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                              {p.method}
                            </span>
                            <WebhookStatusBadge status={p.status} />
                          </div>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {formatDateTimeIN(p.paidAt ?? p.createdAt)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="font-mono">{p.paymentId}</span>
                          {p.periodEnd && (
                            <span className="text-emerald-700 font-medium">
                              Extended → {formatDateIN(p.periodEnd)}
                            </span>
                          )}
                        </div>
                        {p.status === 'created' && p.checkoutToken && (
                          <a
                            href={`/pay/${p.checkoutToken}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            Open Checkout Link
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {p.notes && <p className="mt-1 text-[11px] text-slate-400">{p.notes}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Reminders Sent */}
              <div>
                <div className="mb-2.5 flex items-center gap-2">
                  <Bell className="h-4 w-4 text-slate-400" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Renewal Reminders Sent ({data.reminders.length})
                  </h4>
                </div>
                {data.reminders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    No reminders sent to this member yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data.reminders.map((r) => (
                      <div key={r.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs">
                        <div className="flex items-center gap-2">
                          <StageBadge stage={r.stage} />
                          <span className="text-slate-600">Cycle {r.periodEndKey}</span>
                        </div>
                        <span className="text-[11px] text-slate-500 tabular-nums">{formatDateTimeIN(r.sentAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
