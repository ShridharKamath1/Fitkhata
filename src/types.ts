export interface GymInfo {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  currency: string;
}

export interface OwnerInfo {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
}

export interface AppConfigInfo {
  whatsappProvider: 'mock' | 'meta_cloud';
  paymentProvider: 'mock' | 'razorpay' | 'stripe';
  reminderCronEnabled: boolean;
  reminderCronSchedule: string;
  appBaseUrl: string;
  databaseDriver: 'sqlite' | 'postgresql';
}

export interface PlanItem {
  id: string;
  name: string;
  description: string | null;
  pricePaise: number;
  durationDays: number;
  features: string[];
  isActive?: boolean;
  sortOrder?: number;
  memberCount?: number;
}

export type MembershipBadge =
  | 'active'
  | 'expiring_soon'
  | 'due_today'
  | 'overdue'
  | 'pending'
  | 'cancelled';

export interface MemberRow {
  id: string;
  name: string;
  phone: string;
  last4: string;
  emergencyContact: string | null;
  notes: string | null;
  createdAt: string;
  membership: {
    id: string;
    status: string;
    badge: MembershipBadge;
    daysLeft: number;
    planId: string;
    planName: string;
    pricePaise: number;
    durationDays: number;
    startDate: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
  } | null;
  totalPaidPaise: number;
  paymentCount: number;
  lastPaymentAt: string | null;
}

export interface HisabSummary {
  scopeLabel: string;
  gymName: string;
  activeMembers: number;
  expiringIn7Days: number;
  dueTodayCount: number;
  overdueCount: number;
  pendingOnboardingCount: number;
  cashCollectedPaise: number;
  onlineCollectedPaise: number;
  totalRevenuePaise: number;
  pendingDuesPaise: number;
  paymentsCount: number;
}

export interface ReminderCandidate {
  membershipId: string;
  memberId: string;
  memberName: string;
  memberPhone: string;
  planName: string;
  amountPaise: number;
  currentPeriodEnd: string;
  daysLeft: number;
  stage: 'T-5' | 'T-2' | 'T-0' | 'OVERDUE';
  periodEndKey: string;
  alreadySent: boolean;
}

export interface WhatsAppLogItem {
  id: string;
  direction: 'inbound' | 'outbound';
  provider: string;
  fromPhone: string;
  toPhone: string;
  body: string;
  messageType: string;
  externalMessageId: string | null;
  status: string;
  metadataJson: string | null;
  createdAt: string;
}

export interface WebhookEventItem {
  id: string;
  provider: string;
  eventId: string;
  eventType: string;
  signatureValid: boolean;
  payloadJson: string;
  status: string;
  resultJson: string | null;
  createdAt: string;
  processedAt: string | null;
}

export interface AuditLogItem {
  id: string;
  actorType: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  createdAt: string;
}
