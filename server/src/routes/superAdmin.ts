
import { Router, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from '../lib/crypto';
import { isValidPhone, normalizePhone } from '../lib/phone';
import {
  requireSuperAdmin,
  SUPER_ADMIN_COOKIE,
} from '../middleware/superAdminAuth';

export const superAdminRouter = Router();

const SESSION_HOURS = 12;

function formatZodError(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return 'Invalid details provided';
  const fieldLabels: Record<string, string> = {
    name: 'Gym name',
    slug: 'URL slug',
    currency: 'Currency',
    ownerName: 'Owner name',
    ownerEmail: 'Owner email',
    ownerPhone: 'Owner phone',
    ownerPassword: 'Temporary password',
    password: 'Password',
    ownerId: 'Owner ID',
    confirmSlug: 'Slug confirmation',
  };
  const key = String(issue.path[0] ?? '');
  const label = fieldLabels[key];
  return label ? `${label}: ${issue.message}` : issue.message;
}

function handlePrismaUniqueError(error: unknown, res: Response): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    const target = Array.isArray(error.meta?.target)
      ? error.meta.target.join(', ')
      : String(error.meta?.target ?? 'value');
    res.status(409).json({ error: `That ${target} is already in use.` });
    return true;
  }
  return false;
}

function routeParam(value: string | string[] | undefined): string | undefined {
  const param = Array.isArray(value) ? value[0] : value;
  return param || undefined;
}

function setSuperAdminCookie(res: Response, token: string) {
  res.cookie(SUPER_ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_HOURS * 60 * 60 * 1000,
  });
}

function clearSuperAdminCookie(res: Response) {
  res.clearCookie(SUPER_ADMIN_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}

// SUPER ADMIN LOGIN
superAdminRouter.post('/login', async (req, res, next) => {
  try {
    const parsed = z.object({
      email: z.string().trim().email(),
      password: z.string().min(1),
    }).safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email and password' });
      return;
    }

    const email = parsed.data.email.trim().toLowerCase();

    const admin = await prisma.superAdmin.findUnique({
      where: { email },
    });

    if (
      !admin ||
      !admin.isActive ||
      !verifyPassword(parsed.data.password, admin.passwordHash)
    ) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const token = generateOpaqueToken(32);

    await prisma.superAdminSession.create({
      data: {
        superAdminId: admin.id,
        tokenHash: sha256Hex(token),
        expiresAt: new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000),
      },
    });

    setSuperAdminCookie(res, token);

    res.json({
      token,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
      },
    });
  } catch (error) {
    next(error);
  }
});

// VERIFY SUPER ADMIN SESSION
superAdminRouter.get('/me', requireSuperAdmin, (req, res) => {
  const admin = req.superAdmin!;
  res.json({
    admin: {
      id: admin.id,
      name: admin.name,
      email: admin.email,
    },
  });
});

