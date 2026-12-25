const DAY_MS = 24 * 60 * 60 * 1000;

export function formatINR(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

export function startOfDay(input: Date = new Date()): Date {
  const d = new Date(input);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(input: Date, days: number): Date {
  const d = new Date(input);
  d.setDate(d.getDate() + days);
  return d;
}

export function diffInCalendarDays(target: Date, base: Date = new Date()): number {
  const a = startOfDay(target).getTime();
  const b = startOfDay(base).getTime();
  return Math.round((a - b) / DAY_MS);
}

export function dateKey(input: Date): string {
  const y = input.getFullYear();
  const m = String(input.getMonth() + 1).padStart(2, '0');
  const d = String(input.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateIN(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function startOfMonth(input: Date = new Date()): Date {
  return new Date(input.getFullYear(), input.getMonth(), 1, 0, 0, 0, 0);
}

export function startOfNextMonth(input: Date = new Date()): Date {
  return new Date(input.getFullYear(), input.getMonth() + 1, 1, 0, 0, 0, 0);
}

/**
 * Computes the next active membership period cleanly:
 * - If membership is already active and currentPeriodEnd is in the future, extend from currentPeriodEnd.
 * - If pending with a future startDate, start from startDate.
 * - Otherwise start from today (start of day).
 */
export function computeRenewalPeriod(params: {
  currentStatus: string;
  startDate: Date;
  currentPeriodEnd: Date;
  durationDays: number;
  now?: Date;
}): { periodStart: Date; periodEnd: Date } {
  const now = params.now ?? new Date();
  const today = startOfDay(now);
  const currentEnd = startOfDay(params.currentPeriodEnd);
  const startDay = startOfDay(params.startDate);

  let periodStart: Date;
  if (params.currentStatus === 'active' && currentEnd.getTime() > today.getTime()) {
    periodStart = currentEnd;
  } else if (params.currentStatus === 'pending' && startDay.getTime() > today.getTime()) {
    periodStart = startDay;
  } else {
    periodStart = today;
  }

  const periodEnd = addDays(periodStart, params.durationDays);
  return { periodStart, periodEnd };
}

export function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
