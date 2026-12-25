import { prisma } from '../lib/prisma';
import { normalizePhone, phoneLast4, digitsOnly } from '../lib/phone';
import { formatDateIN, formatINR } from '../lib/format';
import { computeGymHisab, deriveMembershipStatus } from '../lib/membershipStatus';
import { recordManualOrCashRenewal } from './renewalService';
import { logInboundWhatsAppMessage, sendWhatsAppMessage } from './whatsapp';

export interface CommandExecutionResult {
  authorized: boolean;
  gymId?: string;
  ownerName?: string;
  commandType: 'paid' | 'report' | 'help' | 'unknown' | 'unauthorized';
  status: 'success' | 'ambiguous' | 'not_found' | 'unauthorized' | 'error';
  reply: string;
  meta?: Record<string, unknown>;
}

/**
 * Simple fuzzy match scoring: exact match > prefix > substring > token overlap > small edit distance.
 */
function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function scoreMemberMatch(
  query: string,
  member: { name: string; phone: string; planName: string },
): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;

  const qDigits = digitsOnly(q);
  const mDigits = digitsOnly(member.phone);
  const mLast4 = phoneLast4(member.phone);
  const nameLower = member.name.toLowerCase();
  const planLower = member.planName.toLowerCase();
  const nameParts = nameLower.split(/\s+/);

  // Full phone or last 4 match inside query tokens
  const tokens = q.split(/\s+/).filter(Boolean);
  const last4Token = tokens.find((t) => /^\d{4}$/.test(t));
  const fullPhoneToken = tokens.find((t) => digitsOnly(t).length >= 10);

  if (fullPhoneToken && mDigits.endsWith(digitsOnly(fullPhoneToken).slice(-10))) {
    return 100;
  }

  // Exact full name match
  if (nameLower === q) return 95;

  // Name + qualifier match (e.g., "Rahul 2233" or "Rahul Quarterly" or "Rahul Sharma")
  const nonDigitTokens = tokens.filter((t) => !/^\d{4,}$/.test(t));
  let nameScore = 0;
  let qualifierMatched = false;

  if (nonDigitTokens.length > 0) {
    const joined = nonDigitTokens.join(' ');
    if (nameLower === joined) {
      nameScore = 90;
    } else if (nameLower.startsWith(joined)) {
      nameScore = 82;
    } else if (nameLower.includes(joined)) {
      nameScore = 76;
    } else {
      // Check individual tokens against name parts OR plan name
      let nameTokenHits = 0;
      let planTokenHits = 0;
      for (const t of nonDigitTokens) {
        if (nameParts.some((p) => p === t || p.startsWith(t))) {
          nameTokenHits += 1;
        } else if (nameParts.some((p) => t.length >= 4 && levenshtein(p, t) <= 1)) {
          nameTokenHits += 0.85;
        } else if (planLower.includes(t)) {
          planTokenHits += 1;
        }
      }
      if (nameTokenHits > 0) {
        nameScore = 60 + nameTokenHits * 10;
        if (planTokenHits > 0) {
          qualifierMatched = true;
          nameScore += 20;
        }
      }
    }
  }

  if (last4Token) {
    if (mLast4 === last4Token) {
      qualifierMatched = true;
      if (nameScore > 0) return 98;
      return 88;
    } else if (nameScore > 0) {
      // Last-4 was provided explicitly and didn't match this member — disqualify!
      return 0;
    }
  }

  // If user typed a plan token alongside name and it matched another member, penalize non-matching plan
  if (!qualifierMatched && nameScore > 0 && nonDigitTokens.length >= 2) {
    const unknownTokens = nonDigitTokens.filter(
      (t) => !nameParts.some((p) => p.includes(t) || (t.length >= 4 && levenshtein(p, t) <= 1)),
    );
    const matchesPlan = unknownTokens.some((t) => planLower.includes(t));
    if (unknownTokens.length > 0 && !matchesPlan) {
      // Lower score so exact name+plan match clearly wins
      nameScore = Math.max(0, nameScore - 35);
    }
  }

  // Single fuzzy name token fallback
  if (nameScore === 0 && q.length >= 3 && qDigits.length === 0) {
    const minDist = Math.min(...nameParts.map((p) => levenshtein(p, q)));
    if (minDist === 1) return 52;
    if (minDist === 2 && q.length >= 5) return 40;
  }

  return nameScore;
}

