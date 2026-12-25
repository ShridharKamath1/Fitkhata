import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { hmacSha256Hex, safeEqualHex, safeEqualString } from '../lib/crypto';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { processOwnerWhatsAppCommand } from '../services/commandParser';

export const whatsappRouter = Router();

// Meta WhatsApp Cloud API verification challenge
whatsappRouter.get('/webhooks/whatsapp', (req, res) => {
  const mode = String(req.query['hub.mode'] || '');
  const token = String(req.query['hub.verify_token'] || '');
  const challenge = String(req.query['hub.challenge'] || '');

  if (mode === 'subscribe' && token && safeEqualString(token, env.whatsappVerifyToken)) {
    res.status(200).send(challenge);
    return;
  }
  res.status(403).json({ error: 'Webhook verification failed' });
});

interface ExtractedInbound {
  from: string;
  text: string;
  messageId?: string;
  toPhone?: string;
  eventId: string;
}

function extractInboundMessages(body: Record<string, unknown>): ExtractedInbound[] {
  // 1. Meta Cloud API webhook payload
  if (Array.isArray(body.entry)) {
    const out: ExtractedInbound[] = [];
    for (const entry of body.entry as Array<Record<string, unknown>>) {
      const changes = (entry.changes || []) as Array<Record<string, unknown>>;
      for (const ch of changes) {
        const value = (ch.value || {}) as Record<string, unknown>;
        const metadata = (value.metadata || {}) as Record<string, string>;
        const messages = (value.messages || []) as Array<Record<string, unknown>>;
        for (const msg of messages) {
          if (msg.type === 'text' && msg.text && typeof msg.text === 'object') {
            const textObj = msg.text as Record<string, string>;
            out.push({
              from: String(msg.from || ''),
              text: String(textObj.body || ''),
              messageId: msg.id ? String(msg.id) : undefined,
              toPhone: metadata.display_phone_number,
              eventId: `wa_${msg.id || Date.now()}`,
            });
          }
        }
      }
    }
    return out;
  }

  // 2. Simple Sandbox JSON shape: { from, text, messageId? }
  if (typeof body.from === 'string' && typeof body.text === 'string') {
    const messageId = typeof body.messageId === 'string' ? body.messageId : undefined;
    return [
      {
        from: body.from,
        text: body.text,
        messageId,
        toPhone: typeof body.to === 'string' ? body.to : undefined,
        eventId: messageId ? `wa_${messageId}` : `wa_sim_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      },
    ];
  }

  return [];
}

// Inbound WhatsApp webhook handler (supports Meta Cloud API & sandbox JSON)
whatsappRouter.post('/webhooks/whatsapp', async (req, res) => {
  const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body || {}), 'utf8');

  // Verify Meta X-Hub-Signature-256 when app secret is configured
  const sigHeader = req.headers['x-hub-signature-256'];
  let signatureValid = true;
  if (env.whatsappAppSecret) {
    const provided = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
    if (!provided || !provided.startsWith('sha256=')) {
      res.status(401).json({ error: 'Missing X-Hub-Signature-256 header' });
      return;
    }
    const expected = hmacSha256Hex(rawBody, env.whatsappAppSecret);
    signatureValid = safeEqualHex(provided.slice(7), expected);
    if (!signatureValid) {
      res.status(401).json({ error: 'Invalid X-Hub-Signature-256 signature' });
      return;
    }
  }

  const messages = extractInboundMessages((req.body || {}) as Record<string, unknown>);
  if (messages.length === 0) {
    res.status(200).json({ ok: true, processed: 0, note: 'No text messages in payload' });
    return;
  }

  const results = [];
  for (const m of messages) {
    const result = await processOwnerWhatsAppCommand({
      fromPhone: m.from,
      text: m.text,
      externalMessageId: m.messageId,
      toPhone: m.toPhone,
    });

    await prisma.webhookEvent
      .create({
        data: {
          gymId: result.gymId || null,
          provider: 'whatsapp',
          eventId: m.eventId,
          eventType: `message.${result.commandType}`,
          signatureValid,
          payloadJson: JSON.stringify(m),
          status: result.authorized ? 'processed' : 'rejected',
          resultJson: JSON.stringify({
            commandType: result.commandType,
            status: result.status,
            authorized: result.authorized,
          }),
          processedAt: new Date(),
        },
      })
      .catch(() => {});

    results.push(result);
  }

  res.status(200).json({
    ok: true,
    processed: results.length,
    results,
  });
});

// Authenticated Simulator endpoint used by /dashboard/whatsapp
const simulateSchema = z.object({
  text: z.string().trim().min(1).max(300),
  fromPhone: z.string().trim().optional(),
});

whatsappRouter.post('/admin/whatsapp/simulate', requireAuth, async (req, res) => {
  const parsed = simulateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please type a WhatsApp command (e.g., "paid Rahul" or "report").' });
    return;
  }

  const fromPhone = parsed.data.fromPhone || req.auth!.owner.phone;
  const eventId = `wa_ui_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const result = await processOwnerWhatsAppCommand({
    fromPhone,
    text: parsed.data.text,
    externalMessageId: eventId,
    toPhone: req.auth!.gym.phone || undefined,
  });

  await prisma.webhookEvent
    .create({
      data: {
        gymId: result.gymId ?? req.auth!.gymId,
        provider: 'whatsapp',
        eventId,
        eventType: `simulator.${result.commandType}`,
        signatureValid: true,
        payloadJson: JSON.stringify({ from: fromPhone, text: parsed.data.text, source: 'dashboard_simulator' }),
        status: result.authorized ? 'processed' : 'rejected',
        resultJson: JSON.stringify({
          commandType: result.commandType,
          status: result.status,
          authorized: result.authorized,
        }),
        processedAt: new Date(),
      },
    })
    .catch(() => {});

  res.json({ ok: true, result });
});
