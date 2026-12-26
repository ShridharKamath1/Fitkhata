import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { useSuperAdmin } from '../context/SuperAdminContext';

export function SuperAdminLoginPage() {
  const { admin, login } = useSuperAdmin();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (admin) navigate('/super-admin', { replace: true });
  }, [admin, navigate]);

  if (admin) return <Navigate to="/super-admin" replace />;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await login(email, password);
      navigate('/super-admin', { replace: true });
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-screen bg-[#f5f7f6] lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-[#101915] p-12 text-white lg:flex xl:p-16">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-400 text-slate-950">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="text-lg font-extrabold tracking-tight">FitKhata</p>
            <p className="text-xs text-slate-400">Platform administration</p>
          </div>
        </div>
        <div className="max-w-lg">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.22em] text-emerald-300">
            Super Admin
          </p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
            One clear view of your entire platform.
          </h1>
          <p className="mt-5 max-w-md text-sm leading-7 text-slate-400">
            Manage gym accounts, monitor platform activity and keep your tenant
            operations organized from a dedicated administration console.
          </p>
        </div>
        <p className="text-xs text-slate-500">A secure workspace for FitKhata operators</p>
      </section>

      <section className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="font-extrabold text-slate-900">FitKhata</p>
              <p className="text-xs text-slate-500">Platform administration</p>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-900/5 sm:p-9">
            <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <KeyRound className="h-5 w-5" />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
              Restricted access
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">
              Admin sign in
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Use your Super Admin account. Gym owner credentials are not accepted here.
            </p>

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              <div>
                <label htmlFor="super-admin-email" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Email address
                </label>
                <input
                  id="super-admin-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                  placeholder="admin@example.com"
                />
              </div>
              <div>
                <label htmlFor="super-admin-password" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <input
                  id="super-admin-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                  placeholder="Enter your password"
                />
              </div>

              {error && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Signing in…' : 'Enter administration'}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          </div>
          <p className="mt-5 text-center text-xs text-slate-500">
            This console is separate from the gym owner dashboard.
          </p>
        </div>
      </section>
    </main>
  );
}
