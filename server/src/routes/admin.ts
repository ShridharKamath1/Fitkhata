import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { computeGymHisab, deriveMembershipStatus } from '../lib/membershipStatus';
import { isValidPhone, normalizePhone, phoneLast4 } from '../lib/phone';
import { formatDateIN, formatINR, parseJsonSafe, startOfDay } from '../lib/format';
import { recordManualOrCashRenewal } from '../services/renewalService';
import { findReminderCandidates, runReminderQueue } from '../services/reminderService';
import { createOrReuseCheckoutSession } from '../services/paymentProvider';
import { sendWhatsAppMessage } from '../services/whatsapp';
import { env } from '../config/env';

export const adminRouter = Router();

// Every route under /api/admin requires authenticated owner session and scopes strictly to req.auth!.gymId
adminRouter.use(requireAuth);

// 1. Dashboard Overview KPIs + Live Hisab + Activity + Upcoming Renewals
adminRouter.get('/overview', async (req, res) => {
  const gymId = req.auth!.gymId;
  const scope = req.query.scope === 'all' ? 'all' : req.query.scope === 'today' ? 'today' : 'this_month';

  const [hisab, allTimeHisab, candidates, recentPayments, recentAudit, waCount] = await Promise.all([
    computeGymHisab(gymId, scope),
    computeGymHisab(gymId, 'all'),
    findReminderCandidates(gymId),
    prisma.payment.findMany({
      where: { gymId, status: 'paid' },
      orderBy: { paidAt: 'desc' },
      take: 6,
      include: { member: true, plan: true },
    }),
    prisma.auditLog.findMany({
      where: { gymId },
      orderBy: { createdAt: 'desc' },
      take: 8,
    }),
    prisma.whatsAppMessageLog.count({ where: { gymId } }),
  ]);

  res.json({
    hisab,
    allTimeHisab,
    remindersPending: candidates.filter((c) => !c.alreadySent).length,
    upcomingRenewals: candidates.slice(0, 6),
    recentPayments: recentPayments.map((p) => ({
      id: p.id,
      paymentId: p.paymentId,
      memberName: p.member.name,
      planName: p.plan.name,
      amountPaise: p.amountPaise,
      method: p.method,
      provider: p.provider,
      paidAt: p.paidAt?.toISOString() ?? p.createdAt.toISOString(),
    })),
    recentAudit,
    whatsappMessagesSent: waCount,
    joinUrl: `${env.appBaseUrl}/join/${req.auth!.gym.slug}`,
  });
});

// 2. Members list with status filters & search
adminRouter.get('/members', async (req, res) => {
  const gymId = req.auth!.gymId;
  const statusFilter = String(req.query.status || 'all');
  const q = String(req.query.q || '').trim().toLowerCase();

  const members = await prisma.member.findMany({
    where: { gymId },
    orderBy: { createdAt: 'desc' },
    include: {
      memberships: {
        where: { status: { not: 'cancelled' } },
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { plan: true },
      },
      payments: {
        where: { status: 'paid' },
        orderBy: { paidAt: 'desc' },
      },
    },
  });

  const rows = members
    .map((m) => {
      const ms = m.memberships[0] ?? null;
      const derived = ms
        ? deriveMembershipStatus(ms.status, ms.currentPeriodEnd)
        : { badge: 'cancelled' as const, daysLeft: 0 };
      const totalPaidPaise = m.payments.reduce((sum, p) => sum + p.amountPaise, 0);
      return {
        id: m.id,
        name: m.name,
        phone: m.phone,
        last4: phoneLast4(m.phone),
        emergencyContact: m.emergencyContact,
        notes: m.notes,
        createdAt: m.createdAt.toISOString(),
        membership: ms
          ? {
              id: ms.id,
              status: ms.status,
              badge: derived.badge,
              daysLeft: derived.daysLeft,
              planId: ms.planId,
              planName: ms.plan.name,
              pricePaise: ms.plan.pricePaise,
              durationDays: ms.plan.durationDays,
              startDate: ms.startDate.toISOString(),
              currentPeriodStart: ms.currentPeriodStart.toISOString(),
              currentPeriodEnd: ms.currentPeriodEnd.toISOString(),
            }
          : null,
        totalPaidPaise,
        paymentCount: m.payments.length,
        lastPaymentAt: m.payments[0]?.paidAt?.toISOString() ?? null,
      };
    })
    .filter((row) => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'expiring') {
          if (row.membership?.badge !== 'expiring_soon' && row.membership?.badge !== 'due_today') {
            return false;
          }
        } else if (row.membership?.badge !== statusFilter) {
          return false;
        }
      }
      if (q) {
        return (
          row.name.toLowerCase().includes(q) ||
          row.phone.toLowerCase().includes(q) ||
          row.last4.includes(q) ||
          (row.membership?.planName.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });

  res.json({ members: rows });
});

