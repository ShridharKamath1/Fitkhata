import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, ShieldCheck, Lock, Dumbbell, Loader2, RefreshCw } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateIN, formatINR, formatPhoneDisplay } from '../lib/format';

interface CheckoutData {
  payment: {
    id: string;
    paymentId: string;
    orderId: string | null;
    amountPaise: number;
    currency: string;
    status: string;
    provider: string;
    paidAt: string | null;
    periodEnd: string | null;
  };
  gym: { name: string; slug: string; city: string | null };
  member: { name: string; phone: string };
  plan: { name: string; durationDays: number; features: string[] };
  membership: { status: string; currentPeriodEnd: string };
}

export function CheckoutPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<CheckoutData | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [webhookProof, setWebhookProof] = useState<{
    webhookStatus: string;
    signaturePreview: string;
    reason?: string;
    periodEnd?: string;
  } | null>(null);
  const [error, setError] = useState('');

  const load = async () => {
    if (!token) return;
    try {
      const res = await apiFetch<CheckoutData>(`/api/checkout/${token}`);
      setData(res);
    } catch {
      setError('Payment link not found or expired.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [token]);

  const handleSimulatePay = async () => {
    if (!token) return;
    setPaying(true);
    setError('');
    try {
      const res = await apiFetch<{
        ok: boolean;
        webhookStatus: string;
        signaturePreview: string;
        reason?: string;
        renewal: { periodEnd: string } | null;
      }>(`/api/checkout/${token}/simulate-payment`, { method: 'POST' });

      setWebhookProof({
        webhookStatus: res.webhookStatus,
        signaturePreview: res.signaturePreview,
        reason: res.reason,
        periodEnd: res.renewal?.periodEnd,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment simulation failed');
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] text-sm text-slate-500">
        Loading checkout session...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fa] p-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center max-w-sm">
          <h1 className="text-lg font-bold text-slate-900">Link Unavailable</h1>
          <p className="mt-1 text-sm text-slate-500">{error || 'This payment link is no longer valid.'}</p>
        </div>
      </div>
    );
  }

  const isPaid = data.payment.status === 'paid';

  return (
    <div className="min-h-screen bg-[#f7f8fa] px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-md space-y-4">
        <div className="rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-elevated">
          {/* Header */}
          <div className="bg-slate-950 px-6 py-5 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500">
                  <Dumbbell className="h-5 w-5 text-white" />
                </div>
                <div>
                  <div className="text-sm font-bold">{data.gym.name}</div>
                  <div className="text-[11px] text-slate-400">{data.gym.city} · Secure Checkout</div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                <Lock className="h-3 w-3" /> {data.payment.provider}
              </span>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {isPaid ? (
              <div className="text-center space-y-3 py-2">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h2 className="text-xl font-extrabold text-slate-900">Membership Active!</h2>
                <p className="text-xs text-slate-500">
                  Payment of <strong className="text-slate-900">{formatINR(data.payment.amountPaise)}</strong> verified.
                  Your WhatsApp confirmation receipt has been sent to{' '}
                  <span className="font-mono">{formatPhoneDisplay(data.member.phone)}</span>.
                </p>
              </div>
            ) : (
              <div>
                <div className="text-xs font-medium text-slate-500">Amount Payable</div>
                <div className="mt-0.5 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                  {formatINR(data.payment.amountPaise)}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Member</span>
                <span className="font-semibold text-slate-900">{data.member.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">WhatsApp</span>
                <span className="font-mono text-slate-700">{formatPhoneDisplay(data.member.phone)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Plan</span>
                <span className="font-semibold text-slate-900">{data.plan.name} ({data.plan.durationDays} days)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Ref</span>
                <span className="font-mono text-[11px] text-slate-600">{data.payment.paymentId}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2">
                <span className="text-slate-500">Membership Valid Till</span>
                <span className="font-bold text-emerald-700">
                  {data.membership.status === 'pending' ? 'Activates upon payment' : formatDateIN(data.membership.currentPeriodEnd)}
                </span>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">{error}</div>
            )}

            {!isPaid ? (
              <div className="space-y-2.5">
                <button
                  onClick={handleSimulatePay}
                  disabled={paying}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {paying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Verifying webhook...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" /> Pay {formatINR(data.payment.amountPaise)} (Sandbox Webhook)
                    </>
                  )}
                </button>
                <p className="text-center text-[11px] text-slate-400">
                  Executes the real signed HMAC-SHA256 webhook, atomic renewal transaction &amp; WhatsApp confirmation.
                </p>
              </div>
            ) : (
              <button
                onClick={handleSimulatePay}
                disabled={paying}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Replay Duplicate Webhook (Test Idempotency)
              </button>
            )}

            {webhookProof && (
              <div className={`rounded-xl border p-3.5 text-[11px] space-y-1 ${
                webhookProof.webhookStatus === 'ignored_duplicate'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}>
                <div className="font-bold">
                  Webhook Result: <span className="uppercase">{webhookProof.webhookStatus.replace('_', ' ')}</span>
                </div>
                <div className="font-mono opacity-80">HMAC-SHA256: {webhookProof.signaturePreview}</div>
                {webhookProof.reason && <div>{webhookProof.reason}</div>}
                {webhookProof.periodEnd && (
                  <div>Membership period end: <strong>{formatDateIN(webhookProof.periodEnd)}</strong></div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
