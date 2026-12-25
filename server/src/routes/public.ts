import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { isValidPhone, normalizePhone } from '../lib/phone';
import { formatDateIN, formatINR, parseJsonSafe, startOfDay } from '../lib/format';
import {
  createOrReuseCheckoutSession,
  parsePaymentWebhookPayload,
  signSandboxPaymentWebhook,
} from '../services/paymentProvider';
import { sendWhatsAppMessage } from '../services/whatsapp';
import { processOnlinePaymentWebhookAtomic } from '../services/renewalService';

export const publicRouter = Router();

const joinSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name').max(100),
  countryCode: z.string().trim().default('+91'),
  phone: z.string().trim().min(8, 'Enter a valid WhatsApp number').max(20),
  planId: z.string().min(1, 'Please select a plan'),
  startDate: z.string().optional(),
  emergencyContact: z.string().trim().max(120).optional(),
});

// Public gym + plans metadata for QR onboarding page /join/:gymSlug
publicRouter.get('/public/gyms/:gymSlug', async (req, res) => {
  const gym = await prisma.gym.findUnique({
    where: { slug: req.params.gymSlug },
    include: {
      plans: {
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { pricePaise: 'asc' }],
      },
    },
  });

  if (!gym) {
    res.status(404).json({ error: 'Gym not found' });
    return;
  }

  res.json({
    gym: {
      id: gym.id,
      name: gym.name,
      slug: gym.slug,
      tagline: gym.tagline,
      city: gym.city,
      address: gym.address,
      phone: gym.phone,
      currency: gym.currency,
    },
    plans: gym.plans.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      pricePaise: p.pricePaise,
      durationDays: p.durationDays,
      features: parseJsonSafe<string[]>(p.featuresJson, []),
    })),
  });
});

