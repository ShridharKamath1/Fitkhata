import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const target = process.argv[2];
if (target !== 'sqlite' && target !== 'postgresql') {
  console.error('Usage: node scripts/switch-db.mjs <sqlite|postgresql>');
  process.exit(1);
}

const schemaPath = path.resolve('prisma/schema.prisma');
const sourcePath = path.resolve(
  target === 'postgresql' ? 'prisma/schema.postgresql.prisma' : 'prisma/schema.prisma',
);

if (target === 'postgresql') {
  const backupPath = path.resolve('prisma/schema.sqlite.prisma');
  if (!fs.existsSync(backupPath)) {
    fs.copyFileSync(schemaPath, backupPath);
  }
  fs.copyFileSync(sourcePath, schemaPath);
  console.log('Switched prisma/schema.prisma to PostgreSQL. Update DATABASE_URL in .env then run: npm run db:generate && npm run db:push && npm run db:seed');
} else {
  const backupPath = path.resolve('prisma/schema.sqlite.prisma');
  if (fs.existsSync(backupPath)) {
    fs.copyFileSync(backupPath, schemaPath);
  }
  console.log('Switched prisma/schema.prisma to SQLite. Ensure DATABASE_URL="file:./dev.db" in .env.');
}

execSync('npx prisma generate', { stdio: 'inherit' });
