import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dumbbell, ArrowRight, CheckCircle2, QrCode, MessageSquareText, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

interface DemoGym {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  memberCount: number;
  owner: { name: string; email: string; phone: string } | null;
}

export function LoginPage() {
  const { login, owner } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('kabir@ironhouse.in');
  const [password, setPassword] = useState('demo1234');
  const [demoGyms, setDemoGyms] = useState<DemoGym[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (owner) navigate('/dashboard', { replace: true });
  }, [owner, navigate]);

  useEffect(() => {
    apiFetch<{ gyms: DemoGym[] }>('/api/auth/demo-gyms')
      .then((d) => setDemoGyms(d.gyms))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Brand Showcase */}
      <div className="hidden flex-col justify-between bg-slate-950 p-10 text-white lg:col-span-6 lg:flex xl:p-14">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-white">
            <Dumbbell className="h-5 w-5" />
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight">FitKhata</div>
            <div className="text-xs text-slate-400">Multi-tenant Gym Membership &amp; WhatsApp SaaS</div>
          </div>
        </div>

        <div className="max-w-lg space-y-6">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight">
            Run your gym&apos;s <span className="text-emerald-400">Hisab</span> &amp; renewals straight from WhatsApp.
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Zero spreadsheets. Members scan your desk QR to join, receive automated T-5 / T-2 / T-0 payment links,
            and you simply reply <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">paid Rahul</code> or{' '}
            <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">report</code> from your phone.
          </p>

          <div className="grid gap-3 pt-2">
            {[
              { icon: QrCode, title: 'Instant QR Member Onboarding', desc: 'Mobile-first /join/:gymSlug with auto welcome WhatsApp' },
              { icon: MessageSquareText, title: 'Smart Owner Bot + Disambiguation', desc: 'Exact & fuzzy name matching with last-4 digit checks' },
              { icon: ShieldCheck, title: 'Atomic & Idempotent Renewals', desc: 'Signed webhooks + Prisma transactions stop double-extends' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3.5 rounded-2xl border border-slate-800/90 bg-slate-900/70 p-4">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">{item.title}</div>
                    <div className="text-xs text-slate-400">{item.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Multi-tenant gymId isolation
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Razorpay / Stripe / Meta hooks
          </span>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="flex flex-col items-center justify-center bg-[#f7f8fa] px-5 py-12 lg:col-span-6">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-white">
              <Dumbbell className="h-5 w-5" />
            </div>
            <span className="text-lg font-extrabold tracking-tight text-slate-900">FitKhata</span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-card">
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Owner Sign In</h2>
            <p className="mt-1 text-sm text-slate-500">Access your gym dashboard, members &amp; WhatsApp automation.</p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  placeholder="kabir@ironhouse.in"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">{error}</div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign In to Dashboard'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {demoGyms.length > 0 && (
              <div className="mt-6 border-t border-slate-100 pt-5">
                <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Demo Tenants (Password: demo1234)
                </div>
                <div className="space-y-2">
                  {demoGyms.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        if (g.owner) {
                          setEmail(g.owner.email);
                          setPassword('demo1234');
                        }
                      }}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                        email === g.owner?.email
                          ? 'border-emerald-500 bg-emerald-50/70'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900">{g.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {g.owner?.email} · {g.city}
                        </div>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                        {g.memberCount} members
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-center gap-4 text-xs text-slate-500">
            <a href="/join/ironhouse-mumbai" className="font-semibold text-emerald-700 hover:underline">
              Preview /join/ironhouse-mumbai →
            </a>
            <span>·</span>
            <a href="/pay/demo-neha-checkout-token" className="font-semibold text-slate-700 hover:underline">
              Preview /pay checkout →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
