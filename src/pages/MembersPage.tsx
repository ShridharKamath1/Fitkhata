import { useEffect, useState } from 'react';
import { Search, Plus, RotateCcw, Send, History, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateIN, formatDaysLeft, formatINR, formatPhoneDisplay } from '../lib/format';
import { MembershipStatusBadge } from '../components/StatusBadge';
import { ManualRenewModal } from '../components/ManualRenewModal';
import { PaymentHistoryDrawer } from '../components/PaymentHistoryDrawer';
import { AddMemberModal } from '../components/AddMemberModal';
import type { MemberRow, PlanItem } from '../types';

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'expiring', label: 'Expiring / Due' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'pending', label: 'Pending' },
];

export function MembersPage() {
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [renewTarget, setRenewTarget] = useState<MemberRow | null>(null);
  const [historyMemberId, setHistoryMemberId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [sendingLinkId, setSendingLinkId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadMembers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('q', search.trim());
      const res = await apiFetch<{ members: MemberRow[] }>(`/api/admin/members?${params.toString()}`);
      setMembers(res.members);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMembers();
  }, [statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => void loadMembers(), 200);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    apiFetch<{ plans: PlanItem[] }>('/api/admin/plans')
      .then((d) => setPlans(d.plans))
      .catch(() => {});
  }, []);

  const handleSendPayLink = async (member: MemberRow) => {
    if (!member.membership) return;
    setSendingLinkId(member.membership.id);
    try {
      const res = await apiFetch<{ checkout: { checkoutUrl: string } }>(
        `/api/admin/members/${member.membership.id}/send-payment-link`,
        { method: 'POST' },
      );
      showToast(`WhatsApp payment link sent to ${member.name}: ${res.checkout.checkoutUrl}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send link');
    } finally {
      setSendingLinkId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Members</h1>
          <p className="text-sm text-slate-500">Filter by status, renew in cash/UPI, send WhatsApp payment links, or view history.</p>
        </div>
        <button
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Add Member
        </button>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span className="truncate">{toast}</span>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, last 4..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3.5">Member</th>
                <th className="px-5 py-3.5">Plan</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Expiry</th>
                <th className="px-5 py-3.5 text-right">Total Paid</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-400">
                    Loading members...
                  </td>
                </tr>
              ) : members.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">
                    No members match your filters.
                  </td>
                </tr>
              ) : (
                members.map((m) => {
                  const ms = m.membership;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-900">{m.name}</div>
                        <div className="text-xs font-mono text-slate-500">{formatPhoneDisplay(m.phone)}</div>
                      </td>
                      <td className="px-5 py-4">
                        {ms ? (
                          <div>
                            <div className="font-medium text-slate-800">{ms.planName}</div>
                            <div className="text-xs text-slate-500 tabular-nums">
                              {formatINR(ms.pricePaise)} / {ms.durationDays}d
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        {ms && <MembershipStatusBadge status={ms.badge} />}
                      </td>
                      <td className="px-5 py-4">
                        {ms ? (
                          <div>
                            <div className="text-xs font-semibold text-slate-800 tabular-nums">
                              {ms.status === 'pending' ? 'Not started' : formatDateIN(ms.currentPeriodEnd)}
                            </div>
                            <div
                              className={`text-[11px] font-medium ${
                                ms.badge === 'overdue'
                                  ? 'text-rose-600'
                                  : ms.badge === 'expiring_soon' || ms.badge === 'due_today'
                                    ? 'text-amber-600'
                                    : 'text-slate-400'
                              }`}
                            >
                              {formatDaysLeft(ms.daysLeft, ms.status)}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="font-bold text-slate-900 tabular-nums">{formatINR(m.totalPaidPaise)}</div>
                        <div className="text-[11px] text-slate-400">{m.paymentCount} txn</div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {ms && (
                            <>
                              <button
                                onClick={() => setRenewTarget(m)}
                                title="Manual Cash/UPI Renew"
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Renew
                              </button>
                              <button
                                onClick={() => void handleSendPayLink(m)}
                                disabled={sendingLinkId === ms.id}
                                title="Send WhatsApp payment link"
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-emerald-700 disabled:opacity-50"
                              >
                                <Send className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => setHistoryMemberId(m.id)}
                            title="View payment history"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ManualRenewModal
        member={renewTarget}
        onClose={() => setRenewTarget(null)}
        onRenewed={(msg) => {
          showToast(msg);
          void loadMembers();
        }}
      />

      <PaymentHistoryDrawer
        memberId={historyMemberId}
        onClose={() => setHistoryMemberId(null)}
        onQuickRenew={() => {
          const found = members.find((m) => m.id === historyMemberId);
          if (found) setRenewTarget(found);
        }}
      />

      <AddMemberModal
        open={addOpen}
        plans={plans}
        onClose={() => setAddOpen(false)}
        onCreated={() => {
          showToast('New member added successfully!');
          void loadMembers();
        }}
      />
    </div>
  );
}
