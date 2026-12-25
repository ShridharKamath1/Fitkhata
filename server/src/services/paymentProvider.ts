import { env, PaymentProvider } from '../config/env';
import { hmacSha256Hex, safeEqualHex, generateOpaqueToken } from '../lib/crypto';
import { prisma } from '../lib/prisma';

export interface CreateCheckoutInput {
  gymId: string;
  memberId: string;
  membershipId: string;
  planId: string;
  amountPaise: number;
  currency?: string;
  notes?: string;
  provider?: PaymentProvider;
}

export interface CheckoutSessionResult {
  paymentRecordId: string;
  paymentId: string;
  orderId: string;
  checkoutToken: string;
  checkoutUrl: string;
  provider: PaymentProvider;
  amountPaise: number;
  currency: string;
  reused: boolean;
}

/**
 * Creates (or reuses an existing open `created` payment link) a Razorpay/Stripe/Mock checkout session.
 */
export async function createOrReuseCheckoutSession(
  input: CreateCheckoutInput,
): Promise<CheckoutSessionResult> {
  const provider = input.provider ?? env.paymentProvider;
  const currency = input.currency ?? 'INR';

  // Reuse an open online checkout session for this membership + plan if one exists
  const existing = await prisma.payment.findFirst({
    where: {
      gymId: input.gymId,
      membershipId: input.membershipId,
      planId: input.planId,
      method: 'online',
      status: 'created',
      amountPaise: input.amountPaise,
      checkoutToken: { not: null },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (existing && existing.checkoutToken) {
    return {
      paymentRecordId: existing.id,
      paymentId: existing.paymentId,
      orderId: existing.orderId || existing.paymentId,
      checkoutToken: existing.checkoutToken,
      checkoutUrl: `${env.appBaseUrl}/pay/${existing.checkoutToken}`,
      provider: (existing.provider as PaymentProvider) || provider,
      amountPaise: existing.amountPaise,
      currency: existing.currency,
      reused: true,
    };
  }

  const checkoutToken = generateOpaqueToken(16);
  const paymentId = `pay_${provider === 'mock' ? 'sim' : provider}_${generateOpaqueToken(8)}`;
  let orderId = `order_${provider === 'mock' ? 'sim' : provider}_${generateOpaqueToken(8)}`;

  // Real Razorpay order hook when configured
  if (provider === 'razorpay' && env.razorpayKeyId && env.razorpayKeySecret) {
    const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        currency,
        receipt: paymentId,
        notes: {
          gymId: input.gymId,
          memberId: input.memberId,
          membershipId: input.membershipId,
          planId: input.planId,
          checkoutToken,
        },
      }),
    });
    if (res.ok) {
      const order = (await res.json()) as { id: string };
      orderId = order.id;
    } else {
      const errText = await res.text();
      throw new Error(`Razorpay order creation failed: ${errText}`);
    }
  }

  // Real Stripe Checkout Session hook when configured
  if (provider === 'stripe' && env.stripeSecretKey) {
    const params = new URLSearchParams({
      mode: 'payment',
      success_url: `${env.appBaseUrl}/pay/${checkoutToken}?status=success`,
      cancel_url: `${env.appBaseUrl}/pay/${checkoutToken}?status=cancelled`,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': currency.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(input.amountPaise),
      'line_items[0][price_data][product_data][name]': 'Gym Membership Renewal',
      'metadata[gymId]': input.gymId,
      'metadata[memberId]': input.memberId,
      'metadata[membershipId]': input.membershipId,
      'metadata[planId]': input.planId,
      'metadata[checkoutToken]': checkoutToken,
      'metadata[paymentId]': paymentId,
    });
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    if (res.ok) {
      const session = (await res.json()) as { id: string; url?: string };
      orderId = session.id;
      const created = await prisma.payment.create({
        data: {
          gymId: input.gymId,
          memberId: input.memberId,
          membershipId: input.membershipId,
          planId: input.planId,
          amountPaise: input.amountPaise,
          currency,
          method: 'online',
          status: 'created',
          provider,
          paymentId,
          orderId,
          checkoutToken,
          notes: input.notes,
          metadataJson: JSON.stringify({ stripeCheckoutUrl: session.url }),
        },
      });
      return {
        paymentRecordId: created.id,
        paymentId,
        orderId,
        checkoutToken,
        checkoutUrl: session.url || `${env.appBaseUrl}/pay/${checkoutToken}`,
        provider,
        amountPaise: input.amountPaise,
        currency,
        reused: false,
      };
    } else {
      const errText = await res.text();
      throw new Error(`Stripe checkout session failed: ${errText}`);
    }
  }

  const created = await prisma.payment.create({
    data: {
      gymId: input.gymId,
      memberId: input.memberId,
      membershipId: input.membershipId,
      planId: input.planId,
      amountPaise: input.amountPaise,
      currency,
      method: 'online',
      status: 'created',
      provider,
      paymentId,
      orderId,
      checkoutToken,
      notes: input.notes,
    },
  });

  return {
    paymentRecordId: created.id,
    paymentId,
    orderId,
    checkoutToken,
    checkoutUrl: `${env.appBaseUrl}/pay/${checkoutToken}`,
    provider,
    amountPaise: input.amountPaise,
    currency,
    reused: false,
  };
}

export interface NormalizedPaymentWebhook {
  provider: PaymentProvider;
  eventId: string;
  eventType: string;
  paymentId: string;
  orderId?: string;
  checkoutToken?: string;
  amountPaise?: number;
  gymId?: string;
  membershipId?: string;
  memberId?: string;
  planId?: string;
  isPaidEvent: boolean;
}

