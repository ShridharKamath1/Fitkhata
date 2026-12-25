import { prisma } from '../lib/prisma';
import { dateKey, diffInCalendarDays, formatDateIN, formatINR } from '../lib/format';
import { createOrReuseCheckoutSession } from './paymentProvider';
import { sendWhatsAppMessage } from './whatsapp';

export type ReminderStage = 'T-5' | 'T-2' | 'T-0' | 'OVERDUE';

export function resolveReminderStage(daysLeft: number): ReminderStage | null {
  if (daysLeft === 5) return 'T-5';
  if (daysLeft === 2) return 'T-2';
  if (daysLeft === 0) return 'T-0';
  if (daysLeft < 0 && daysLeft >= -45) return 'OVERDUE';
  return null;
}

export interface ReminderCandidate {
  membershipId: string;
  gymId: string;
  gymName: string;
  memberId: string;
  memberName: string;
  memberPhone: string;
  planName: string;
  planId: string;
  amountPaise: number;
  currentPeriodEnd: string;
  daysLeft: number;
  stage: ReminderStage;
  periodEndKey: string;
  alreadySent: boolean;
}

export async function findReminderCandidates(gymId?: string): Promise<ReminderCandidate[]> {
  const now = new Date();
  const memberships = await prisma.membership.findMany({
    where: {
      ...(gymId ? { gymId } : {}),
      status: { in: ['active', 'expired'] },
    },
    include: {
      gym: true,
      member: true,
      plan: true,
      reminders: true,
    },
  });

  const candidates: ReminderCandidate[] = [];

  for (const m of memberships) {
    const daysLeft = diffInCalendarDays(m.currentPeriodEnd, now);
    const stage = resolveReminderStage(daysLeft);
    if (!stage) continue;

    const pKey = dateKey(m.currentPeriodEnd);
    const alreadySent = m.reminders.some((r) => r.stage === stage && r.periodEndKey === pKey && r.status === 'sent');

    candidates.push({
      membershipId: m.id,
      gymId: m.gymId,
      gymName: m.gym.name,
      memberId: m.memberId,
      memberName: m.member.name,
      memberPhone: m.member.phone,
      planName: m.plan.name,
      planId: m.planId,
      amountPaise: m.plan.pricePaise,
      currentPeriodEnd: m.currentPeriodEnd.toISOString(),
      daysLeft,
      stage,
      periodEndKey: pKey,
      alreadySent,
    });
  }

  // Sort urgent first
  return candidates.sort((a, b) => a.daysLeft - b.daysLeft);
}

function buildReminderCopy(c: ReminderCandidate, checkoutUrl: string): string {
  const fee = formatINR(c.amountPaise);
  const due = formatDateIN(c.currentPeriodEnd);

  if (c.stage === 'T-5') {
    return (
      `Hi ${c.memberName}! Your ${c.planName} membership at ${c.gymName} expires in 5 days (${due}).\n` +
      `Renew early for ${fee} to keep your workouts uninterrupted:\n${checkoutUrl}`
    );
  }
  if (c.stage === 'T-2') {
    return (
      `Friendly reminder, ${c.memberName}: only 2 days left on your ${c.planName} plan at ${c.gymName} (expires ${due}).\n` +
      `Pay ${fee} securely online:\n${checkoutUrl}`
    );
  }
  if (c.stage === 'T-0') {
    return (
      `Hi ${c.memberName}, your ${c.planName} membership at ${c.gymName} expires TODAY (${due}).\n` +
      `Renew now for ${fee} to avoid interruption:\n${checkoutUrl}`
    );
  }
  const overdueDays = Math.abs(c.daysLeft);
  return (
    `Hi ${c.memberName}, your ${c.planName} membership at ${c.gymName} is overdue by ${overdueDays} day${overdueDays === 1 ? '' : 's'} (expired ${due}).\n` +
    `Settle ${fee} anytime with one tap:\n${checkoutUrl}`
  );
}

export interface ReminderRunSummary {
  scanned: number;
  eligible: number;
  sent: number;
  skippedDuplicate: number;
  failed: number;
  ranAt: string;
  results: Array<{
    memberName: string;
    memberPhone: string;
    stage: ReminderStage;
    status: 'sent' | 'skipped_duplicate' | 'failed';
    paymentLink?: string;
    messageId?: string;
    error?: string;
  }>;
}

export async function runReminderQueue(params: {
  gymId?: string;
  actorType?: 'cron' | 'owner';
  actorId?: string;
}): Promise<ReminderRunSummary> {
  const candidates = await findReminderCandidates(params.gymId);
  let sent = 0;
  let skippedDuplicate = 0;
  let failed = 0;
  const results: ReminderRunSummary['results'] = [];

  for (const c of candidates) {
    if (c.alreadySent) {
      skippedDuplicate += 1;
      results.push({
        memberName: c.memberName,
        memberPhone: c.memberPhone,
        stage: c.stage,
        status: 'skipped_duplicate',
      });
      continue;
    }

    try {
      const checkout = await createOrReuseCheckoutSession({
        gymId: c.gymId,
        memberId: c.memberId,
        membershipId: c.membershipId,
        planId: c.planId,
        amountPaise: c.amountPaise,
        notes: `Automated ${c.stage} renewal reminder`,
      });

      const gym = await prisma.gym.findUnique({ where: { id: c.gymId } });
      const waResult = await sendWhatsAppMessage({
        gymId: c.gymId,
        toPhone: c.memberPhone,
        fromPhone: gym?.phone || undefined,
        messageType: 'reminder',
        body: buildReminderCopy(c, checkout.checkoutUrl),
        metadata: {
          stage: c.stage,
          membershipId: c.membershipId,
          checkoutUrl: checkout.checkoutUrl,
        },
      });

      await prisma.reminderLog.create({
        data: {
          gymId: c.gymId,
          membershipId: c.membershipId,
          memberId: c.memberId,
          stage: c.stage,
          periodEndKey: c.periodEndKey,
          channel: 'whatsapp',
          messageId: waResult.externalMessageId,
          status: waResult.status,
          paymentLink: checkout.checkoutUrl,
        },
      });

      if (waResult.status === 'sent') {
        sent += 1;
        results.push({
          memberName: c.memberName,
          memberPhone: c.memberPhone,
          stage: c.stage,
          status: 'sent',
          paymentLink: checkout.checkoutUrl,
          messageId: waResult.externalMessageId,
        });
      } else {
        failed += 1;
        results.push({
          memberName: c.memberName,
          memberPhone: c.memberPhone,
          stage: c.stage,
          status: 'failed',
          error: waResult.error,
        });
      }
    } catch (err) {
      failed += 1;
      results.push({
        memberName: c.memberName,
        memberPhone: c.memberPhone,
        stage: c.stage,
        status: 'failed',
        error: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }

  // Write audit log per affected gym when scoped
  if (params.gymId) {
    await prisma.auditLog.create({
      data: {
        gymId: params.gymId,
        actorType: params.actorType ?? 'cron',
        actorId: params.actorId ?? 'reminder-worker',
        action: 'reminder_queue_ran',
        entityType: 'ReminderLog',
        summary: `Reminder scan complete: ${sent} sent, ${skippedDuplicate} skipped (duplicate), ${failed} failed`,
        detailsJson: JSON.stringify({ eligible: candidates.length, sent, skippedDuplicate, failed }),
      },
    });
  }

  return {
    scanned: candidates.length,
    eligible: candidates.filter((c) => !c.alreadySent).length,
    sent,
    skippedDuplicate,
    failed,
    ranAt: new Date().toISOString(),
    results,
  };
}