// SUPER ADMIN LOGOUT
superAdminRouter.post('/logout', requireSuperAdmin, async (req, res, next) => {
  try {
    await prisma.superAdminSession.deleteMany({
      where: { id: req.superAdmin!.sessionId },
    });

    clearSuperAdminCookie(res);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// PLATFORM OVERVIEW
superAdminRouter.get('/overview', requireSuperAdmin, async (req, res, next) => {
  try {
    const [
      totalGyms,
      activeGyms,
      totalMembers,
      totalOwners,
      payments,
    ] = await Promise.all([
      prisma.gym.count(),
      prisma.gym.count({ where: { isActive: true } }),
      prisma.member.count(),
      prisma.gymOwner.count(),
      prisma.payment.aggregate({
        where: { status: 'paid' },
        _sum: { amountPaise: true },
        _count: { _all: true },
      }),
    ]);

    res.json({
      totalGyms,
      activeGyms,
      inactiveGyms: totalGyms - activeGyms,
      totalMembers,
      totalOwners,
      totalPayments: payments._count._all,
      totalRevenuePaise: payments._sum.amountPaise || 0,
    });
  } catch (error) {
    next(error);
  }
});

// LIST ALL GYMS
superAdminRouter.get('/gyms', requireSuperAdmin, async (req, res, next) => {
  try {
    const gyms = await prisma.gym.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        address: true,
        phone: true,
        tagline: true,
        currency: true,
        isActive: true,
        createdAt: true,
        owners: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    res.json({ gyms });
  } catch (error) {
    next(error);
  }
});

// CREATE GYM AND ITS OWNER
superAdminRouter.post('/gyms', requireSuperAdmin, async (req, res, next) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2, 'Must be at least 2 characters'),
      slug: z
        .string()
        .trim()
        .toLowerCase()
        .min(2, 'Must be at least 2 characters')
        .regex(/^[a-z0-9-]+$/, 'Use only lowercase letters, numbers, and hyphens'),
      city: z.string().trim().optional().default(''),
      address: z.string().trim().optional().default(''),
      phone: z.string().trim().optional().default(''),
      tagline: z.string().trim().optional().default(''),
      currency: z.string().trim().toUpperCase().min(1, 'Required').optional().default('INR'),
      ownerName: z.string().trim().min(2, 'Must be at least 2 characters'),
      ownerEmail: z.string().trim().toLowerCase().email('Enter a valid email address'),
      ownerPhone: z.string().trim().min(8, 'Enter a valid phone number'),
      ownerPassword: z.string().min(8, 'Must be at least 8 characters'),
    }).safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: formatZodError(parsed.error),
        details: parsed.error.flatten(),
      });
      return;
    }

    const data = parsed.data;
    const ownerEmail = data.ownerEmail;
    const ownerPhone = normalizePhone(data.ownerPhone);

    if (!isValidPhone(ownerPhone)) {
      res.status(400).json({
        error: 'Owner phone: Enter a valid phone number (e.g. 9876543210 or +919876543210).',
      });
      return;
    }

    const [existingGym, existingOwnerEmail, existingOwnerPhone] = await Promise.all([
      prisma.gym.findUnique({ where: { slug: data.slug } }),
      prisma.gymOwner.findUnique({ where: { email: ownerEmail } }),
      prisma.gymOwner.findUnique({ where: { phone: ownerPhone } }),
    ]);

    if (existingGym) {
      res.status(409).json({ error: `The gym slug "${data.slug}" is already in use.` });
      return;
    }

    if (existingOwnerEmail) {
      res.status(409).json({ error: `The owner email "${ownerEmail}" is already in use.` });
      return;
    }

    if (existingOwnerPhone) {
      res.status(409).json({ error: `The owner phone "${ownerPhone}" is already in use.` });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const gym = await tx.gym.create({
        data: {
          name: data.name,
          slug: data.slug,
          city: data.city || null,
          address: data.address || null,
          phone: data.phone || null,
          tagline: data.tagline || null,
          currency: data.currency || 'INR',
          isActive: true,
        },
      });

      const owner = await tx.gymOwner.create({
        data: {
          gymId: gym.id,
          name: data.ownerName,
          email: ownerEmail,
          phone: ownerPhone,
          passwordHash: hashPassword(data.ownerPassword),
          role: 'owner',
        },
      });

      return { gym, owner };
    });

    res.status(201).json({
      message: 'Gym created successfully',
      gym: result.gym,
      owner: {
        id: result.owner.id,
        name: result.owner.name,
        email: result.owner.email,
        phone: result.owner.phone,
      },
    });
  } catch (error) {
    if (handlePrismaUniqueError(error, res)) return;
    next(error);
  }
});

// VIEW ONE GYM AND ITS STATISTICS
superAdminRouter.get('/gyms/:id', requireSuperAdmin, async (req, res, next) => {
  try {
    const gymId = routeParam(req.params.id);
    if (!gymId) {
      res.status(400).json({ error: 'Invalid gym id' });
      return;
    }

    const gym = await prisma.gym.findUnique({
      where: { id: gymId },
    });

    if (!gym) {
      res.status(404).json({ error: 'Gym not found' });
      return;
    }

    const [owners, members, plans, payments] = await Promise.all([
      prisma.gymOwner.findMany({
        where: { gymId: gym.id },
        select: { id: true, name: true, email: true, phone: true, role: true },
      }),
      prisma.member.count({ where: { gymId: gym.id } }),
      prisma.plan.count({ where: { gymId: gym.id } }),
      prisma.payment.aggregate({
        where: { gymId: gym.id, status: 'paid' },
        _sum: { amountPaise: true },
        _count: { _all: true },
      }),
    ]);

    res.json({
      gym,
      statistics: {
        owners: owners.length,
        members,
        plans,
        payments: payments._count._all,
        revenuePaise: payments._sum.amountPaise || 0,
      },
      owners,
    });
  } catch (error) {
    next(error);
  }
});

