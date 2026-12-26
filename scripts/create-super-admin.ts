import 'dotenv/config';
import { z } from 'zod';
import { prisma } from '../server/src/lib/prisma';
import { hashPassword } from '../server/src/lib/crypto';

const inputSchema = z.object({
  name: z.string().trim().min(2),
  email: z.string().trim().email(),
  password: z.string().min(12),
});

async function main() {
  const parsed = inputSchema.safeParse({
    name: process.env.SUPER_ADMIN_NAME,
    email: process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase(),
    password: process.env.SUPER_ADMIN_PASSWORD,
  });

  if (!parsed.success) {
    console.error('Set SUPER_ADMIN_NAME, a valid SUPER_ADMIN_EMAIL, and a SUPER_ADMIN_PASSWORD of at least 12 characters.');
    process.exitCode = 1;
    return;
  }

  const { name, email, password } = parsed.data;
  const existing = await prisma.superAdmin.findUnique({ where: { email } });

  if (existing) {
    console.info(`Super Admin ${email} already exists; no changes made.`);
    return;
  }

  await prisma.superAdmin.create({
    data: {
      name,
      email,
      passwordHash: hashPassword(password),
    },
  });

  console.info(`Super Admin ${email} created.`);
}

main()
  .catch(() => {
    console.error('Super Admin bootstrap failed. Check database connectivity and configured environment variables.');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