export async function processOwnerWhatsAppCommand(params: {
  fromPhone: string;
  text: string;
  externalMessageId?: string;
  toPhone?: string;
  persistLogs?: boolean;
}): Promise<CommandExecutionResult> {
  const normalizedFrom = normalizePhone(params.fromPhone);
  const rawText = params.text.trim();
  const persist = params.persistLogs !== false;

  // 1. Authenticate sender against GymOwner table
  const owner = await prisma.gymOwner.findUnique({
    where: { phone: normalizedFrom },
    include: { gym: true },
  });

  if (!owner) {
    return {
      authorized: false,
      commandType: 'unauthorized',
      status: 'unauthorized',
      reply: `Unauthorized sender (${normalizedFrom}). This number is not registered as a Gym Owner in FitKhata.`,
    };
  }

  if (persist) {
    await logInboundWhatsAppMessage({
      gymId: owner.gymId,
      fromPhone: normalizedFrom,
      toPhone: params.toPhone || owner.gym.phone || undefined,
      body: rawText,
      externalMessageId: params.externalMessageId,
      metadata: { ownerId: owner.id, ownerName: owner.name },
    });
  }

  const sendReply = async (reply: string, commandType: CommandExecutionResult['commandType']) => {
    if (persist) {
      await sendWhatsAppMessage({
        gymId: owner.gymId,
        toPhone: normalizedFrom,
        fromPhone: owner.gym.phone || undefined,
        messageType: 'owner_reply',
        body: reply,
        metadata: { commandType, ownerId: owner.id, inboundText: rawText },
      });
    }
  };

  const lower = rawText.toLowerCase();

  // 2. Command: help / hi / menu
  if (!rawText || lower === 'help' || lower === 'menu' || lower === 'hi' || lower === 'hello') {
    const reply =
      `FitKhata Owner Bot — ${owner.gym.name}\n\n` +
      `Commands:\n` +
      `• paid <Name> — record cash renewal (e.g. "paid Rahul")\n` +
      `• paid <Name> <last4> — disambiguate (e.g. "paid Rahul 2233")\n` +
      `• paid <Name> <plan> — match by plan (e.g. "paid Rahul Quarterly")\n` +
      `• report — live monthly Hisab summary\n` +
      `• report today — today's collection\n` +
      `• help — show this menu`;
    await sendReply(reply, 'help');
    return {
      authorized: true,
      gymId: owner.gymId,
      ownerName: owner.name,
      commandType: 'help',
      status: 'success',
      reply,
    };
  }

  // 3. Command: report / hisab
  if (lower.startsWith('report') || lower.startsWith('hisab')) {
    const scope = lower.includes('today')
      ? 'today'
      : lower.includes('all')
        ? 'all'
        : 'this_month';

    const hisab = await computeGymHisab(owner.gymId, scope);
    const reply =
      `${hisab.gymName} — Hisab (${hisab.scopeLabel})\n` +
      `------------------------\n` +
      `Active Members: ${hisab.activeMembers}\n` +
      `Expiring (7d): ${hisab.expiringIn7Days}\n` +
      `Overdue: ${hisab.overdueCount}\n` +
      `Pending Joins: ${hisab.pendingOnboardingCount}\n` +
      `------------------------\n` +
      `Cash Collected: ${formatINR(hisab.cashCollectedPaise)}\n` +
      `Online Collected: ${formatINR(hisab.onlineCollectedPaise)}\n` +
      `Total Revenue: ${formatINR(hisab.totalRevenuePaise)}\n` +
      `Pending Dues: ${formatINR(hisab.pendingDuesPaise)}`;

    await sendReply(reply, 'report');
    return {
      authorized: true,
      gymId: owner.gymId,
      ownerName: owner.name,
      commandType: 'report',
      status: 'success',
      reply,
      meta: { hisab },
    };
  }

  // 4. Command: paid <query>
  const paidMatch = rawText.match(/^paid\s+(.+)$/i);
  if (paidMatch) {
    const query = paidMatch[1].trim();
    const members = await prisma.member.findMany({
      where: { gymId: owner.gymId },
      include: {
        memberships: {
          where: { status: { not: 'cancelled' } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { plan: true },
        },
      },
    });

    const scored = members
      .filter((m) => m.memberships.length > 0)
      .map((m) => {
        const ms = m.memberships[0];
        return {
          member: m,
          membership: ms,
          score: scoreMemberMatch(query, {
            name: m.name,
            phone: m.phone,
            planName: ms.plan.name,
          }),
        };
      })
      .filter((item) => item.score >= 40)
      .sort((a, b) => b.score - a.score);

    if (scored.length === 0) {
      const reply =
        `No active or due member found matching "${query}" in ${owner.gym.name}.\n` +
        `Try full name or last 4 digits (e.g. "paid Priya" or "paid 2233").`;
      await sendReply(reply, 'paid');
      return {
        authorized: true,
        gymId: owner.gymId,
        ownerName: owner.name,
        commandType: 'paid',
        status: 'not_found',
        reply,
      };
    }

    // Disambiguation check: multiple candidates close in score (within 15 points of top)
    const topScore = scored[0].score;
    const contenders = scored.filter((item) => topScore - item.score <= 15 && item.score >= 50);

    if (contenders.length > 1) {
      const lines = contenders.map((c, idx) => {
        const last4 = phoneLast4(c.member.phone);
        const { badge } = deriveMembershipStatus(c.membership.status, c.membership.currentPeriodEnd);
        const statusLabel = badge.replace('_', ' ');
        return `${idx + 1}. ${c.member.name} (•${last4}) — ${c.membership.plan.name} · ${formatINR(c.membership.plan.pricePaise)} [${statusLabel}]`;
      });

      const first = contenders[0];
      const firstLast4 = phoneLast4(first.member.phone);
      const firstPlanWord = first.membership.plan.name.split(/\s+/)[0];

      const reply =
        `Multiple members match "${query}". Please reply with last 4 digits or plan:\n\n` +
        lines.join('\n') +
        `\n\nExample: "paid ${first.member.name.split(' ')[0]} ${firstLast4}" or "paid ${first.member.name.split(' ')[0]} ${firstPlanWord}"`;

      await sendReply(reply, 'paid');
      return {
        authorized: true,
        gymId: owner.gymId,
        ownerName: owner.name,
        commandType: 'paid',
        status: 'ambiguous',
        reply,
        meta: {
          matches: contenders.map((c) => ({
            memberId: c.member.id,
            name: c.member.name,
            last4: phoneLast4(c.member.phone),
            planName: c.membership.plan.name,
          })),
        },
      };
    }

    // Single unambiguous match -> atomic cash renewal!
    const match = scored[0];
    const outcome = await recordManualOrCashRenewal({
      gymId: owner.gymId,
      membershipId: match.membership.id,
      method: 'cash',
      actorType: 'whatsapp_owner',
      actorId: owner.id,
      notes: `Recorded via WhatsApp command: "${rawText}"`,
      sendMemberConfirmation: true,
    });

    const reply =
      `Cash payment recorded!\n` +
      `Member: ${outcome.memberName} (•${phoneLast4(outcome.memberPhone)})\n` +
      `Plan: ${outcome.planName}\n` +
      `Amount: ${formatINR(outcome.amountPaise)} (CASH)\n` +
      `New Expiry: ${formatDateIN(outcome.periodEnd)}\n` +
      `Ref: ${outcome.paymentId}\n` +
      `Confirmation sent to member on WhatsApp.`;

    await sendReply(reply, 'paid');
    return {
      authorized: true,
      gymId: owner.gymId,
      ownerName: owner.name,
      commandType: 'paid',
      status: 'success',
      reply,
      meta: { outcome },
    };
  }

  // 5. Fallback
  const reply =
    `Sorry, I didn't understand "${rawText}".\n` +
    `Try:\n• paid <Name> (e.g. "paid Rahul")\n• report\n• help`;
  await sendReply(reply, 'unknown');
  return {
    authorized: true,
    gymId: owner.gymId,
    ownerName: owner.name,
    commandType: 'unknown',
    status: 'error',
    reply,
  };
}
