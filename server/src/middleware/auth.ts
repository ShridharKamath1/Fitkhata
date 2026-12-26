import type { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { sha256Hex } from '../lib/crypto';
import { env } from '../config/env';

export interface AuthContext {
  sessionId: string;
  ownerId: string;
  gymId: string;
  owner: {
    id: string;
    name: string;
    email: string;
    phone: string;
    role: string;
  };
  gym: {
    id: string;
    name: string;
    slug: string;
    city: string | null;
    address: string | null;
    phone: string | null;
    tagline: string | null;
    currency: string;
  };
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      rawBody?: Buffer;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const cookieToken = req.cookies?.[env.sessionCookieName] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const rawToken = bearerToken || cookieToken;

  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const tokenHash = sha256Hex(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { owner: true, gym: true },
  });

  if (!session || session.expiresAt < new Date()) {
    if (session) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    }
    res.clearCookie(env.sessionCookieName, { path: '/' });
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }

  if (!session.gym.isActive) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    res.clearCookie(env.sessionCookieName, { path: '/' });
    res.status(403).json({ error: 'This gym account is inactive' });
    return;
  }

  req.auth = {
    sessionId: session.id,
    ownerId: session.ownerId,
    gymId: session.gymId,
    owner: {
      id: session.owner.id,
      name: session.owner.name,
      email: session.owner.email,
      phone: session.owner.phone,
      role: session.owner.role,
    },
    gym: {
      id: session.gym.id,
      name: session.gym.name,
      slug: session.gym.slug,
      city: session.gym.city,
      address: session.gym.address,
      phone: session.gym.phone,
      tagline: session.gym.tagline,
      currency: session.gym.currency,
    },
  };

  next();
}
