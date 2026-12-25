import 'dotenv/config';

export type WhatsAppProvider = 'mock' | 'meta_cloud';
export type PaymentProvider = 'mock' | 'razorpay' | 'stripe';

function asWhatsAppProvider(val?: string): WhatsAppProvider {
  return val === 'meta_cloud' ? 'meta_cloud' : 'mock';
}

function asPaymentProvider(val?: string): PaymentProvider {
  if (val === 'razorpay' || val === 'stripe') return val;
  return 'mock';
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  appBaseUrl: (process.env.APP_BASE_URL || 'http://localhost:5173').replace(/\/$/, ''),
  apiBaseUrl: (process.env.API_BASE_URL || 'http://localhost:4000').replace(/\/$/, ''),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || 'file:./dev.db',

  sessionSecret: process.env.SESSION_SECRET || 'fitkhata-dev-secret-change-in-prod',
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 72),
  sessionCookieName: 'fitkhata_session',

  whatsappProvider: asWhatsAppProvider(process.env.WHATSAPP_PROVIDER),
  whatsappGraphVersion: process.env.WHATSAPP_GRAPH_VERSION || 'v21.0',
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
  whatsappAccessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
  whatsappVerifyToken: process.env.WHATSAPP_VERIFY_TOKEN || 'fitkhata-webhook-verify-token',
  whatsappAppSecret: process.env.WHATSAPP_APP_SECRET || '',

  paymentProvider: asPaymentProvider(process.env.PAYMENT_PROVIDER),
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || 'fitkhata-payment-webhook-secret',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || process.env.PAYMENT_WEBHOOK_SECRET || 'fitkhata-payment-webhook-secret',
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || process.env.PAYMENT_WEBHOOK_SECRET || 'fitkhata-payment-webhook-secret',

  reminderCronEnabled: process.env.REMINDER_CRON_ENABLED === 'true',
  reminderCronSchedule: process.env.REMINDER_CRON_SCHEDULE || '0 9 * * *',
};
