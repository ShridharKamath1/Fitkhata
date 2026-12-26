import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { env } from './config/env';
import { authRouter } from './routes/auth';
import { publicRouter } from './routes/public';
import { paymentsRouter } from './routes/payments';
import { whatsappRouter } from './routes/whatsapp';
import { adminRouter } from './routes/admin';
import { superAdminRouter } from './routes/superAdmin';
import { startReminderCronJob } from './jobs/reminderJob';

const app = express();

app.use(
  cors({
    origin: env.corsOrigin.split(',').map((s) => s.trim()),
    credentials: true,
  }),
);
app.use(cookieParser());

// Capture exact raw body bytes for HMAC webhook signature verification
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as express.Request).rawBody = Buffer.from(buf);
    },
  }),
);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'fitkhata-api',
    whatsappProvider: env.whatsappProvider,
    paymentProvider: env.paymentProvider,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/super-admin', superAdminRouter);
app.use('/api/auth', authRouter);
app.use('/api', publicRouter);
app.use('/api', paymentsRouter);
app.use('/api', whatsappRouter);
app.use('/api/admin', adminRouter);

// Serve built Vite frontend in production if dist/ exists
const distPath = path.resolve(process.cwd(), 'dist');
if (env.nodeEnv === 'production' && fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// Global error handler
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[API Error]', err);
  const message = err instanceof Error ? err.message : 'Internal server error';
  res.status(500).json({ error: message });
});

app.listen(env.port, () => {
  console.log(`FitKhata API running at http://localhost:${env.port} (WHATSAPP_PROVIDER=${env.whatsappProvider}, PAYMENT_PROVIDER=${env.paymentProvider})`);
  startReminderCronJob();
});
