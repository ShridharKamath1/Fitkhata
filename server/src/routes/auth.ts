import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { generateOpaqueToken, sha256Hex, verifyPassword } from '../lib/crypto';
import { env } from '../config/env';
import { requireAuth } from '../middleware/auth';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

// Lists seeded gyms' public emails/slugs for easy demo login UX
authRouter.get('/demo-gyms', async (_req, res) => {
  const gyms = await prisma.gym.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
    include: {
      owners: {
        select: { name: true, email: true, phone: true, role: true },
        take: 1,
      },
      _count: { select: { members: true } },
    },
  });

  res.json({
    gyms: gyms.map((g) => ({
      id: g.id,
      name: g.name,
      slug: g.slug,
      city: g.city,
      memberCount: g._count.members,
      owner: g.owners[0] ?? null,
    })),
  });
});

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const owner = await prisma.gymOwner.findUnique({
    where: { email },
    include: { gym: true },
  });

  if (!owner || !verifyPassword(parsed.data.password, owner.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (!owner.gym.isActive) {
    res.status(403).json({ error: 'This gym account is inactive.' });
    return;
  }

  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + env.sessionTtlHours * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      gymId: owner.gymId,
      ownerId: owner.id,
      tokenHash,
      expiresAt,
    },
  });

  res.cookie(env.sessionCookieName, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    expires: expiresAt,
    path: '/',
  });

  res.json({
    token: rawToken,
    expiresAt: expiresAt.toISOString(),
    owner: {
      id: owner.id,
      name: owner.name,
      email: owner.email,
      phone: owner.phone,
      role: owner.role,
    },
    gym: {
      id: owner.gym.id,
      name: owner.gym.name,
      slug: owner.gym.slug,
      city: owner.gym.city,
      address: owner.gym.address,
      phone: owner.gym.phone,
      tagline: owner.gym.tagline,
      currency: owner.gym.currency,
    },
  });
});

authRouter.post('/logout', requireAuth, async (req, res) => {
  if (req.auth) {
    await prisma.session.delete({ where: { id: req.auth.sessionId } }).catch(() => {});
  }
  res.clearCookie(env.sessionCookieName, { path: '/' });
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  res.json({
    owner: req.auth!.owner,
    gym: req.auth!.gym,
    config: {
      whatsappProvider: env.whatsappProvider,
      paymentProvider: env.paymentProvider,
      reminderCronEnabled: env.reminderCronEnabled,
      reminderCronSchedule: env.reminderCronSchedule,
      appBaseUrl: env.appBaseUrl,
      databaseDriver: env.databaseUrl.startsWith('postgres') ? 'postgresql' : 'sqlite',
    },
  });
});
