import { prisma } from '../lib/prisma';
import { computeRenewalPeriod, formatDateIN, formatINR } from '../lib/format';
import { generateOpaqueToken } from '../lib/crypto';
import { sendWhatsAppMessage } from './whatsapp';
import type { NormalizedPaymentWebhook } from './paymentProvider';

export interface RenewalOutcome {
  idempotent: boolean;
  alreadyPaid?: boolean;
  gymId: string;
  memberId: string;
  memberName: string;
  memberPhone: string;
  membershipId: string;
  planName: string;
  paymentRecordId: string;
  paymentId: string;
  amountPaise: number;
  method: string;
  periodStart: Date;
  periodEnd: Date;
  message?: string;
}

/**
 * Atomic cash / UPI / manual renewal executed inside a Prisma transaction.
 */
export async function recordManualOrCashRenewal(params: {
  gymId: string;
  membershipId: string;
  method: 'cash' | 'upi' | 'manual';
  amountPaise?: number;
  actorType: 'owner' | 'whatsapp_owner';
  actorId: string;
  notes?: string;
  idempotencyPaymentId?: string;
  sendMemberConfirmation?: boolean;
}): Promise<RenewalOutcome> {
  const paymentId = params.idempotencyPaymentId || `pay_${params.method}_${generateOpaqueToken(8)}`;

  const outcome = await prisma.$transaction(async (tx) => {
    // Check idempotency if caller supplied a paymentId
    const existingPayment = await tx.payment.findUnique({
      where: { paymentId },
      include: { member: true, plan: true },
    });
    if (existingPayment) {
      return {
        idempotent: true,
        alreadyPaid: true,
        gymId: existingPayment.gymId,
        memberId: existingPayment.memberId,
        memberName: existingPayment.member.name,
        memberPhone: existingPayment.member.phone,
        membershipId: existingPayment.membershipId,
        planName: existingPayment.plan.name,
        paymentRecordId: existingPayment.id,
        paymentId: existingPayment.paymentId,
        amountPaise: existingPayment.amountPaise,
        method: existingPayment.method,
        periodStart: existingPayment.periodStart ?? new Date(),
        periodEnd: existingPayment.periodEnd ?? new Date(),
        gymName: '',
        gymPhone: '',
      };
    }

    const membership = await tx.membership.findFirst({
      where: { id: params.membershipId, gymId: params.gymId },
      include: { member: true, plan: true, gym: true },
    });
    if (!membership) {
      throw new Error('Membership not found for this gym');
    }

    const amountPaise = params.amountPaise ?? membership.plan.pricePaise;
    const { periodStart, periodEnd } = computeRenewalPeriod({
      currentStatus: membership.status,
      startDate: membership.startDate,
      currentPeriodEnd: membership.currentPeriodEnd,
      durationDays: membership.plan.durationDays,
    });

    const updatedMembership = await tx.membership.update({
      where: { id: membership.id },
      data: {
        status: 'active',
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
      },
    });

    const payment = await tx.payment.create({
      data: {
        gymId: params.gymId,
        memberId: membership.memberId,
        membershipId: membership.id,
        planId: membership.planId,
        amountPaise,
        currency: membership.gym.currency,
        method: params.method,
        status: 'paid',
        provider: params.method === 'cash' ? 'cash' : 'manual',
        paymentId,
        periodStart,
        periodEnd,
        paidAt: new Date(),
        createdByOwnerId: params.actorId,
        notes: params.notes,
      },
    });

    await tx.auditLog.create({
      data: {
        gymId: params.gymId,
        actorType: params.actorType,
        actorId: params.actorId,
        action: params.method === 'cash' ? 'cash_payment_recorded' : 'manual_renewal_recorded',
        entityType: 'Membership',
        entityId: updatedMembership.id,
        summary: `Recorded ${params.method.toUpperCase()} payment of ${formatINR(amountPaise)} for ${membership.member.name} (${membership.plan.name}) — active till ${formatDateIN(periodEnd)}`,
        detailsJson: JSON.stringify({
          paymentId: payment.paymentId,
          memberId: membership.memberId,
          method: params.method,
          amountPaise,
          periodStart: periodStart.toISOString(),
          periodEnd: periodEnd.toISOString(),
        }),
      },
    });

    return {
      idempotent: false,
      gymId: params.gymId,
      memberId: membership.memberId,
      memberName: membership.member.name,
      memberPhone: membership.member.phone,
      membershipId: membership.id,
      planName: membership.plan.name,
      paymentRecordId: payment.id,
      paymentId: payment.paymentId,
      amountPaise,
      method: params.method,
      periodStart,
      periodEnd,
      gymName: membership.gym.name,
      gymPhone: membership.gym.phone || '',
    };
  });

  if (!outcome.idempotent && params.sendMemberConfirmation !== false) {
    await sendWhatsAppMessage({
      gymId: outcome.gymId,
      toPhone: outcome.memberPhone,
      fromPhone: outcome.gymPhone || undefined,
      messageType: 'payment_confirmation',
      body:
        `Payment Received! Thank you, ${outcome.memberName}.\n` +
        `Gym: ${outcome.gymName}\n` +
        `Plan: ${outcome.planName}\n` +
        `Amount: ${formatINR(outcome.amountPaise)} (${outcome.method.toUpperCase()})\n` +
        `Active Till: ${formatDateIN(outcome.periodEnd)}\n` +
        `Ref: ${outcome.paymentId}`,
      metadata: { paymentId: outcome.paymentId, membershipId: outcome.membershipId },
    });
  }

  return outcome;
}