export function verifyPaymentWebhookSignature(params: {
  rawBody: Buffer;
  headers: Record<string, string | string[] | undefined>;
}): { valid: boolean; provider: PaymentProvider; reason?: string } {
  const getHeader = (name: string): string => {
    const val = params.headers[name.toLowerCase()];
    return Array.isArray(val) ? val[0] || '' : val || '';
  };

  // Razorpay signature header
  const rzpSig = getHeader('x-razorpay-signature');
  if (rzpSig) {
    const expected = hmacSha256Hex(params.rawBody, env.razorpayWebhookSecret);
    return safeEqualHex(rzpSig, expected)
      ? { valid: true, provider: 'razorpay' }
      : { valid: false, provider: 'razorpay', reason: 'Invalid x-razorpay-signature' };
  }

  // Stripe signature header: t=timestamp,v1=hex
  const stripeSig = getHeader('stripe-signature');
  if (stripeSig) {
    const parts = Object.fromEntries(
      stripeSig.split(',').map((pair) => {
        const [k, v] = pair.split('=');
        return [k?.trim(), v?.trim()];
      }),
    );
    if (!parts.t || !parts.v1) {
      return { valid: false, provider: 'stripe', reason: 'Malformed stripe-signature header' };
    }
    const signedPayload = `${parts.t}.${params.rawBody.toString('utf8')}`;
    const expected = hmacSha256Hex(signedPayload, env.stripeWebhookSecret);
    return safeEqualHex(parts.v1, expected)
      ? { valid: true, provider: 'stripe' }
      : { valid: false, provider: 'stripe', reason: 'Invalid stripe-signature HMAC' };
  }

  // FitKhata sandbox signature header
  const mockSig = getHeader('x-fitkhata-signature');
  if (mockSig) {
    const expected = hmacSha256Hex(params.rawBody, env.paymentWebhookSecret);
    return safeEqualHex(mockSig, expected)
      ? { valid: true, provider: 'mock' }
      : { valid: false, provider: 'mock', reason: 'Invalid x-fitkhata-signature HMAC' };
  }

  return {
    valid: false,
    provider: env.paymentProvider,
    reason: 'Missing webhook signature header (x-razorpay-signature, stripe-signature, or x-fitkhata-signature)',
  };
}

export function signSandboxPaymentWebhook(rawBody: string): string {
  return hmacSha256Hex(rawBody, env.paymentWebhookSecret);
}

export function parsePaymentWebhookPayload(
  provider: PaymentProvider,
  body: Record<string, unknown>,
): NormalizedPaymentWebhook {
  // Razorpay payload shape
  if (provider === 'razorpay' && typeof body.event === 'string') {
    const payload = (body.payload || {}) as Record<string, unknown>;
    const paymentEntity = ((payload.payment as Record<string, unknown>)?.entity || {}) as Record<string, unknown>;
    const notes = (paymentEntity.notes || {}) as Record<string, string>;
    const eventType = body.event;
    const isPaidEvent = eventType === 'payment.captured' || eventType === 'order.paid';
    return {
      provider: 'razorpay',
      eventId: String(body.event_id || body.id || `rzp_evt_${paymentEntity.id || Date.now()}`),
      eventType,
      paymentId: String(paymentEntity.id || notes.paymentId || ''),
      orderId: paymentEntity.order_id ? String(paymentEntity.order_id) : undefined,
      checkoutToken: notes.checkoutToken,
      amountPaise: typeof paymentEntity.amount === 'number' ? paymentEntity.amount : undefined,
      gymId: notes.gymId,
      membershipId: notes.membershipId,
      memberId: notes.memberId,
      planId: notes.planId,
      isPaidEvent,
    };
  }

  // Stripe payload shape
  if (provider === 'stripe' && typeof body.type === 'string') {
    const dataObj = ((body.data as Record<string, unknown>)?.object || {}) as Record<string, unknown>;
    const metadata = (dataObj.metadata || {}) as Record<string, string>;
    const eventType = body.type;
    const isPaidEvent =
      eventType === 'checkout.session.completed' || eventType === 'payment_intent.succeeded';
    return {
      provider: 'stripe',
      eventId: String(body.id || `evt_stripe_${dataObj.id || Date.now()}`),
      eventType,
      paymentId: String(dataObj.payment_intent || metadata.paymentId || dataObj.id || ''),
      orderId: dataObj.id ? String(dataObj.id) : undefined,
      checkoutToken: metadata.checkoutToken,
      amountPaise:
        typeof dataObj.amount_total === 'number'
          ? dataObj.amount_total
          : typeof dataObj.amount === 'number'
            ? dataObj.amount
            : undefined,
      gymId: metadata.gymId,
      membershipId: metadata.membershipId,
      memberId: metadata.memberId,
      planId: metadata.planId,
      isPaidEvent,
    };
  }

  // Sandbox / Unified JSON shape
  const eventType = String(body.eventType || body.event || 'payment.captured');
  return {
    provider: 'mock',
    eventId: String(body.eventId || `evt_mock_${body.paymentId || Date.now()}`),
    eventType,
    paymentId: String(body.paymentId || ''),
    orderId: body.orderId ? String(body.orderId) : undefined,
    checkoutToken: body.checkoutToken ? String(body.checkoutToken) : undefined,
    amountPaise: typeof body.amountPaise === 'number' ? body.amountPaise : undefined,
    gymId: body.gymId ? String(body.gymId) : undefined,
    membershipId: body.membershipId ? String(body.membershipId) : undefined,
    memberId: body.memberId ? String(body.memberId) : undefined,
    planId: body.planId ? String(body.planId) : undefined,
    isPaidEvent:
      eventType === 'payment.captured' ||
      eventType === 'payment.succeeded' ||
      eventType === 'checkout.session.completed',
  };
}