// Add member directly from dashboard
const createMemberSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(8).max(20),
  planId: z.string().min(1),
  startDate: z.string().optional(),
  emergencyContact: z.string().trim().max(120).optional(),
  collectCashNow: z.boolean().optional(),
});

adminRouter.post('/members', async (req, res) => {
  const parsed = createMemberSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid member data' });
    return;
  }

  const gymId = req.auth!.gymId;
  const phone = normalizePhone(parsed.data.phone);
  if (!isValidPhone(phone)) {
    res.status(400).json({ error: 'Please provide a valid phone number with country code.' });
    return;
  }

  const plan = await prisma.plan.findFirst({ where: { id: parsed.data.planId, gymId } });
  if (!plan) {
    res.status(404).json({ error: 'Plan not found in your gym' });
    return;
  }

  const duplicate = await prisma.member.findUnique({
    where: { gymId_phone: { gymId, phone } },
  });
  if (duplicate) {
    res.status(409).json({ error: `A member with ${phone} already exists (${duplicate.name}).` });
    return;
  }

  const startDate = parsed.data.startDate ? startOfDay(new Date(parsed.data.startDate)) : startOfDay(new Date());

  const { member, membership } = await prisma.$transaction(async (tx) => {
    const m = await tx.member.create({
      data: {
        gymId,
        name: parsed.data.name,
        phone,
        emergencyContact: parsed.data.emergencyContact || null,
      },
    });
    const ms = await tx.membership.create({
      data: {
        gymId,
        memberId: m.id,
        planId: plan.id,
        status: 'pending',
        startDate,
        currentPeriodStart: startDate,
        currentPeriodEnd: startDate,
      },
    });
    await tx.auditLog.create({
      data: {
        gymId,
        actorType: 'owner',
        actorId: req.auth!.ownerId,
        action: 'member_created',
        entityType: 'Member',
        entityId: m.id,
        summary: `Added member ${m.name} (${plan.name}) from admin dashboard`,
      },
    });
    return { member: m, membership: ms };
  });

  if (parsed.data.collectCashNow) {
    const renewal = await recordManualOrCashRenewal({
      gymId,
      membershipId: membership.id,
      method: 'cash',
      actorType: 'owner',
      actorId: req.auth!.ownerId,
      notes: 'Collected on signup',
    });
    res.status(201).json({ ok: true, member, membership, renewal });
    return;
  }

  res.status(201).json({ ok: true, member, membership });
});

