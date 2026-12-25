import { useEffect, useState } from 'react';
import { Play, ShieldCheck, RefreshCw, Bell, Webhook, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateIN, formatDateTimeIN, formatINR } from '../lib/format';
import { StageBadge, WebhookStatusBadge } from '../components/StatusBadge';
import type { ReminderCandidate, WebhookEventItem } from '../types';

interface ReminderLogRow {
  id: string;
  stage: string;
  periodEndKey: string;
  status: string;
  sentAt: string;
  paymentLink: string | null;
  member: { name: string; phone: string };
  membership: { plan: { name: string } };
}

interface RunSummary {
  scanned: number;
  eligible: number;
  sent: number;
  skippedDuplicate: number;
  failed: number;
}

export function AutomationPage() {
  const [candidates, setCandidates] = useState<ReminderCandidate[]>([]);
  const [logs, setLogs] = useState<ReminderLogRow[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookEventItem[]>([]);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunSummary | null>(null);
  const [testingIdempotency, setTestingIdempotency] = useState(false);
  const [idempotencyResult, setIdempotencyResult] = useState<string>('');

  const loadAll = async () => {
    const [cRes, lRes, wRes] = await Promise.all([
      apiFetch<{ candidates: ReminderCandidate[] }>('/api/admin/reminders/candidates'),
      apiFetch<{ logs: ReminderLogRow[] }>('/api/admin/reminders/logs'),
      apiFetch<{ events: WebhookEventItem[] }>('/api/admin/webhooks/logs'),
    ]);
    setCandidates(cRes.candidates);
    setLogs(lRes.logs);
    setWebhooks(wRes.events);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleRunQueue = async () => {
    setRunning(true);
    try {
      const res = await apiFetch<{ ok: boolean; summary: RunSummary }>('/api/admin/reminders/run', {
        method: 'POST',
      });
      setRunResult(res.summary);
      await loadAll();
    } finally {
      setRunning(false);
    }
  };

  const handleTestDoubleWebhook = async () => {
    setTestingIdempotency(true);
    setIdempotencyResult('');
    try {
      const res = await apiFetch<{
        paymentId: string;
        membershipPeriodEndUnchanged: string;
        sameEventIdCheck: { status: string };
        samePaymentIdNewEventCheck: { status: string };
      }>('/api/admin/payments/test-double-webhook', { method: 'POST' });

      setIdempotencyResult(
        `Verified idempotency on ${res.paymentId}: same eventId → ${res.sameEventIdCheck.status}, new eventId w/ same paymentId → ${res.samePaymentIdNewEventCheck.status}. Expiry unchanged (${formatDateIN(res.membershipPeriodEndUnchanged)}).`,
      );
      await loadAll();
    } catch (err) {
      setIdempotencyResult(err instanceof Error ? err.message : 'Idempotency test failed');
    } finally {
      setTestingIdempotency(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Reminders &amp; Webhooks</h1>
          <p className="text-sm text-slate-500">Trigger the T-5 / T-2 / T-0 / Overdue WhatsApp queue and audit webhook idempotency.</p>
        </div>
        <div className="flex flex-wrap gap-2 sm:shrink-0">
          <button
            onClick={() => void handleTestDoubleWebhook()}
            disabled={testingIdempotency}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
            {testingIdempotency ? 'Testing...' : 'Test Double-Webhook'}
          </button>
          <button
            onClick={() => void handleRunQueue()}
            disabled={running}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
            {running ? 'Running Scan...' : 'Run Reminder Queue'}
          </button>
        </div>
      </div>

      {runResult && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span className="font-bold">Reminder Run Complete:</span>
          <span>Scanned <strong>{runResult.scanned}</strong></span>
          <span>·</span>
          <span>Sent <strong>{runResult.sent}</strong></span>
          <span>·</span>
          <span>Skipped (Duplicate) <strong>{runResult.skippedDuplicate}</strong></span>
          <span>·</span>
          <span>Failed <strong>{runResult.failed}</strong></span>
        </div>
      )}

      {idempotencyResult && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-xs font-medium text-amber-900">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{idempotencyResult}</span>
        </div>
      )}

      {/* Reminder Candidates + Reminder Log */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-card lg:col-span-6 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-amber-500" />
              <h2 className="text-sm font-bold text-slate-900">Eligible Candidates ({candidates.length})</h2>
            </div>
            <span className="text-[11px] text-slate-400">Deduped via ReminderLog</span>
          </div>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {candidates.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">No memberships in T-5 / T-2 / T-0 / OVERDUE windows.</div>
            ) : (
              candidates.map((c) => (
                <div key={`${c.membershipId}-${c.stage}`} className="flex items-center justify-between px-5 py-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{c.memberName}</span>
                      <StageBadge stage={c.stage} />
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {c.planName} · {formatINR(c.amountPaise)} · Due {formatDateIN(c.currentPeriodEnd)}
                    </div>
                  </div>
                  {c.alreadySent ? (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      Already Sent
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                      Pending
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-card lg:col-span-6 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-bold text-slate-900">ReminderLog History ({logs.length})</h2>
            <button onClick={() => void loadAll()} className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1">
              <RefreshCw className="h-3 w-3" /> Refresh
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {logs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">Run the queue to send reminders.</div>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="flex items-center justify-between px-5 py-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{l.member.name}</span>
                      <StageBadge stage={l.stage} />
                      <WebhookStatusBadge status={l.status} />
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                      Cycle key: {l.periodEndKey} · {l.membership.plan.name}
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-500 tabular-nums">{formatDateTimeIN(l.sentAt)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Webhook Events Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Webhook className="h-4 w-4 text-sky-600" />
            <h2 className="text-sm font-bold text-slate-900">Webhook Event Audit Log ({webhooks.length})</h2>
          </div>
          <span className="text-[11px] text-slate-400">Payments &amp; WhatsApp inbound events</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">Provider</th>
                <th className="px-5 py-3">Event Type</th>
                <th className="px-5 py-3">Event ID</th>
                <th className="px-5 py-3">Signature</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {webhooks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-400">No webhook events recorded yet.</td>
                </tr>
              ) : (
                webhooks.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-semibold uppercase text-slate-700">{w.provider}</td>
                    <td className="px-5 py-3 font-mono text-slate-600">{w.eventType}</td>
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-500">{w.eventId}</td>
                    <td className="px-5 py-3">
                      {w.signatureValid ? (
                        <span className="text-emerald-700 font-semibold">Valid ✓</span>
                      ) : (
                        <span className="text-rose-600 font-semibold">Invalid ✗</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <WebhookStatusBadge status={w.status} />
                    </td>
                    <td className="px-5 py-3 text-right text-slate-500 tabular-nums">
                      {formatDateTimeIN(w.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