/**
 * Atomic online payment webhook processor with strict double-webhook idempotency
 * via BOTH WebhookEvent.eventId AND Payment.paymentId / Payment.status.
 */
export async function processOnlinePaymentWebhookAtomic(params: {
  normalized: NormalizedPaymentWebhook;
  rawPayloadJson: string;
}): Promise<{
  status: 'processed' | 'ignored_duplicate' | 'ignored_event';
  webhookEventId: string;
  outcome?: RenewalOutcome;
  reason?: string;
}> {
  const { normalized, rawPayloadJson } = params;

  if (!normalized.isPaidEvent) {
    const evt = await prisma.webhookEvent.upsert({
      where: { eventId: normalized.eventId },
      update: {},
      create: {
        gymId: normalized.gymId || null,
        provider: normalized.provider,
        eventId: normalized.eventId,
        eventType: normalized.eventType,
        signatureValid: true,
        payloadJson: rawPayloadJson,
        status: 'ignored_duplicate',
        resultJson: JSON.stringify({ note: 'Non-paid event ignored' }),
        processedAt: new Date(),
      },
    });
    return {
      status: 'ignored_event',
      webhookEventId: evt.id,
      reason: `Event type ${normalized.eventType} does not trigger renewal`,
    };
  }

  const txResult = await prisma.$transaction(async (tx) => {
    // 1. Check if eventId was already recorded & processed
    const existingEvent = await tx.webhookEvent.findUnique({
      where: { eventId: normalized.eventId },
    });
    if (existingEvent) {
      return {
        status: 'ignored_duplicate' as const,
        webhookEventId: existingEvent.id,
        reason: `Duplicate eventId ${normalized.eventId} already processed`,
        gymId: existingEvent.gymId || undefined,
      };
    }

    // 2. Find target payment record by paymentId, orderId, or checkoutToken
    let payment = normalized.paymentId
      ? await tx.payment.findUnique({
          where: { paymentId: normalized.paymentId },
          include: { member: true, membership: { include: { plan: true, gym: true } } },
        })
      : null;

    if (!payment && normalized.checkoutToken) {
      payment = await tx.payment.findUnique({
        where: { checkoutToken: normalized.checkoutToken },
        include: { member: true, membership: { include: { plan: true, gym: true } } },
      });
    }

    if (!payment && normalized.orderId) {
      payment = await tx.payment.findFirst({
        where: { orderId: normalized.orderId },
        include: { member: true, membership: { include: { plan: true, gym: true } } },
      });
    }

    // 3. If payment already marked paid, log duplicate webhook and DO NOT double-extend
    if (payment && payment.status === 'paid') {
      const dupEvt = await tx.webhookEvent.create({
        data: {
          gymId: payment.gymId,
          provider: normalized.provider,
          eventId: normalized.eventId,
          eventType: normalized.eventType,
          signatureValid: true,
          payloadJson: rawPayloadJson,
          status: 'ignored_duplicate',
          resultJson: JSON.stringify({
            idempotent: true,
            reason: 'Payment already marked paid; membership period NOT extended again',
            paymentId: payment.paymentId,
          }),
          processedAt: new Date(),
        },
      });
      return {
        status: 'ignored_duplicate' as const,
        webhookEventId: dupEvt.id,
        reason: `Payment ${payment.paymentId} already paid; prevented double renewal`,
        outcome: {
          idempotent: true,
          alreadyPaid: true,
          gymId: payment.gymId,
          memberId: payment.memberId,
          memberName: payment.member.name,
          memberPhone: payment.member.phone,
          membershipId: payment.membershipId,
          planName: payment.membership.plan.name,
          paymentRecordId: payment.id,
          paymentId: payment.paymentId,
          amountPaise: payment.amountPaise,
          method: payment.method,
          periodStart: payment.periodStart ?? payment.membership.currentPeriodStart,
          periodEnd: payment.periodEnd ?? payment.membership.currentPeriodEnd,
        },
      };
    }

    // 4. Resolve membership (either via existing payment record or explicit webhook metadata)
    let membership = payment?.membership ?? null;
    if (!membership && normalized.membershipId) {
      membership = await tx.membership.findFirst({
        where: {
          id: normalized.membershipId,
          ...(normalized.gymId ? { gymId: normalized.gymId } : {}),
        },
        include: { plan: true, gym: true },
      });
    }

    if (!membership) {
      throw new Error('Could not resolve membership for incoming payment webhook');
    }

    const member =
      payment?.member ??
      (await tx.member.findUniqueOrThrow({ where: { id: membership.memberId } }));

    const amountPaise = normalized.amountPaise ?? payment?.amountPaise ?? membership.plan.pricePaise;
    const { periodStart, periodEnd } = computeRenewalPeriod({
      currentStatus: membership.status,
      startDate: membership.startDate,
      currentPeriodEnd: membership.currentPeriodEnd,
      durationDays: membership.plan.durationDays,
    });

    await tx.membership.update({
      where: { id: membership.id },
      data: {
        status: 'active',
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
      },
    });

    const finalPaymentId = normalized.paymentId || payment?.paymentId || `pay_onl_${generateOpaqueToken(8)}`;

    const savedPayment = payment
      ? await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: 'paid',
            method: 'online',
            provider: normalized.provider,
            eventId: normalized.eventId,
            paymentId: finalPaymentId,
            amountPaise,
            periodStart,
            periodEnd,
            paidAt: new Date(),
          },
        })
      : await tx.payment.create({
          data: {
            gymId: membership.gymId,
            memberId: member.id,
            membershipId: membership.id,
            planId: membership.planId,
            amountPaise,
            currency: membership.gym.currency,
            method: 'online',
            status: 'paid',
            provider: normalized.provider,
            eventId: normalized.eventId,
            paymentId: finalPaymentId,
            orderId: normalized.orderId,
            periodStart,
            periodEnd,
            paidAt: new Date(),
          },
        });

    const webhookEvent = await tx.webhookEvent.create({
      data: {
        gymId: membership.gymId,
        provider: normalized.provider,
        eventId: normalized.eventId,
        eventType: normalized.eventType,
        signatureValid: true,
        payloadJson: rawPayloadJson,
        status: 'processed',
        resultJson: JSON.stringify({
          paymentRecordId: savedPayment.id,
          paymentId: savedPayment.paymentId,
          membershipId: membership.id,
          periodStart: periodStart.toISOString(),
          periodEnd: periodEnd.toISOString(),
        }),
        processedAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        gymId: membership.gymId,
        actorType: 'webhook',
        actorId: normalized.provider,
        action: 'online_payment_renewed',
        entityType: 'Membership',
        entityId: membership.id,
        summary: `Auto-renewed ${member.name} (${membership.plan.name}) via ${normalized.provider.toUpperCase()} (${formatINR(amountPaise)}) — active till ${formatDateIN(periodEnd)}`,
        detailsJson: JSON.stringify({
          eventId: normalized.eventId,
          paymentId: savedPayment.paymentId,
          periodStart: periodStart.toISOString(),
          periodEnd: periodEnd.toISOString(),
        }),
      },
    });

    return {
      status: 'processed' as const,
      webhookEventId: webhookEvent.id,
      gymName: membership.gym.name,
      gymPhone: membership.gym.phone || '',
      outcome: {
        idempotent: false,
        gymId: membership.gymId,
        memberId: member.id,
        memberName: member.name,
        memberPhone: member.phone,
        membershipId: membership.id,
        planName: membership.plan.name,
        paymentRecordId: savedPayment.id,
        paymentId: savedPayment.paymentId,
        amountPaise,
        method: 'online',
        periodStart,
        periodEnd,
      },
    };
  });

  if (txResult.status === 'processed' && txResult.outcome) {
    await sendWhatsAppMessage({
      gymId: txResult.outcome.gymId,
      toPhone: txResult.outcome.memberPhone,
      fromPhone: txResult.gymPhone || undefined,
      messageType: 'payment_confirmation',
      body:
        `Renewal Confirmed! Hey ${txResult.outcome.memberName}, your online payment succeeded.\n` +
        `Gym: ${txResult.gymName}\n` +
        `Plan: ${txResult.outcome.planName}\n` +
        `Paid: ${formatINR(txResult.outcome.amountPaise)}\n` +
        `Valid Till: ${formatDateIN(txResult.outcome.periodEnd)}\n` +
        `Payment ID: ${txResult.outcome.paymentId}`,
      metadata: {
        paymentId: txResult.outcome.paymentId,
        eventId: normalized.eventId,
      },
    });
  }

  return txResult;
}
