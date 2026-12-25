import crypto from 'node:crypto';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { normalizePhone, digitsOnly } from '../lib/phone';

export type WhatsAppMessageType =
  | 'welcome'
  | 'reminder'
  | 'payment_confirmation'
  | 'owner_command'
  | 'owner_reply'
  | 'system';

export interface SendWhatsAppInput {
  gymId: string;
  toPhone: string;
  body: string;
  messageType: WhatsAppMessageType;
  fromPhone?: string;
  metadata?: Record<string, unknown>;
}

export interface SendWhatsAppResult {
  logId: string;
  provider: 'mock' | 'meta_cloud';
  externalMessageId: string;
  status: 'sent' | 'failed';
  error?: string;
}

/**
 * Unified WhatsApp adapter:
 * - WHATSAPP_PROVIDER=mock: stores message cleanly in WhatsAppMessageLog & prints summary to stdout.
 * - WHATSAPP_PROVIDER=meta_cloud: sends via Meta WhatsApp Cloud API Graph endpoint.
 */
export async function sendWhatsAppMessage(input: SendWhatsAppInput): Promise<SendWhatsAppResult> {
  const toPhone = normalizePhone(input.toPhone);
  const fromPhone = normalizePhone(input.fromPhone || '+919999000000');
  const provider = env.whatsappProvider;

  let externalMessageId = `wamid.mock.${crypto.randomBytes(8).toString('hex')}`;
  let status: 'sent' | 'failed' = 'sent';
  let errorMsg: string | undefined;

  if (provider === 'meta_cloud') {
    if (!env.whatsappPhoneNumberId || !env.whatsappAccessToken) {
      status = 'failed';
      errorMsg = 'WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN is missing';
    } else {
      try {
        const url = `https://graph.facebook.com/${env.whatsappGraphVersion}/${env.whatsappPhoneNumberId}/messages`;
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.whatsappAccessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: digitsOnly(toPhone),
            type: 'text',
            text: { preview_url: true, body: input.body },
          }),
        });

        const data = (await res.json()) as { messages?: Array<{ id: string }>; error?: { message?: string } };
        if (!res.ok) {
          status = 'failed';
          errorMsg = data?.error?.message || `Meta Cloud API HTTP ${res.status}`;
        } else {
          externalMessageId = data?.messages?.[0]?.id || externalMessageId;
        }
      } catch (err) {
        status = 'failed';
        errorMsg = err instanceof Error ? err.message : 'Network error calling Meta Cloud API';
      }
    }
  } else {
    console.log(`[WhatsApp:mock -> ${toPhone}] (${input.messageType}) ${input.body.replace(/\n/g, ' | ')}`);
  }

  const log = await prisma.whatsAppMessageLog.create({
    data: {
      gymId: input.gymId,
      direction: 'outbound',
      provider,
      fromPhone,
      toPhone,
      body: input.body,
      messageType: input.messageType,
      externalMessageId,
      status,
      metadataJson: JSON.stringify({
        ...(input.metadata ?? {}),
        ...(errorMsg ? { error: errorMsg } : {}),
      }),
    },
  });

  return {
    logId: log.id,
    provider,
    externalMessageId,
    status,
    error: errorMsg,
  };
}

export async function logInboundWhatsAppMessage(params: {
  gymId: string;
  fromPhone: string;
  toPhone?: string;
  body: string;
  externalMessageId?: string;
  metadata?: Record<string, unknown>;
}) {
  return prisma.whatsAppMessageLog.create({
    data: {
      gymId: params.gymId,
      direction: 'inbound',
      provider: env.whatsappProvider,
      fromPhone: normalizePhone(params.fromPhone),
      toPhone: normalizePhone(params.toPhone || '+919999000000'),
      body: params.body,
      messageType: 'owner_command',
      externalMessageId: params.externalMessageId || `wamid.in.${crypto.randomBytes(8).toString('hex')}`,
      status: 'received',
      metadataJson: params.metadata ? JSON.stringify(params.metadata) : null,
    },
  });
}
