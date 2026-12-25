import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Check, Layers, Server } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatINR } from '../lib/format';
import type { PlanItem } from '../types';

export function PlansSettingsPage() {
  const { gym, owner, config } = useAuth();
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceRupees, setPriceRupees] = useState('3000');
  const [durationDays, setDurationDays] = useState('30');
  const [featuresText, setFeaturesText] = useState('Full gym access\nWhatsApp receipts');
  const [saving, setSaving] = useState(false);

  const loadPlans = async () => {
    const res = await apiFetch<{ plans: PlanItem[] }>('/api/admin/plans');
    setPlans(res.plans);
  };

  useEffect(() => {
    void loadPlans();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/plans', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description: description.trim() || undefined,
          pricePaise: Math.round(Number(priceRupees) * 100),
          durationDays: Number(durationDays),
          features: featuresText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      setName('');
      setDescription('');
      setShowAdd(false);
      await loadPlans();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (plan: PlanItem) => {
    await apiFetch(`/api/admin/plans/${plan.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !plan.isActive }),
    });
    await loadPlans();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Plans &amp; Settings</h1>
          <p className="text-sm text-slate-500">Manage membership tiers shown on /join/{gym?.slug} and inspect active providers.</p>
        </div>
        <button
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          New Plan
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-card space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Create Membership Plan</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <input
              required
              placeholder="Plan Name (e.g. Student Monthly)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
            <input
              required
              type="number"
              min="1"
              placeholder="Price (INR)"
              value={priceRupees}
              onChange={(e) => setPriceRupees(e.target.value)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm tabular-nums"
            />
            <input
              required
              type="number"
              min="1"
              placeholder="Duration (days)"
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm tabular-nums"
            />
          </div>
          <input
            placeholder="Short description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
          <textarea
            rows={3}
            placeholder="One feature per line"
            value={featuresText}
            onChange={(e) => setFeaturesText(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Plan'}
            </button>
          </div>
        </form>
      )}

      {/* Plans Grid */}
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => (
          <div
            key={p.id}
            className={`rounded-2xl border p-6 shadow-card transition ${
              p.isActive ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50 opacity-75'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Layers className="h-4 w-4" />
              </div>
              <button
                onClick={() => void toggleActive(p)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  p.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {p.isActive ? 'Active' : 'Hidden'}
              </button>
            </div>
            <h3 className="mt-4 text-base font-bold text-slate-900">{p.name}</h3>
            {p.description && <p className="mt-1 text-xs text-slate-500">{p.description}</p>}
            <div className="mt-4 flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold text-slate-900 tabular-nums">{formatINR(p.pricePaise)}</span>
              <span className="text-xs text-slate-500">/ {p.durationDays} days</span>
            </div>
            <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3">
              {p.features.map((f) => (
                <li key={f} className="flex items-center gap-2 text-xs text-slate-600">
                  <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-4 text-[11px] font-medium text-slate-400">
              {p.memberCount ?? 0} memberships linked
            </div>
          </div>
        ))}
      </div>

      {/* System / Provider Status */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="mb-4 flex items-center gap-2">
          <Server className="h-4 w-4 text-slate-500" />
          <h2 className="text-sm font-bold text-slate-900">Tenant &amp; Integration Configuration</h2>
        </div>
        <div className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="text-slate-400 font-medium">Owner WhatsApp Auth</div>
            <div className="mt-1 font-mono font-bold text-slate-900">{owner?.phone}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="text-slate-400 font-medium">WhatsApp Provider</div>
            <div className="mt-1 font-mono font-bold uppercase text-emerald-700">{config?.whatsappProvider}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="text-slate-400 font-medium">Payment Provider</div>
            <div className="mt-1 font-mono font-bold uppercase text-sky-700">{config?.paymentProvider}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="text-slate-400 font-medium">Database Engine</div>
            <div className="mt-1 font-mono font-bold uppercase text-slate-800">{config?.databaseDriver}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
