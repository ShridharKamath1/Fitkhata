import { prisma } from './prisma';
import { diffInCalendarDays, startOfMonth, startOfNextMonth } from './format';

export type MembershipBadgeStatus =
  | 'active'
  | 'expiring_soon'
  | 'due_today'
  | 'overdue'
  | 'pending'
  | 'cancelled';

export function deriveMembershipStatus(
  rawStatus: string,
  currentPeriodEnd: Date,
  now: Date = new Date(),
): { badge: MembershipBadgeStatus; daysLeft: number } {
  const daysLeft = diffInCalendarDays(currentPeriodEnd, now);

  if (rawStatus === 'cancelled') return { badge: 'cancelled', daysLeft };
  if (rawStatus === 'pending') return { badge: 'pending', daysLeft };
  if (daysLeft < 0) return { badge: 'overdue', daysLeft };
  if (daysLeft === 0) return { badge: 'due_today', daysLeft };
  if (daysLeft <= 7) return { badge: 'expiring_soon', daysLeft };
  return { badge: 'active', daysLeft };
}

export interface HisabSummary {
  scopeLabel: string;
  gymName: string;
  activeMembers: number;
  expiringIn7Days: number;
  dueTodayCount: number;
  overdueCount: number;
  pendingOnboardingCount: number;
  cashCollectedPaise: number;
  onlineCollectedPaise: number;
  totalRevenuePaise: number;
  pendingDuesPaise: number;
  paymentsCount: number;
}

export async function computeGymHisab(
  gymId: string,
  scope: 'all' | 'this_month' | 'today' = 'this_month',
): Promise<HisabSummary> {
  const now = new Date();
  const gym = await prisma.gym.findUniqueOrThrow({ where: { id: gymId } });

  const memberships = await prisma.membership.findMany({
    where: { gymId, status: { not: 'cancelled' } },
    include: { plan: true },
  });

  // Deduplicate to latest membership per member so metrics stay clean
  const latestByMember = new Map<string, (typeof memberships)[number]>();
  for (const m of memberships) {
    const existing = latestByMember.get(m.memberId);
    if (!existing || m.createdAt > existing.createdAt) {
      latestByMember.set(m.memberId, m);
    }
  }

  let activeMembers = 0;
  let expiringIn7Days = 0;
  let dueTodayCount = 0;
  let overdueCount = 0;
  let pendingOnboardingCount = 0;
  let pendingDuesPaise = 0;

  for (const m of latestByMember.values()) {
    const { badge, daysLeft } = deriveMembershipStatus(m.status, m.currentPeriodEnd, now);
    if (badge === 'pending') {
      pendingOnboardingCount += 1;
      pendingDuesPaise += m.plan.pricePaise;
    } else if (badge === 'overdue') {
      overdueCount += 1;
      pendingDuesPaise += m.plan.pricePaise;
    } else if (badge === 'due_today') {
      activeMembers += 1;
      dueTodayCount += 1;
      expiringIn7Days += 1;
      pendingDuesPaise += m.plan.pricePaise;
    } else if (badge === 'expiring_soon') {
      activeMembers += 1;
      if (daysLeft <= 7) expiringIn7Days += 1;
    } else if (badge === 'active') {
      activeMembers += 1;
    }
  }

  const paidWhere: {
    gymId: string;
    status: string;
    paidAt?: { gte: Date; lt: Date };
  } = {
    gymId,
    status: 'paid',
  };

  let scopeLabel = 'This Month';
  if (scope === 'this_month') {
    paidWhere.paidAt = { gte: startOfMonth(now), lt: startOfNextMonth(now) };
    scopeLabel = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  } else if (scope === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    paidWhere.paidAt = { gte: start, lt: end };
    scopeLabel = 'Today';
  } else {
    scopeLabel = 'All Time';
  }

  const payments = await prisma.payment.findMany({ where: paidWhere });

  let cashCollectedPaise = 0;
  let onlineCollectedPaise = 0;
  for (const p of payments) {
    if (p.method === 'cash' || p.method === 'manual') {
      cashCollectedPaise += p.amountPaise;
    } else {
      onlineCollectedPaise += p.amountPaise;
    }
  }

  return {
    scopeLabel,
    gymName: gym.name,
    activeMembers,
    expiringIn7Days,
    dueTodayCount,
    overdueCount,
    pendingOnboardingCount,
    cashCollectedPaise,
    onlineCollectedPaise,
    totalRevenuePaise: cashCollectedPaise + onlineCollectedPaise,
    pendingDuesPaise,
    paymentsCount: payments.length,
  };
}
