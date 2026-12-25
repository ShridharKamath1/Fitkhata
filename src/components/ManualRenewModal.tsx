import { useState, type FormEvent } from 'react';
import { X, Banknote, Smartphone, FileCheck2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateIN, formatINR } from '../lib/format';
import type { MemberRow } from '../types';

interface ManualRenewModalProps {
  member: MemberRow | null;
  onClose: () => void;
  onRenewed: (summary: string) => void;
}

export function ManualRenewModal({ member, onClose, onRenewed }: ManualRenewModalProps) {
  const [method, setMethod] = useState<'cash' | 'upi' | 'manual'>('cash');
  const [amountRupees, setAmountRupees] = useState(
    member?.membership ? String(member.membership.pricePaise / 100) : '',
  );
  const [notes, setNotes] = useState('');
  const [sendWhatsApp, setSendWhatsApp] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!member || !member.membership) return null;

  const ms = member.membership;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const parsedRupees = Number(amountRupees);
    if (!Number.isFinite(parsedRupees) || parsedRupees <= 0) {
      setError('Enter a valid renewal amount.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        outcome: {
          memberName: string;
          amountPaise: number;
          periodEnd: string;
          method: string;
        };
      }>('/api/admin/members/renew', {
        method: 'POST',
        body: JSON.stringify({
          membershipId: ms.id,
          method,
          amountPaise: Math.round(parsedRupees * 100),
          notes: notes.trim() || undefined,
          sendMemberConfirmation: sendWhatsApp,
        }),
      });
      onRenewed(
        `Renewed ${res.outcome.memberName} via ${res.outcome.method.toUpperCase()} (${formatINR(res.outcome.amountPaise)}) — active till ${formatDateIN(res.outcome.periodEnd)}`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record renewal');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-elevated">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Manual Renewal</h3>
            <p className="text-xs text-slate-500">
              {member.name} · {ms.planName} ({ms.durationDays} days)
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Current expiry</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {ms.status === 'pending' ? 'Not activated yet' : formatDateIN(ms.currentPeriodEnd)}
              </span>
            </div>
            <div className="mt-1 flex justify-between">
              <span>Plan duration</span>
              <span className="font-semibold text-slate-900 tabular-nums">+{ms.durationDays} days</span>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Payment Method</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'cash' as const, label: 'Cash', icon: Banknote },
                { id: 'upi' as const, label: 'UPI', icon: Smartphone },
                { id: 'manual' as const, label: 'Manual', icon: FileCheck2 },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = method === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMethod(opt.id)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      active
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Amount (INR ₹)</label>
            <input
              type="number"
              min="1"
              step="1"
              value={amountRupees}
              onChange={(e) => setAmountRupees(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Notes (optional)</label>
            <input
              type="text"
              placeholder="e.g. Received at evening desk"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={sendWhatsApp}
              onChange={(e) => setSendWhatsApp(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Send WhatsApp payment confirmation receipt to member
          </label>

          {error && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? 'Recording...' : 'Confirm Renewal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
