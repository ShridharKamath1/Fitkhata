import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Ban,
  Building2,
  CircleDollarSign,
  CreditCard,
  Eye,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useSuperAdmin } from '../context/SuperAdminContext';
import {
  superAdminFetch,
  type GymDetails,
  type GymInput,
  type SuperAdminGym,
  type SuperAdminOwner,
} from '../lib/superAdminApi';

interface OverviewStats {
  totalGyms: number;
  activeGyms: number;
  inactiveGyms: number;
  totalMembers: number;
  totalOwners: number;
  totalPayments: number;
  totalRevenuePaise: number;
}

interface GymDraft extends GymInput {
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerPassword: string;
}

type Modal = 'create' | 'edit' | 'details' | 'owner-password' | 'delete' | null;
type Section = 'overview' | 'gyms';

const emptyDraft: GymDraft = {
  name: '',
  slug: '',
  city: '',
  address: '',
  phone: '',
  tagline: '',
  currency: 'INR',
  ownerName: '',
  ownerEmail: '',
  ownerPhone: '',
  ownerPassword: '',
};

function currencyFromPaise(amount: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount / 100);
}

function displayDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(value));
}

function slugifyGymName(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sanitizeSlugInput(value: string) {
  return value
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-');
}

function Button({
  children,
  onClick,
  variant = 'secondary',
  disabled,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'quiet';
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  const styles = {
    primary: 'bg-emerald-600 text-white hover:bg-emerald-700',
    secondary: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
    danger: 'bg-rose-600 text-white hover:bg-rose-700',
    quiet: 'text-slate-600 hover:bg-slate-100',
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]}`}
    >
      {children}
    </button>
  );
}

function ModalFrame({
  title,
  description,
  error,
  children,
  onClose,
}: {
  title: string;
  description?: string;
  error?: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      role="presentation"
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="my-auto w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-5 sm:px-7">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-950">{title}</h2>
            {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto px-5 py-5 sm:px-7">
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}
          {children}
        </div>
      </section>
    </div>
  );
}

function GymForm({
  gym,
  busy,
  onCancel,
  onSave,
}: {
  gym: SuperAdminGym | null;
  busy: boolean;
  onCancel: () => void;
  onSave: (draft: GymDraft) => Promise<void>;
}) {
  const [slugTouched, setSlugTouched] = useState(Boolean(gym));
  const [draft, setDraft] = useState<GymDraft>(
    gym
      ? {
          ...emptyDraft,
          name: gym.name,
          slug: gym.slug,
          city: gym.city ?? '',
          address: gym.address ?? '',
          phone: gym.phone ?? '',
          tagline: gym.tagline ?? '',
          currency: gym.currency,
        }
      : emptyDraft,
  );

  const update = (key: keyof GymDraft, value: string) => {
    if (key === 'slug') {
      setSlugTouched(true);
    }
    setDraft((current) => {
      if (key === 'name' && !slugTouched) {
        return { ...current, name: value, slug: slugifyGymName(value) };
      }
      if (key === 'slug') {
        return { ...current, slug: sanitizeSlugInput(value) };
      }
      if (key === 'currency') {
        return { ...current, currency: value.toUpperCase() };
      }
      return { ...current, [key]: value };
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void onSave({
      ...draft,
      slug: sanitizeSlugInput(draft.slug).replace(/^-+|-+$/g, ''),
      currency: draft.currency.trim().toUpperCase() || 'INR',
    });
  };

  const fieldClass =
    'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10';
  const fields: Array<{
    key: keyof GymDraft;
    label: string;
    required?: boolean;
    placeholder?: string;
    hint?: string;
  }> = [
    { key: 'name', label: 'Gym name', required: true, placeholder: 'e.g. Power Zone Fitness' },
    {
      key: 'slug',
      label: 'URL slug',
      required: true,
      placeholder: 'e.g. power-zone-fitness',
      hint: 'Lowercase letters, numbers, and hyphens only',
    },
    { key: 'city', label: 'City', placeholder: 'e.g. Mumbai' },
    { key: 'address', label: 'Address', placeholder: 'Street address' },
    { key: 'phone', label: 'Gym phone', placeholder: '+919876543210' },
    { key: 'tagline', label: 'Tagline', placeholder: 'Short gym tagline' },
    { key: 'currency', label: 'Currency', required: true, placeholder: 'INR' },
  ];

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(({ key, label, required, placeholder, hint }) => (
          <label key={key} className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              {label}
              {required && <span className="ml-0.5 text-rose-500">*</span>}
            </span>
            <input
              className={fieldClass}
              required={required}
              placeholder={placeholder}
              value={draft[key]}
              onChange={(event) => update(key, event.target.value)}
              autoComplete="off"
            />
            {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
          </label>
        ))}
      </div>

      {!gym && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Initial owner account</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {([
              ['ownerName', 'Owner name', 'text', 'e.g. Rohan Mehta', undefined],
              ['ownerEmail', 'Owner email', 'email', 'owner@yourgym.in', undefined],
              ['ownerPhone', 'Owner phone', 'tel', '9876543210 or +919876543210', 'Unique WhatsApp number for bot commands'],
              ['ownerPassword', 'Temporary password', 'password', 'Minimum 8 characters', 'At least 8 characters'],
            ] as const).map(([key, label, type, placeholder, hint]) => (
              <label key={key} className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {label}
                  <span className="ml-0.5 text-rose-500">*</span>
                </span>
                <input
                  type={type}
                  className={fieldClass}
                  required
                  placeholder={placeholder}
                  minLength={key === 'ownerPassword' ? 8 : undefined}
                  autoComplete={key === 'ownerPassword' ? 'new-password' : 'off'}
                  value={draft[key]}
                  onChange={(event) => update(key, event.target.value)}
                />
                {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 pt-4 sm:flex-row">
        <Button onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? 'Saving…' : gym ? 'Save gym details' : 'Create gym and owner'}
        </Button>
      </div>
    </form>
  );
}

export function SuperAdminDashboardPage() {
  const { admin, logout } = useSuperAdmin();
  const navigate = useNavigate();
  const [section, setSection] = useState<Section>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [gyms, setGyms] = useState<SuperAdminGym[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState('');
  const [modalError, setModalError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [modal, setModal] = useState<Modal>(null);
  const [selectedGym, setSelectedGym] = useState<SuperAdminGym | null>(null);
  const [details, setDetails] = useState<GymDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [selectedOwner, setSelectedOwner] = useState<SuperAdminOwner | null>(null);
  const [ownerPassword, setOwnerPassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const [stats, gymResponse] = await Promise.all([
        superAdminFetch<OverviewStats>('/api/super-admin/overview'),
        superAdminFetch<{ gyms: SuperAdminGym[] }>('/api/super-admin/gyms'),
      ]);
      setOverview(stats);
      setGyms(gymResponse.gyms);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load platform data';
      setPageError(message);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData().catch(() => undefined);
  }, [loadData]);

  const filteredGyms = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return gyms.filter((gym) => {
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' ? gym.isActive : !gym.isActive);
      const matchesSearch =
        !needle ||
        [
          gym.name,
          gym.slug,
          gym.city ?? '',
          ...(gym.owners?.flatMap((owner) => [owner.name, owner.email, owner.phone]) ?? []),
        ].some((value) =>
          value.toLowerCase().includes(needle),
        );
      return matchesStatus && matchesSearch;
    });
  }, [gyms, query, statusFilter]);

  const runAction = async (
    action: () => Promise<void>,
    successMessage: string,
    errorTarget: 'page' | 'modal' = 'page',
  ) => {
    setPageError('');
    setModalError('');
    setNotice('');
    setBusy(true);
    try {
      await action();
      setNotice(successMessage);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The requested action failed';
      if (errorTarget === 'modal') setModalError(message);
      else setPageError(message);
    } finally {
      setBusy(false);
    }
  };

  const closeModal = () => {
    setModal(null);
    setModalError('');
    setSelectedGym(null);
    setDetails(null);
    setSelectedOwner(null);
    setOwnerPassword('');
    setDeleteConfirmation('');
  };

  const openCreateModal = () => {
    setModalError('');
    setSelectedGym(null);
    setModal('create');
  };

  const openEditModal = (gym: SuperAdminGym) => {
    setModalError('');
    setDetails(null);
    setSelectedGym(gym);
    setModal('edit');
  };

  const openDeleteModal = (gym: SuperAdminGym) => {
    setModalError('');
    setDeleteConfirmation('');
    setSelectedGym(gym);
    setModal('delete');
  };

  const openDetails = async (gym: SuperAdminGym) => {
    setSelectedGym(gym);
    setDetails(null);
    setModalError('');
    setDetailsLoading(true);
    setModal('details');
    try {
      const result = await superAdminFetch<GymDetails>(`/api/super-admin/gyms/${gym.id}`);
      setDetails(result);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Unable to load gym details');
    } finally {
      setDetailsLoading(false);
    }
  };

  const openOwnerPasswordShortcut = (gym: SuperAdminGym) => {
    const owners = gym.owners ?? [];
    if (owners.length === 1) {
      setModalError('');
      setSelectedGym(gym);
      setSelectedOwner(owners[0]);
      setOwnerPassword('');
      setModal('owner-password');
      return;
    }
    void openDetails(gym);
  };

  const saveGym = async (draft: GymDraft) => {
    const isEdit = modal === 'edit' && selectedGym;
    await runAction(async () => {
      if (isEdit && selectedGym) {
        await superAdminFetch(`/api/super-admin/gyms/${selectedGym.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: draft.name,
            slug: draft.slug,
            city: draft.city || null,
            address: draft.address || null,
            phone: draft.phone || null,
            tagline: draft.tagline || null,
            currency: draft.currency,
          }),
        });
      } else {
        await superAdminFetch('/api/super-admin/gyms', {
          method: 'POST',
          body: JSON.stringify(draft),
        });
      }
      closeModal();
      await loadData().catch(() => undefined);
    }, isEdit ? 'Gym details updated.' : 'Gym and owner account created.', 'modal');
  };

  const toggleGymStatus = (gym: SuperAdminGym) => {
    void runAction(async () => {
      await superAdminFetch(`/api/super-admin/gyms/${gym.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !gym.isActive }),
      });
      await loadData().catch(() => undefined);
    }, gym.isActive ? 'Gym deactivated.' : 'Gym reactivated.', 'page');
  };

  const submitOwnerPassword = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedGym || !selectedOwner) return;
    void runAction(async () => {
      await superAdminFetch(`/api/super-admin/gyms/${selectedGym.id}/owner-password`, {
        method: 'POST',
        body: JSON.stringify({ ownerId: selectedOwner.id, password: ownerPassword }),
      });
      closeModal();
    }, 'Owner password reset. Existing owner sessions were revoked.', 'modal');
  };

  const deleteGym = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedGym) return;
    void runAction(async () => {
      await superAdminFetch(`/api/super-admin/gyms/${selectedGym.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmSlug: deleteConfirmation.trim() }),
      });
      closeModal();
      await loadData().catch(() => undefined);
    }, 'Gym permanently deleted.', 'modal');
  };

  const signOut = async () => {
    await logout();
    navigate('/super-admin/login', { replace: true });
  };

  const statCards = overview
    ? [
        { label: 'Total gyms', value: overview.totalGyms.toLocaleString('en-IN'), icon: Building2, color: 'bg-emerald-50 text-emerald-700' },
        { label: 'Active gyms', value: overview.activeGyms.toLocaleString('en-IN'), icon: Activity, color: 'bg-sky-50 text-sky-700' },
        { label: 'Inactive gyms', value: overview.inactiveGyms.toLocaleString('en-IN'), icon: ShieldCheck, color: 'bg-amber-50 text-amber-700' },
        { label: 'Total members', value: overview.totalMembers.toLocaleString('en-IN'), icon: Users, color: 'bg-violet-50 text-violet-700' },
        { label: 'Gym owners', value: overview.totalOwners.toLocaleString('en-IN'), icon: UserRound, color: 'bg-indigo-50 text-indigo-700' },
        { label: 'Paid transactions', value: overview.totalPayments.toLocaleString('en-IN'), icon: CreditCard, color: 'bg-teal-50 text-teal-700' },
        { label: 'Platform revenue', value: currencyFromPaise(overview.totalRevenuePaise), icon: CircleDollarSign, color: 'bg-orange-50 text-orange-700' },
      ]
    : [];

  const nav = (
    <div className="flex h-full flex-col bg-[#101915] text-slate-200">
      <div className="flex items-center justify-between px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400 text-slate-950">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-tight text-white">FitKhata</p>
            <p className="text-[11px] text-slate-400">Platform console</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-3 mb-5 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-300">Workspace</p>
        <p className="mt-1 text-sm font-semibold text-white">Super Admin</p>
        <p className="mt-0.5 truncate text-xs text-slate-400">{admin?.email}</p>
      </div>

      <p className="px-5 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
        Platform
      </p>
      <nav className="space-y-1 px-3">
        {([
          ['overview', 'Overview', LayoutDashboard],
          ['gyms', 'Gym management', Building2],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setSection(key);
              setMobileOpen(false);
            }}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-semibold transition ${
              section === key
                ? 'bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-400/20'
                : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-auto border-t border-white/10 p-3">
        <div className="mb-2 rounded-xl px-3 py-2">
          <p className="truncate text-xs font-semibold text-white">{admin?.name}</p>
          <p className="truncate text-[11px] text-slate-400">Platform administrator</p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f5f7f6] lg:flex">
      <aside className="hidden w-[260px] shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{nav}</div>
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            className="fixed inset-0 bg-slate-950/55"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-[280px] max-w-[85vw]">{nav}</div>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-sm font-bold text-slate-950">
                {section === 'overview' ? 'Platform overview' : 'Gym management'}
              </p>
              <p className="hidden text-xs text-slate-500 sm:block">
                {section === 'overview'
                  ? 'Monitor the health and activity of FitKhata'
                  : 'Manage tenant accounts and owner access'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              onClick={() => void loadData().catch(() => undefined)}
              disabled={loading}
              variant="quiet"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <span className="hidden h-8 w-px bg-slate-200 sm:block" />
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-slate-800">{admin?.name}</p>
              <p className="text-[11px] text-slate-500">Super Admin</p>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-7 sm:py-8 xl:px-10">
          {(pageError || notice) && (
            <div
              role={pageError ? 'alert' : 'status'}
              className={`mb-5 flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
                pageError
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <span>{pageError || notice}</span>
              <button
                type="button"
                onClick={() => {
                  setPageError('');
                  setNotice('');
                }}
                aria-label="Dismiss message"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {section === 'overview' ? (
            <section>
              <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">
                    FitKhata platform
                  </p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                    Good to see you, {admin?.name.split(' ')[0]}
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Here’s what’s happening across your gym network.
                  </p>
                </div>
                <Button variant="primary" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" /> Add a gym
                </Button>
              </div>

              {loading && !overview ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  Loading platform metrics…
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {statCards.map(({ label, value, icon: Icon, color }) => (
                    <article key={label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-900/[0.02]">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-slate-500">{label}</p>
                          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-950">{value}</p>
                        </div>
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${color}`}>
                          <Icon className="h-[18px] w-[18px]" />
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/[0.02]">
                <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                  <div>
                    <h2 className="text-sm font-bold text-slate-950">Recently added gyms</h2>
                    <p className="mt-0.5 text-xs text-slate-500">Latest tenant accounts on the platform</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('gyms')}
                    className="text-left text-xs font-bold text-emerald-700 hover:text-emerald-800 sm:text-right"
                  >
                    Manage all gyms →
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {gyms.slice(0, 5).map((gym) => (
                    <div key={gym.id} className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
                      <button
                        type="button"
                        onClick={() => void openDetails(gym)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left transition hover:opacity-80"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                          <Building2 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{gym.name}</p>
                          <p className="truncate text-xs text-slate-500">/{gym.slug}{gym.city ? ` · ${gym.city}` : ''}</p>
                        </div>
                      </button>
                      <StatusPill active={gym.isActive} />
                    </div>
                  ))}
                  {!loading && gyms.length === 0 && (
                    <div className="px-6 py-10 text-center text-sm text-slate-500">No gyms have been created yet.</div>
                  )}
                </div>
              </section>
            </section>
          ) : (
            <section>
              <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">Tenant directory</p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Gym management</h1>
                  <p className="mt-1 text-sm text-slate-500">Search, review and manage gym accounts and access.</p>
                </div>
                <Button variant="primary" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" /> Add a gym
                </Button>
              </div>

              <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search gym name, slug or city"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
                  aria-label="Filter by gym status"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-emerald-500"
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active only</option>
                  <option value="inactive">Inactive only</option>
                </select>
                <span className="text-xs text-slate-500">{filteredGyms.length} of {gyms.length} gyms</span>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-900/[0.02]">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left">
                    <thead className="bg-slate-50/80">
                      <tr className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                        <th className="px-5 py-3.5">Gym</th>
                        <th className="px-4 py-3.5">Owner</th>
                        <th className="px-4 py-3.5">Location</th>
                        <th className="px-4 py-3.5">Created</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredGyms.map((gym) => (
                        <tr key={gym.id} className="transition hover:bg-slate-50/70">
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                                <Building2 className="h-4 w-4" />
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-slate-900">{gym.name}</p>
                                <p className="text-xs text-slate-500">/{gym.slug}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            {gym.owners && gym.owners.length > 0 ? (
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-slate-800">{gym.owners[0].name}</p>
                                <p className="truncate text-xs text-slate-500">{gym.owners[0].email}</p>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">No owner</span>
                            )}
                          </td>
                          <td className="px-4 py-4 text-sm text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 text-slate-400" />
                              {gym.city || '—'}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-sm text-slate-600">{displayDate(gym.createdAt)}</td>
                          <td className="px-4 py-4"><StatusPill active={gym.isActive} /></td>
                          <td className="px-5 py-4">
                            <div className="flex justify-end gap-1">
                              <IconButton title="View details" onClick={() => void openDetails(gym)}><Eye className="h-4 w-4" /></IconButton>
                              <IconButton title="Edit gym" onClick={() => openEditModal(gym)}><Pencil className="h-4 w-4" /></IconButton>
                              <IconButton title="Reset owner password" onClick={() => openOwnerPasswordShortcut(gym)}><KeyRound className="h-4 w-4" /></IconButton>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => toggleGymStatus(gym)}
                                title={gym.isActive ? 'Deactivate gym' : 'Reactivate gym'}
                                aria-label={gym.isActive ? 'Deactivate gym' : 'Reactivate gym'}
                                className={`rounded-lg p-2 transition disabled:opacity-40 ${
                                  gym.isActive
                                    ? 'text-amber-700 hover:bg-amber-50'
                                    : 'text-emerald-700 hover:bg-emerald-50'
                                }`}
                              >
                                {gym.isActive ? <Ban className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                              </button>
                              {!gym.isActive && (
                                <IconButton
                                  title="Delete inactive gym"
                                  onClick={() => openDeleteModal(gym)}
                                  tone="danger"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </IconButton>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      {loading && filteredGyms.length === 0 && (
                        <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">Loading gyms…</td></tr>
                      )}
                      {!loading && filteredGyms.length === 0 && (
                        <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">No gyms match your search and status filter.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {modal === 'create' && (
        <ModalFrame
          title="Add a gym"
          description="Create a tenant and its initial owner account."
          error={modalError}
          onClose={closeModal}
        >
          <GymForm key="create-gym" gym={null} busy={busy} onCancel={closeModal} onSave={saveGym} />
        </ModalFrame>
      )}

      {modal === 'edit' && selectedGym && (
        <ModalFrame
          title="Edit gym"
          description={`Update profile and tenant information for ${selectedGym.name}.`}
          error={modalError}
          onClose={closeModal}
        >
          <GymForm key={selectedGym.id} gym={selectedGym} busy={busy} onCancel={closeModal} onSave={saveGym} />
        </ModalFrame>
      )}

      {modal === 'details' && selectedGym && (
        <ModalFrame
          title={selectedGym.name}
          description={`Gym account · /${selectedGym.slug}`}
          error={modalError}
          onClose={closeModal}
        >
          {detailsLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading gym details…</div>
          ) : details ? (
            <div className="space-y-6">
              <div className="grid gap-3 sm:grid-cols-4">
                {[
                  ['Owners', details.statistics.owners],
                  ['Members', details.statistics.members],
                  ['Plans', details.statistics.plans],
                  ['Paid transactions', details.statistics.payments],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">{label}</p>
                    <p className="mt-1 text-lg font-bold text-slate-900">{value}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3">
                <span className="text-sm font-semibold text-slate-700">Recorded paid revenue</span>
                <span className="text-lg font-bold text-emerald-800">{currencyFromPaise(details.statistics.revenuePaise)}</span>
              </div>
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Owner accounts</h3>
                  <StatusPill active={details.gym.isActive} />
                </div>
                <div className="space-y-2">
                  {details.owners.map((owner) => (
                    <div key={owner.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{owner.name}</p>
                        <p className="truncate text-xs text-slate-500">{owner.email} · {owner.phone}</p>
                      </div>
                      <Button
                        onClick={() => {
                          setModalError('');
                          setSelectedOwner(owner);
                          setOwnerPassword('');
                          setModal('owner-password');
                        }}
                        disabled={busy}
                      >
                        Reset password
                      </Button>
                    </div>
                  ))}
                  {details.owners.length === 0 && (
                    <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">No owner accounts found.</p>
                  )}
                </div>
              </div>
              <div className="flex justify-end border-t border-slate-100 pt-4">
                <Button onClick={() => openEditModal(details.gym)}>Edit gym</Button>
              </div>
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-slate-500">Gym details could not be loaded.</p>
          )}
        </ModalFrame>
      )}

      {modal === 'owner-password' && selectedGym && selectedOwner && (
        <ModalFrame
          title="Reset owner password"
          description={`Set a new password for ${selectedOwner.name} at ${selectedGym.name}.`}
          error={modalError}
          onClose={closeModal}
        >
          <form onSubmit={submitOwnerPassword} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">New password</span>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={ownerPassword}
                onChange={(event) => setOwnerPassword(event.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
              />
            </label>
            <p className="text-xs leading-5 text-amber-700">
              This immediately revokes the owner’s existing gym sessions.
            </p>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button onClick={closeModal} disabled={busy}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? 'Resetting…' : 'Reset password'}
              </Button>
            </div>
          </form>
        </ModalFrame>
      )}

      {modal === 'delete' && selectedGym && (
        <ModalFrame
          title="Permanently delete gym?"
          description="This removes the gym and its related tenant data. This action cannot be undone."
          error={modalError}
          onClose={closeModal}
        >
          <form onSubmit={deleteGym} className="space-y-4">
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-800">
              <strong>{selectedGym.name}</strong> is inactive. Confirm its exact slug to continue:
              <code className="ml-1 rounded bg-rose-100 px-1.5 py-0.5 font-semibold">{selectedGym.slug}</code>
            </div>
            <input
              required
              value={deleteConfirmation}
              onChange={(event) => setDeleteConfirmation(event.target.value)}
              placeholder="Type the gym slug exactly"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10"
            />
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button onClick={closeModal} disabled={busy}>Cancel</Button>
              <Button type="submit" variant="danger" disabled={busy || deleteConfirmation.trim() !== selectedGym.slug}>
                {busy ? 'Deleting…' : 'Delete gym permanently'}
              </Button>
            </div>
          </form>
        </ModalFrame>
      )}
    </div>
  );
}

function StatusPill({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
      active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
    }`}>
      <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}

function IconButton({
  children,
  title,
  onClick,
  tone = 'default',
}: {
  children: ReactNode;
  title: string;
  onClick: () => void;
  tone?: 'default' | 'danger';
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`rounded-lg p-2 transition ${
        tone === 'danger'
          ? 'text-rose-600 hover:bg-rose-50'
          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      {children}
    </button>
  );
}
