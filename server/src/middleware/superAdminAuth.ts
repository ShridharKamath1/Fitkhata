
import type { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { sha256Hex } from '../lib/crypto';

export const SUPER_ADMIN_COOKIE = 'fitkhata_super_admin_session';

export interface SuperAdminContext {
  id: string;
  name: string;
  email: string;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      superAdmin?: SuperAdminContext;
    }
  }
}

export async function requireSuperAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const cookieToken = req.cookies?.[SUPER_ADMIN_COOKIE] as string | undefined;
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

    const rawToken = bearerToken || cookieToken;

    if (!rawToken) {
      res.status(401).json({ error: 'Super Admin authentication required' });
      return;
    }

    const session = await prisma.superAdminSession.findFirst({
      where: { tokenHash: sha256Hex(rawToken) },
      include: { superAdmin: true },
    });

    if (
      !session ||
      session.expiresAt < new Date() ||
      !session.superAdmin.isActive
    ) {
      if (session) {
        await prisma.superAdminSession.deleteMany({
          where: { id: session.id },
        });
      }

      res.clearCookie(SUPER_ADMIN_COOKIE, { path: '/' });
      res.status(401).json({ error: 'Super Admin session expired or invalid' });
      return;
    }

    req.superAdmin = {
      id: session.superAdmin.id,
      name: session.superAdmin.name,
      email: session.superAdmin.email,
      sessionId: session.id,
    };

    next();
  } catch (error) {
    next(error);
  }
}