// Member detail + payment history drawer
adminRouter.get('/members/:memberId/history', async (req, res) => {
  const member = await prisma.member.findFirst({
    where: { id: req.params.memberId, gymId: req.auth!.gymId },
    include: {
      memberships: {
        orderBy: { createdAt: 'desc' },
        include: { plan: true },
      },
      payments: {
        orderBy: { createdAt: 'desc' },
        include: { plan: true, createdByOwner: { select: { name: true } } },
      },
      reminders: {
        orderBy: { sentAt: 'desc' },
        take: 10,
      },
    },
  });

  if (!member) {
    res.status(404).json({ error: 'Member not found' });
    return;
  }

  res.json({
    member: {
      id: member.id,
      name: member.name,
      phone: member.phone,
      emergencyContact: member.emergencyContact,
      notes: member.notes,
      createdAt: member.createdAt.toISOString(),
    },
    memberships: member.memberships.map((ms) => ({
      id: ms.id,
      planName: ms.plan.name,
      pricePaise: ms.plan.pricePaise,
      durationDays: ms.plan.durationDays,
      status: ms.status,
      ...deriveMembershipStatus(ms.status, ms.currentPeriodEnd),
      startDate: ms.startDate.toISOString(),
      currentPeriodStart: ms.currentPeriodStart.toISOString(),
      currentPeriodEnd: ms.currentPeriodEnd.toISOString(),
    })),
    payments: member.payments.map((p) => ({
      id: p.id,
      paymentId: p.paymentId,
      eventId: p.eventId,
      checkoutToken: p.checkoutToken,
      planName: p.plan.name,
      amountPaise: p.amountPaise,
      method: p.method,
      provider: p.provider,
      status: p.status,
      periodStart: p.periodStart?.toISOString() ?? null,
      periodEnd: p.periodEnd?.toISOString() ?? null,
      paidAt: p.paidAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
      recordedBy: p.createdByOwner?.name ?? null,
      notes: p.notes,
    })),
    reminders: member.reminders,
  });
});

// Manual / Cash / UPI renewal action
const renewSchema = z.object({
  membershipId: z.string().min(1),
  method: z.enum(['cash', 'upi', 'manual']).default('cash'),
  amountPaise: z.number().int().positive().optional(),
  notes: z.string().max(250).optional(),
  sendMemberConfirmation: z.boolean().default(true),
});

adminRouter.post('/members/renew', async (req, res) => {
  const parsed = renewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid renewal data' });
    return;
  }

  try {
    const outcome = await recordManualOrCashRenewal({
      gymId: req.auth!.gymId,
      membershipId: parsed.data.membershipId,
      method: parsed.data.method,
      amountPaise: parsed.data.amountPaise,
      actorType: 'owner',
      actorId: req.auth!.ownerId,
      notes: parsed.data.notes,
      sendMemberConfirmation: parsed.data.sendMemberConfirmation,
    });
    res.json({ ok: true, outcome });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Renewal failed' });
  }
});

// Generate & send online payment link to member on WhatsApp
adminRouter.post('/members/:membershipId/send-payment-link', async (req, res) => {
  const membership = await prisma.membership.findFirst({
    where: { id: req.params.membershipId, gymId: req.auth!.gymId },
    include: { member: true, plan: true, gym: true },
  });

  if (!membership) {
    res.status(404).json({ error: 'Membership not found' });
    return;
  }

  const checkout = await createOrReuseCheckoutSession({
    gymId: req.auth!.gymId,
    memberId: membership.memberId,
    membershipId: membership.id,
    planId: membership.planId,
    amountPaise: membership.plan.pricePaise,
    notes: `Payment link sent by ${req.auth!.owner.name}`,
  });

  const wa = await sendWhatsAppMessage({
    gymId: req.auth!.gymId,
    toPhone: membership.member.phone,
    fromPhone: membership.gym.phone || undefined,
    messageType: 'reminder',
    body:
      `Hi ${membership.member.name}, here is your payment link for ${membership.plan.name} at ${membership.gym.name} (${formatINR(membership.plan.pricePaise)}):\n` +
      `${checkout.checkoutUrl}\n` +
      `Current validity: ${formatDateIN(membership.currentPeriodEnd)}`,
    metadata: { checkoutUrl: checkout.checkoutUrl, membershipId: membership.id },
  });

  res.json({ ok: true, checkout, whatsapp: wa });
});