// Public QR Member Onboarding submission
publicRouter.post('/public/gyms/:gymSlug/join', async (req, res) => {
  const parsed = joinSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
    return;
  }

  const gym = await prisma.gym.findUnique({
    where: { slug: req.params.gymSlug },
  });
  if (!gym) {
    res.status(404).json({ error: 'Gym not found' });
    return;
  }

  const plan = await prisma.plan.findFirst({
    where: { id: parsed.data.planId, gymId: gym.id, isActive: true },
  });
  if (!plan) {
    res.status(404).json({ error: 'Selected plan is unavailable' });
    return;
  }

  const fullPhone = parsed.data.phone.startsWith('+')
    ? normalizePhone(parsed.data.phone)
    : normalizePhone(parsed.data.phone, parsed.data.countryCode);

  if (!isValidPhone(fullPhone)) {
    res.status(400).json({ error: 'Please enter a valid WhatsApp number with country code.' });
    return;
  }

  const startDate = parsed.data.startDate ? startOfDay(new Date(parsed.data.startDate)) : startOfDay(new Date());
  if (Number.isNaN(startDate.getTime())) {
    res.status(400).json({ error: 'Invalid start date' });
    return;
  }

  // Ensure phone isn't already actively enrolled at this gym
  const existingMember = await prisma.member.findUnique({
    where: { gymId_phone: { gymId: gym.id, phone: fullPhone } },
    include: {
      memberships: {
        where: { status: { in: ['active', 'pending'] } },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  });

  if (existingMember?.memberships.some((m) => m.status === 'active' && m.currentPeriodEnd > new Date())) {
    res.status(409).json({
      error: `A member with ${fullPhone} already has an active membership at ${gym.name}. Please contact the front desk for renewal.`,
    });
    return;
  }

  // Create Member + initial pending Membership atomically
  const { member, membership } = await prisma.$transaction(async (tx) => {
    const savedMember = existingMember
      ? await tx.member.update({
          where: { id: existingMember.id },
          data: {
            name: parsed.data.name,
            emergencyContact: parsed.data.emergencyContact || existingMember.emergencyContact,
          },
        })
      : await tx.member.create({
          data: {
            gymId: gym.id,
            name: parsed.data.name,
            phone: fullPhone,
            emergencyContact: parsed.data.emergencyContact || null,
          },
        });

    const createdMembership = await tx.membership.create({
      data: {
        gymId: gym.id,
        memberId: savedMember.id,
        planId: plan.id,
        status: 'pending',
        startDate,
        currentPeriodStart: startDate,
        currentPeriodEnd: startDate,
      },
    });

    await tx.auditLog.create({
      data: {
        gymId: gym.id,
        actorType: 'public',
        actorId: savedMember.id,
        action: 'qr_member_joined',
        entityType: 'Member',
        entityId: savedMember.id,
        summary: `${savedMember.name} joined via QR link (${plan.name}, start ${formatDateIN(startDate)}) — awaiting payment`,
      },
    });

    return { member: savedMember, membership: createdMembership };
  });

  // Create unique payment checkout link
  const checkout = await createOrReuseCheckoutSession({
    gymId: gym.id,
    memberId: member.id,
    membershipId: membership.id,
    planId: plan.id,
    amountPaise: plan.pricePaise,
    notes: `QR Onboarding — ${plan.name}`,
  });

  // Trigger Welcome WhatsApp message
  const waResult = await sendWhatsAppMessage({
    gymId: gym.id,
    toPhone: member.phone,
    fromPhone: gym.phone || undefined,
    messageType: 'welcome',
    body:
      `Welcome to ${gym.name}, ${member.name}!\n` +
      `Your ${plan.name} registration (${plan.durationDays} days, starting ${formatDateIN(startDate)}) is ready.\n` +
      `Complete your payment of ${formatINR(plan.pricePaise)} to activate your membership:\n${checkout.checkoutUrl}`,
    metadata: {
      membershipId: membership.id,
      checkoutUrl: checkout.checkoutUrl,
      source: 'qr_join',
    },
  });

  res.status(201).json({
    ok: true,
    member: {
      id: member.id,
      name: member.name,
      phone: member.phone,
    },
    membership: {
      id: membership.id,
      status: membership.status,
      planName: plan.name,
      durationDays: plan.durationDays,
      startDate: membership.startDate.toISOString(),
    },
    checkout: {
      paymentId: checkout.paymentId,
      orderId: checkout.orderId,
      checkoutToken: checkout.checkoutToken,
      checkoutUrl: checkout.checkoutUrl,
      amountPaise: checkout.amountPaise,
      provider: checkout.provider,
    },
    whatsapp: {
      provider: waResult.provider,
      status: waResult.status,
      externalMessageId: waResult.externalMessageId,
    },
  });
});

// Public Checkout Session Lookup (/pay/:checkoutToken)
publicRouter.get('/checkout/:token', async (req, res) => {
  const payment = await prisma.payment.findUnique({
    where: { checkoutToken: req.params.token },
    include: {
      gym: true,
      member: true,
      plan: true,
      membership: true,
    },
  });

  if (!payment) {
    res.status(404).json({ error: 'Payment link not found or expired' });
    return;
  }

  res.json({
    payment: {
      id: payment.id,
      paymentId: payment.paymentId,
      orderId: payment.orderId,
      checkoutToken: payment.checkoutToken,
      amountPaise: payment.amountPaise,
      currency: payment.currency,
      status: payment.status,
      provider: payment.provider,
      method: payment.method,
      paidAt: payment.paidAt?.toISOString() ?? null,
      periodStart: payment.periodStart?.toISOString() ?? null,
      periodEnd: payment.periodEnd?.toISOString() ?? null,
    },
    gym: {
      name: payment.gym.name,
      slug: payment.gym.slug,
      city: payment.gym.city,
    },
    member: {
      name: payment.member.name,
      phone: payment.member.phone,
    },
    plan: {
      name: payment.plan.name,
      durationDays: payment.plan.durationDays,
      features: parseJsonSafe<string[]>(payment.plan.featuresJson, []),
    },
    membership: {
      status: payment.membership.status,
      currentPeriodEnd: payment.membership.currentPeriodEnd.toISOString(),
    },
  });
});

// Sandbox payment completion trigger (uses exact same signed webhook logic for real fidelity)
publicRouter.post('/checkout/:token/simulate-payment', async (req, res) => {
  const payment = await prisma.payment.findUnique({
    where: { checkoutToken: req.params.token },
    include: { membership: true },
  });

  if (!payment) {
    res.status(404).json({ error: 'Payment link not found' });
    return;
  }

  const eventId = `evt_sim_${payment.paymentId}`;
  const rawPayload = JSON.stringify({
    eventId,
    eventType: 'payment.captured',
    paymentId: payment.paymentId,
    orderId: payment.orderId,
    checkoutToken: payment.checkoutToken,
    amountPaise: payment.amountPaise,
    gymId: payment.gymId,
    membershipId: payment.membershipId,
    memberId: payment.memberId,
    planId: payment.planId,
  });

  const signature = signSandboxPaymentWebhook(rawPayload);
  const normalized = parsePaymentWebhookPayload('mock', JSON.parse(rawPayload));
  const result = await processOnlinePaymentWebhookAtomic({
    normalized,
    rawPayloadJson: rawPayload,
  });

  res.json({
    ok: true,
    signatureVerified: true,
    signaturePreview: `${signature.slice(0, 16)}...`,
    webhookStatus: result.status,
    reason: result.reason,
    renewal: result.outcome
      ? {
          idempotent: result.outcome.idempotent,
          paymentId: result.outcome.paymentId,
          periodStart: result.outcome.periodStart.toISOString(),
          periodEnd: result.outcome.periodEnd.toISOString(),
          amountPaise: result.outcome.amountPaise,
        }
      : null,
  });
});
