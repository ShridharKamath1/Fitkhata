import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../server/src/lib/crypto';
import { addDays, dateKey, startOfDay } from '../server/src/lib/format';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding FitKhata multi-tenant database...');

  // Clean existing seed data idempotently
  await prisma.auditLog.deleteMany();
  await prisma.webhookEvent.deleteMany();
  await prisma.whatsAppMessageLog.deleteMany();
  await prisma.reminderLog.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.member.deleteMany();
  await prisma.plan.deleteMany();
  await prisma.session.deleteMany();
  await prisma.gymOwner.deleteMany();
  await prisma.gym.deleteMany();

  const today = startOfDay(new Date());
  const demoPasswordHash = hashPassword('demo1234');

  // ---------------------------------------------------------------------------
  // TENANT 1: IronHouse Fitness, Bandra West (Mumbai)
  // ---------------------------------------------------------------------------
  const ironhouse = await prisma.gym.create({
    data: {
      name: 'IronHouse Fitness',
      slug: 'ironhouse-mumbai',
      tagline: 'Strength, Conditioning & Functional Training',
      city: 'Mumbai',
      address: '14th Road, Bandra West, Mumbai 400050',
      phone: '+919820011223',
      currency: 'INR',
    },
  });

  const ihOwner = await prisma.gymOwner.create({
    data: {
      gymId: ironhouse.id,
      name: 'Kabir Mehta',
      email: 'kabir@ironhouse.in',
      phone: '+919820011223',
      passwordHash: demoPasswordHash,
      role: 'owner',
    },
  });

  const ihMonthly = await prisma.plan.create({
    data: {
      gymId: ironhouse.id,
      name: 'Monthly Pro',
      description: 'Full gym floor, cardio deck & locker access',
      pricePaise: 250000, // ₹2,500
      durationDays: 30,
      featuresJson: JSON.stringify([
        'Unlimited gym floor & cardio',
        'Locker & shower access',
        '1 onboarding fitness assessment',
        'WhatsApp renewal receipts',
      ]),
      sortOrder: 1,
    },
  });

  const ihQuarterly = await prisma.plan.create({
    data: {
      gymId: ironhouse.id,
      name: 'Quarterly Strength',
      description: 'Best value for consistent 90-day progress',
      pricePaise: 650000, // ₹6,500
      durationDays: 90,
      featuresJson: JSON.stringify([
        'All Monthly Pro benefits',
        '2 personal training check-ins',
        'Custom workout split & macros guide',
        'Freeze up to 7 days',
      ]),
      sortOrder: 2,
    },
  });

  const ihAnnual = await prisma.plan.create({
    data: {
      gymId: ironhouse.id,
      name: 'Annual Transformation',
      description: '12 months unlimited + HIIT & mobility classes',
      pricePaise: 2200000, // ₹22,000
      durationDays: 365,
      featuresJson: JSON.stringify([
        'Unlimited gym + all group classes',
        'Monthly body composition scan',
        'Priority PT slot booking',
        'Freeze up to 30 days',
      ]),
      sortOrder: 3,
    },
  });

  // Realistic Indian members including TWO "Rahul" edge cases for WhatsApp disambiguation
  const ihMembersSeed: Array<{
    name: string;
    phone: string;
    plan: typeof ihMonthly;
    status: 'active' | 'pending' | 'expired';
    daysFromTodayEnd: number;
    startedDaysAgo: number;
    payMethod?: 'online' | 'cash';
    paidDaysAgo?: number;
    emergency?: string;
    notes?: string;
  }> = [
    // --- TWO RAHUL EDGE CASES ---
    {
      name: 'Rahul Sharma',
      phone: '+919820112233',
      plan: ihQuarterly,
      status: 'active',
      daysFromTodayEnd: 2, // T-2 reminder stage!
      startedDaysAgo: 88,
      payMethod: 'online',
      paidDaysAgo: 88,
      emergency: 'Sunita Sharma (+91 98201 55511)',
      notes: 'Morning 6:30 AM batch — disambiguation edge case #1 (•2233)',
    },
    {
      name: 'Rahul Verma',
      phone: '+919820994455',
      plan: ihMonthly,
      status: 'active',
      daysFromTodayEnd: -3, // OVERDUE reminder stage!
      startedDaysAgo: 33,
      payMethod: 'cash',
      paidDaysAgo: 33,
      emergency: 'Amit Verma (+91 98209 11122)',
      notes: 'Evening 8 PM batch — disambiguation edge case #2 (•4455)',
    },
    // --- T-5, T-0, OVERDUE, ACTIVE, PENDING ---
    {
      name: 'Priya Nair',
      phone: '+919833221144',
      plan: ihMonthly,
      status: 'active',
      daysFromTodayEnd: 5, // T-5 reminder stage!
      startedDaysAgo: 25,
      payMethod: 'online',
      paidDaysAgo: 25,
      emergency: 'Meenakshi Nair (+91 98332 77700)',
    },
    {
      name: 'Vikram Deshmukh',
      phone: '+919821445566',
      plan: ihQuarterly,
      status: 'active',
      daysFromTodayEnd: 0, // T-0 reminder stage (expires today!)
      startedDaysAgo: 90,
      payMethod: 'cash',
      paidDaysAgo: 90,
    },
    {
      name: 'Ananya Kulkarni',
      phone: '+919819334477',
      plan: ihAnnual,
      status: 'active',
      daysFromTodayEnd: 245,
      startedDaysAgo: 120,
      payMethod: 'online',
      paidDaysAgo: 10,
    },
    {
      name: 'Rohan Joshi',
      phone: '+919820667788',
      plan: ihMonthly,
      status: 'active',
      daysFromTodayEnd: 18,
      startedDaysAgo: 12,
      payMethod: 'online',
      paidDaysAgo: 12,
    },
    {
      name: 'Sneha Patil',
      phone: '+919769889900',
      plan: ihQuarterly,
      status: 'active',
      daysFromTodayEnd: 54,
      startedDaysAgo: 36,
      payMethod: 'cash',
      paidDaysAgo: 5,
    },
    {
      name: 'Arjun Mehta',
      phone: '+919822556611',
      plan: ihMonthly,
      status: 'active',
      daysFromTodayEnd: -7, // OVERDUE
      startedDaysAgo: 37,
      payMethod: 'online',
      paidDaysAgo: 37,
    },
    {
      name: 'Kavita Rao',
      phone: '+919892112299',
      plan: ihMonthly,
      status: 'active',
      daysFromTodayEnd: 14,
      startedDaysAgo: 16,
      payMethod: 'cash',
      paidDaysAgo: 16,
    },
    {
      name: 'Siddharth Gupta',
      phone: '+919820778811',
      plan: ihQuarterly,
      status: 'active',
      daysFromTodayEnd: 68,
      startedDaysAgo: 22,
      payMethod: 'online',
      paidDaysAgo: 8,
    },
    {
      name: 'Neha Iyer',
      phone: '+919920334411',
      plan: ihMonthly,
      status: 'pending',
      daysFromTodayEnd: 0,
      startedDaysAgo: 0,
      notes: 'Signed up via front-desk QR, awaiting online payment',
    },
    {
      name: 'Karan Malhotra',
      phone: '+919820443322',
      plan: ihMonthly,
      status: 'active',
      daysFromTodayEnd: 23,
      startedDaysAgo: 7,
      payMethod: 'cash',
      paidDaysAgo: 7,
    },
    {
      name: 'Meera Sawant',
      phone: '+919833998822',
      plan: ihMonthly,
      status: 'active',
      daysFromTodayEnd: 2, // T-2 reminder stage!
      startedDaysAgo: 28,
      payMethod: 'online',
      paidDaysAgo: 28,
    },
    {
      name: 'Aditya Singh',
      phone: '+919820123456',
      plan: ihQuarterly,
      status: 'active',
      daysFromTodayEnd: 41,
      startedDaysAgo: 49,
      payMethod: 'cash',
      paidDaysAgo: 2,
    },
  ];

  let payCounter = 1;
  let lastOnlinePayment: { paymentId: string; gymId: string; membershipId: string } | null = null;
  let nehaPendingMembership: { id: string; memberId: string; planId: string; pricePaise: number } | null = null;
  let priyaMembershipId: string | null = null;
  let priyaMemberId: string | null = null;
  let priyaEndKey = '';

  for (const seed of ihMembersSeed) {
    const startDate = addDays(today, -seed.startedDaysAgo);
    const periodEnd = addDays(today, seed.daysFromTodayEnd);
    const member = await prisma.member.create({
      data: {
        gymId: ironhouse.id,
        name: seed.name,
        phone: seed.phone,
        emergencyContact: seed.emergency ?? null,
        notes: seed.notes ?? null,
      },
    });

    const membership = await prisma.membership.create({
      data: {
        gymId: ironhouse.id,
        memberId: member.id,
        planId: seed.plan.id,
        status: seed.status,
        startDate,
        currentPeriodStart: startDate,
        currentPeriodEnd: seed.status === 'pending' ? today : periodEnd,
      },
    });

    if (seed.name === 'Neha Iyer') {
      nehaPendingMembership = {
        id: membership.id,
        memberId: member.id,
        planId: seed.plan.id,
        pricePaise: seed.plan.pricePaise,
      };
    }

    if (seed.name === 'Priya Nair') {
      priyaMembershipId = membership.id;
      priyaMemberId = member.id;
      priyaEndKey = dateKey(periodEnd);
    }

    if (seed.payMethod) {
      const paidAt = addDays(today, -(seed.paidDaysAgo ?? 5));
      const paymentId = `pay_seed_ih_${String(payCounter++).padStart(4, '0')}`;
      const isOnline = seed.payMethod === 'online';
      await prisma.payment.create({
        data: {
          gymId: ironhouse.id,
          memberId: member.id,
          membershipId: membership.id,
          planId: seed.plan.id,
          amountPaise: seed.plan.pricePaise,
          currency: 'INR',
          method: seed.payMethod,
          status: 'paid',
          provider: isOnline ? 'mock' : 'cash',
          paymentId,
          eventId: isOnline ? `evt_seed_${paymentId}` : null,
          orderId: isOnline ? `order_seed_${paymentId}` : null,
          periodStart: startDate,
          periodEnd,
          paidAt,
          createdByOwnerId: isOnline ? null : ihOwner.id,
          notes: isOnline ? 'Online renewal via checkout link' : 'Front desk cash collection',
        },
      });

      if (isOnline) {
        lastOnlinePayment = { paymentId, gymId: ironhouse.id, membershipId: membership.id };
      }
    }
  }

  // Create one live pending checkout link for Neha Iyer so QR/pay page works immediately
  if (nehaPendingMembership) {
    await prisma.payment.create({
      data: {
        gymId: ironhouse.id,
        memberId: nehaPendingMembership.memberId,
        membershipId: nehaPendingMembership.id,
        planId: nehaPendingMembership.planId,
        amountPaise: nehaPendingMembership.pricePaise,
        currency: 'INR',
        method: 'online',
        status: 'created',
        provider: 'mock',
        paymentId: 'pay_sim_neha_demo_001',
        orderId: 'order_sim_neha_demo_001',
        checkoutToken: 'demo-neha-checkout-token',
        notes: 'QR Onboarding — Monthly Pro',
      },
    });
  }

  // Seed one prior reminder log (Priya Nair T-5 already sent) so duplicate prevention is immediately visible!
  if (priyaMembershipId && priyaMemberId) {
    await prisma.reminderLog.create({
      data: {
        gymId: ironhouse.id,
        membershipId: priyaMembershipId,
        memberId: priyaMemberId,
        stage: 'T-5',
        periodEndKey: priyaEndKey,
        channel: 'whatsapp',
        messageId: 'wamid.seed.priya.t5',
        status: 'sent',
        paymentLink: 'http://localhost:5173/pay/demo-neha-checkout-token',
      },
    });
  }

  // Seed a sample processed payment webhook & WhatsApp log for realistic dashboard inspection
  if (lastOnlinePayment) {
    await prisma.webhookEvent.create({
      data: {
        gymId: ironhouse.id,
        provider: 'mock',
        eventId: `evt_seed_${lastOnlinePayment.paymentId}`,
        eventType: 'payment.captured',
        signatureValid: true,
        payloadJson: JSON.stringify({
          eventType: 'payment.captured',
          paymentId: lastOnlinePayment.paymentId,
          gymId: ironhouse.id,
          membershipId: lastOnlinePayment.membershipId,
        }),
        status: 'processed',
        resultJson: JSON.stringify({ note: 'Seeded historical online renewal' }),
        processedAt: addDays(today, -8),
      },
    });
  }

  await prisma.whatsAppMessageLog.createMany({
    data: [
      {
        gymId: ironhouse.id,
        direction: 'outbound',
        provider: 'mock',
        fromPhone: ironhouse.phone!,
        toPhone: '+919920334411',
        body: 'Welcome to IronHouse Fitness, Neha Iyer! Complete your payment of ₹2,500 to activate Monthly Pro: http://localhost:5173/pay/demo-neha-checkout-token',
        messageType: 'welcome',
        externalMessageId: 'wamid.seed.welcome.neha',
        status: 'sent',
      },
      {
        gymId: ironhouse.id,
        direction: 'outbound',
        provider: 'mock',
        fromPhone: ironhouse.phone!,
        toPhone: '+919833221144',
        body: 'Hi Priya Nair! Your Monthly Pro membership at IronHouse Fitness expires in 5 days. Renew early for ₹2,500 to keep your workouts uninterrupted.',
        messageType: 'reminder',
        externalMessageId: 'wamid.seed.reminder.priya',
        status: 'sent',
      },
    ],
  });

  await prisma.auditLog.createMany({
    data: [
      {
        gymId: ironhouse.id,
        actorType: 'webhook',
        actorId: 'mock',
        action: 'online_payment_renewed',
        entityType: 'Membership',
        summary: 'Auto-renewed Siddharth Gupta (Quarterly Strength) via Online Checkout — ₹6,500',
      },
      {
        gymId: ironhouse.id,
        actorType: 'owner',
        actorId: ihOwner.id,
        action: 'cash_payment_recorded',
        entityType: 'Membership',
        summary: 'Recorded CASH payment of ₹6,500 for Aditya Singh (Quarterly Strength)',
      },
      {
        gymId: ironhouse.id,
        actorType: 'public',
        action: 'qr_member_joined',
        entityType: 'Member',
        summary: 'Neha Iyer joined via /join/ironhouse-mumbai QR code — awaiting payment',
      },
    ],
  });

  // ---------------------------------------------------------------------------
  // TENANT 2: Shakti Gym & CrossFit, Koregaon Park (Pune) — proves multi-tenant isolation!
  // ---------------------------------------------------------------------------
  const shakti = await prisma.gym.create({
    data: {
      name: 'Shakti Gym & CrossFit',
      slug: 'shakti-pune',
      tagline: 'Functional Fitness & Olympic Lifting',
      city: 'Pune',
      address: 'Lane 7, Koregaon Park, Pune 411001',
      phone: '+919890099887',
      currency: 'INR',
    },
  });

  const shaktiOwner = await prisma.gymOwner.create({
    data: {
      gymId: shakti.id,
      name: 'Divya Joshi',
      email: 'divya@shaktigym.in',
      phone: '+919890099887',
      passwordHash: demoPasswordHash,
      role: 'owner',
    },
  });

  const shaktiPlan = await prisma.plan.create({
    data: {
      gymId: shakti.id,
      name: 'CrossFit Monthly',
      description: 'Unlimited WOD classes + open box access',
      pricePaise: 320000, // ₹3,200
      durationDays: 30,
      featuresJson: JSON.stringify(['Daily coach-led WOD', 'Open gym hours', 'Mobility Sunday']),
      sortOrder: 1,
    },
  });

  const shaktiMembers = [
    { name: 'Omkar Kulkarni', phone: '+919850111222', daysEnd: 22, method: 'online' as const },
    { name: 'Tanvi Bhosale', phone: '+919850333444', daysEnd: 2, method: 'cash' as const },
    { name: 'Sahil Deshpande', phone: '+919850555666', daysEnd: -4, method: 'online' as const },
  ];

  for (let i = 0; i < shaktiMembers.length; i++) {
    const sm = shaktiMembers[i];
    const startDate = addDays(today, sm.daysEnd - 30);
    const periodEnd = addDays(today, sm.daysEnd);
    const member = await prisma.member.create({
      data: {
        gymId: shakti.id,
        name: sm.name,
        phone: sm.phone,
      },
    });
    const ms = await prisma.membership.create({
      data: {
        gymId: shakti.id,
        memberId: member.id,
        planId: shaktiPlan.id,
        status: 'active',
        startDate,
        currentPeriodStart: startDate,
        currentPeriodEnd: periodEnd,
      },
    });
    await prisma.payment.create({
      data: {
        gymId: shakti.id,
        memberId: member.id,
        membershipId: ms.id,
        planId: shaktiPlan.id,
        amountPaise: shaktiPlan.pricePaise,
        currency: 'INR',
        method: sm.method,
        status: 'paid',
        provider: sm.method === 'online' ? 'mock' : 'cash',
        paymentId: `pay_seed_shakti_00${i + 1}`,
        periodStart: startDate,
        periodEnd,
        paidAt: addDays(today, -6),
        createdByOwnerId: sm.method === 'cash' ? shaktiOwner.id : null,
      },
    });
  }

  console.log('Seed complete!');
  console.log('  Tenant 1: IronHouse Fitness (ironhouse-mumbai) — kabir@ironhouse.in / demo1234 | Owner WA: +919820011223');
  console.log('    Disambiguation test: "paid Rahul" matches Rahul Sharma (•2233) & Rahul Verma (•4455)');
  console.log('  Tenant 2: Shakti Gym & CrossFit (shakti-pune) — divya@shaktigym.in / demo1234 | Owner WA: +919890099887');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