// 3. Plans CRUD
adminRouter.get('/plans', async (req, res) => {
  const plans = await prisma.plan.findMany({
    where: { gymId: req.auth!.gymId },
    orderBy: [{ sortOrder: 'asc' }, { pricePaise: 'asc' }],
    include: { _count: { select: { memberships: true } } },
  });

  res.json({
    plans: plans.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      pricePaise: p.pricePaise,
      durationDays: p.durationDays,
      features: parseJsonSafe<string[]>(p.featuresJson, []),
      isActive: p.isActive,
      sortOrder: p.sortOrder,
      memberCount: p._count.memberships,
    })),
  });
});

const planSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(200).optional(),
  pricePaise: z.number().int().positive(),
  durationDays: z.number().int().min(1).max(730),
  features: z.array(z.string().trim().min(1)).optional(),
  isActive: z.boolean().optional(),
});

adminRouter.post('/plans', async (req, res) => {
  const parsed = planSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plan data' });
    return;
  }

  const plan = await prisma.plan.create({
    data: {
      gymId: req.auth!.gymId,
      name: parsed.data.name,
      description: parsed.data.description || null,
      pricePaise: parsed.data.pricePaise,
      durationDays: parsed.data.durationDays,
      featuresJson: JSON.stringify(parsed.data.features ?? []),
      isActive: parsed.data.isActive ?? true,
    },
  });

  res.status(201).json({
    ok: true,
    plan: {
      ...plan,
      features: parseJsonSafe<string[]>(plan.featuresJson, []),
    },
  });
});

adminRouter.patch('/plans/:planId', async (req, res) => {
  const parsed = planSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update data' });
    return;
  }

  const existing = await prisma.plan.findFirst({
    where: { id: req.params.planId, gymId: req.auth!.gymId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Plan not found' });
    return;
  }

  const updated = await prisma.plan.update({
    where: { id: existing.id },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.pricePaise !== undefined ? { pricePaise: parsed.data.pricePaise } : {}),
      ...(parsed.data.durationDays !== undefined ? { durationDays: parsed.data.durationDays } : {}),
      ...(parsed.data.features !== undefined ? { featuresJson: JSON.stringify(parsed.data.features) } : {}),
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
    },
  });

  res.json({ ok: true, plan: { ...updated, features: parseJsonSafe<string[]>(updated.featuresJson, []) } });
});

// 4. Reminders Queue & Logs
adminRouter.get('/reminders/candidates', async (req, res) => {
  const candidates = await findReminderCandidates(req.auth!.gymId);
  res.json({ candidates });
});

adminRouter.post('/reminders/run', async (req, res) => {
  const summary = await runReminderQueue({
    gymId: req.auth!.gymId,
    actorType: 'owner',
    actorId: req.auth!.ownerId,
  });
  res.json({ ok: true, summary });
});

adminRouter.get('/reminders/logs', async (req, res) => {
  const logs = await prisma.reminderLog.findMany({
    where: { gymId: req.auth!.gymId },
    orderBy: { sentAt: 'desc' },
    take: 50,
    include: {
      member: { select: { name: true, phone: true } },
      membership: { select: { currentPeriodEnd: true, plan: { select: { name: true } } } },
    },
  });
  res.json({ logs });
});

// 5. WhatsApp Message Logs & Webhook Events & Audit Logs
adminRouter.get('/whatsapp/logs', async (req, res) => {
  const logs = await prisma.whatsAppMessageLog.findMany({
    where: { gymId: req.auth!.gymId },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json({ logs });
});

adminRouter.get('/webhooks/logs', async (req, res) => {
  const events = await prisma.webhookEvent.findMany({
    where: { gymId: req.auth!.gymId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ events });
});

adminRouter.get('/audit-logs', async (req, res) => {
  const logs = await prisma.auditLog.findMany({
    where: { gymId: req.auth!.gymId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ logs });
});
