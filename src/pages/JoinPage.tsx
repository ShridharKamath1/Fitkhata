import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { Dumbbell, Check, CheckCircle2, MapPin, ArrowRight, MessageSquare, CreditCard, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatINR } from '../lib/format';
import type { GymInfo, PlanItem } from '../types';

interface JoinSuccess {
  member: { id: string; name: string; phone: string };
  membership: { id: string; status: string; planName: string; durationDays: number; startDate: string };
  checkout: { paymentId: string; checkoutToken: string; checkoutUrl: string; amountPaise: number };
  whatsapp: { provider: string; status: string; externalMessageId: string };
}

const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+971', label: 'UAE +971' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+65', label: 'SG +65' },
];

export function JoinPage() {
  const { gymSlug } = useParams<{ gymSlug: string }>();
  const [gym, setGym] = useState<GymInfo | null>(null);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [planId, setPlanId] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [emergencyContact, setEmergencyContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<JoinSuccess | null>(null);

  useEffect(() => {
    if (!gymSlug) return;
    setLoading(true);
    apiFetch<{ gym: GymInfo; plans: PlanItem[] }>(`/api/public/gyms/${gymSlug}`)
      .then((d) => {
        setGym(d.gym);
        setPlans(d.plans);
        if (d.plans[0]) setPlanId(d.plans[0].id);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [gymSlug]);

  const selectedPlan = plans.find((p) => p.id === planId) ?? plans[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!gymSlug) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<JoinSuccess>(`/api/public/gyms/${gymSlug}/join`, {
        method: 'POST',
        body: JSON.stringify({
          name,
          countryCode,
          phone,
          planId: selectedPlan?.id ?? planId,
          startDate,
          emergencyContact: emergencyContact.trim() || undefined,
        }),
      });
      setSuccess(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete registration');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-300">
        Loading gym onboarding...
      </div>
    );
  }

  if (notFound || !gym) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f7f8fa] p-6 text-center">
        <h1 className="text-xl font-bold text-slate-900">Gym Not Found</h1>
        <p className="mt-1 text-sm text-slate-500">Check the QR code link or ask the front desk for a fresh link.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-[#f7f8fa] px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-md">
        {/* Gym Header */}
        <div className="mb-5 text-center text-white">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500 shadow-lg shadow-emerald-500/25">
            <Dumbbell className="h-6 w-6 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">{gym.name}</h1>
          {gym.tagline && <p className="mt-1 text-xs text-slate-300">{gym.tagline}</p>}
          {gym.address && (
            <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[11px] text-slate-200">
              <MapPin className="h-3 w-3 text-emerald-400" />
              {gym.address}
            </div>
          )}
        </div>

        {/* Success View */}
        {success ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-elevated space-y-5">
            <div className="text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">You&apos;re registered!</h2>
              <p className="mt-1 text-xs text-slate-500">
                Welcome, <strong>{success.member.name}</strong>. Complete payment to activate your{' '}
                <strong>{success.membership.planName}</strong> plan.
              </p>
            </div>

            <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200/70 p-4 text-xs text-emerald-900 flex items-start gap-3">
              <MessageSquare className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              <div>
                <div className="font-bold">Welcome WhatsApp sent!</div>
                <div className="mt-0.5 text-emerald-800/80">
                  Sent to <span className="font-mono">{success.member.phone}</span> via{' '}
                  <span className="uppercase font-semibold">{success.whatsapp.provider}</span> adapter with your payment link.
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Plan</span>
                <span className="font-semibold text-slate-900">{success.membership.planName} ({success.membership.durationDays}d)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <span className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold text-sky-700 capitalize">
                  {success.membership.status}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 text-sm">
                <span className="font-semibold text-slate-700">Amount Due</span>
                <span className="font-extrabold text-slate-900 tabular-nums">{formatINR(success.checkout.amountPaise)}</span>
              </div>
            </div>

            <a
              href={`/pay/${success.checkout.checkoutToken}`}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <CreditCard className="h-4 w-4" />
              Pay {formatINR(success.checkout.amountPaise)} &amp; Activate Now
              <ArrowRight className="h-4 w-4" />
            </a>

            <button
              type="button"
              onClick={() => {
                setSuccess(null);
                setName('');
                setPhone('');
                setEmergencyContact('');
              }}
              className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Register another member
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-elevated space-y-5">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Member Onboarding</h2>
              <p className="text-xs text-slate-500">Join in under 60 seconds. Get your receipt &amp; reminders on WhatsApp.</p>
            </div>

            {/* Plan Selection */}
            <div>
              <label className="mb-2 block text-xs font-bold text-slate-700">1. Choose Your Plan</label>
              <div className="space-y-2.5">
                {plans.map((p) => {
                  const selected = selectedPlan?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPlanId(p.id)}
                      className={`w-full rounded-2xl border p-3.5 text-left transition ${
                        selected
                          ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/15'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-slate-900">{p.name}</span>
                            {p.durationDays === 90 && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                <Sparkles className="h-2.5 w-2.5" /> Popular
                              </span>
                            )}
                          </div>
                          {p.description && <p className="mt-0.5 text-[11px] text-slate-500">{p.description}</p>}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-extrabold text-slate-900 tabular-nums">{formatINR(p.pricePaise)}</div>
                          <div className="text-[11px] text-slate-500">{p.durationDays} days</div>
                        </div>
                      </div>
                      {selected && p.features.length > 0 && (
                        <ul className="mt-2.5 grid gap-1 border-t border-emerald-200/60 pt-2">
                          {p.features.slice(0, 3).map((f) => (
                            <li key={f} className="flex items-center gap-1.5 text-[11px] text-emerald-900">
                              <Check className="h-3 w-3 text-emerald-600 shrink-0" />
                              {f}
                            </li>
                          ))}
                        </ul>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Member Details */}
            <div className="space-y-3.5">
              <label className="block text-xs font-bold text-slate-700">2. Your Details</label>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aarav Patel"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">WhatsApp Number</label>
                <div className="flex gap-2">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-28 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98200 12345"
                    className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">Emergency Contact (opt.)</label>
                  <input
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    placeholder="Name & phone"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">{error}</div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting
                ? 'Creating membership...'
                : `Continue to Pay ${selectedPlan ? formatINR(selectedPlan.pricePaise) : ''}`}
              <ArrowRight className="h-4 w-4" />
            </button>

            <p className="text-center text-[11px] text-slate-400">
              Powered by FitKhata · You&apos;ll get an instant payment link on WhatsApp
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