// EDIT GYM DETAILS OR ACTIVATE / DEACTIVATE
superAdminRouter.patch('/gyms/:id', requireSuperAdmin, async (req, res, next) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2, 'Must be at least 2 characters').optional(),
      slug: z
        .string()
        .trim()
        .toLowerCase()
        .min(2, 'Must be at least 2 characters')
        .regex(/^[a-z0-9-]+$/, 'Use only lowercase letters, numbers, and hyphens')
        .optional(),
      city: z.string().trim().nullable().optional(),
      address: z.string().trim().nullable().optional(),
      phone: z.string().trim().nullable().optional(),
      tagline: z.string().trim().nullable().optional(),
      currency: z.string().trim().toUpperCase().min(1, 'Required').optional(),
      isActive: z.boolean().optional(),
    }).safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error), details: parsed.error.flatten() });
      return;
    }

    if (Object.keys(parsed.data).length === 0) {
      res.status(400).json({ error: 'Provide valid gym details to update' });
      return;
    }

    const gymId = routeParam(req.params.id);
    if (!gymId) {
      res.status(400).json({ error: 'Invalid gym id' });
      return;
    }

    const existing = await prisma.gym.findUnique({
      where: { id: gymId },
    });

    if (!existing) {
      res.status(404).json({ error: 'Gym not found' });
      return;
    }

    if (parsed.data.slug && parsed.data.slug !== existing.slug) {
      const duplicate = await prisma.gym.findUnique({
        where: { slug: parsed.data.slug },
      });

      if (duplicate) {
        res.status(409).json({ error: 'That gym slug is already in use' });
        return;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const gym = await tx.gym.update({
        where: { id: existing.id },
        data: parsed.data,
      });

      if (parsed.data.isActive === false) {
        const owners = await tx.gymOwner.findMany({
          where: { gymId: existing.id },
          select: { id: true },
        });

        await tx.session.deleteMany({
          where: { ownerId: { in: owners.map((owner) => owner.id) } },
        });
      }

      return gym;
    });

    res.json({ message: 'Gym updated successfully', gym: updated });
  } catch (error) {
    if (handlePrismaUniqueError(error, res)) return;
    next(error);
  }
});

// RESET A GYM OWNER'S PASSWORD
superAdminRouter.post(
  '/gyms/:id/owner-password',
  requireSuperAdmin,
  async (req, res, next) => {
    try {
      const parsed = z.object({
        ownerId: z.string().min(1),
        password: z.string().min(8),
      }).safeParse(req.body);

      if (!parsed.success) {
        res.status(400).json({ error: 'Provide an owner ID and a password of at least 8 characters' });
        return;
      }

      const gymId = routeParam(req.params.id);
      if (!gymId) {
        res.status(400).json({ error: 'Invalid gym id' });
        return;
      }

      const owner = await prisma.gymOwner.findFirst({
        where: {
          id: parsed.data.ownerId,
          gymId,
        },
      });

      if (!owner) {
        res.status(404).json({ error: 'Gym owner not found' });
        return;
      }

      await prisma.$transaction([
        prisma.gymOwner.update({
          where: { id: owner.id },
          data: { passwordHash: hashPassword(parsed.data.password) },
        }),
        prisma.session.deleteMany({
          where: { ownerId: owner.id },
        }),
      ]);

      res.json({ message: 'Owner password reset successfully. Existing sessions have been revoked.' });
    } catch (error) {
      next(error);
    }
  },
);

// DELETE A DEACTIVATED GYM
superAdminRouter.delete('/gyms/:id', requireSuperAdmin, async (req, res, next) => {
  try {
    const parsed = z.object({
      confirmSlug: z.string().trim().min(1),
    }).safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Enter the gym slug to confirm deletion' });
      return;
    }

    const gymId = routeParam(req.params.id);

    if (!gymId) {
      res.status(400).json({ error: 'Invalid gym id' });
      return;
    }

    const gym = await prisma.gym.findUnique({
      where: { id: gymId },
    });

    if (!gym) {
      res.status(404).json({ error: 'Gym not found' });
      return;
    }

    if (gym.isActive) {
      res.status(400).json({
        error: 'Deactivate this gym before deleting it',
      });
      return;
    }

    if (parsed.data.confirmSlug !== gym.slug) {
      res.status(400).json({ error: 'Gym slug confirmation does not match' });
      return;
    }

    // Delete dependent records that reference Plan with onDelete: Restrict
    // before deleting the Gym itself (which avoids FK cascade order errors in Postgres).
    const deletedCount = await prisma.$transaction(async (tx) => {
      const current = await tx.gym.findUnique({
        where: { id: gym.id },
        select: { isActive: true },
      });
      if (!current || current.isActive) return 0;

      await tx.reminderLog.deleteMany({ where: { gymId: gym.id } });
      await tx.payment.deleteMany({ where: { gymId: gym.id } });
      await tx.membership.deleteMany({ where: { gymId: gym.id } });
      await tx.plan.deleteMany({ where: { gymId: gym.id } });
      const deleted = await tx.gym.deleteMany({
        where: { id: gym.id, isActive: false },
      });
      return deleted.count;
    });

    if (deletedCount === 0) {
      res.status(409).json({ error: 'Gym status changed. Refresh and try again.' });
      return;
    }

    res.json({ message: 'Gym deleted successfully' });
  } catch (error) {
    next(error);
  }
});
