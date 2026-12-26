# FitKhata — Multi-Tenant Gym Membership & WhatsApp Automation SaaS

Full-stack MVP built with **React (TypeScript + Vite + Tailwind CSS)**, **Node.js + Express + TypeScript**, and **Prisma ORM** (SQLite default for one-command local run + PostgreSQL production schema ready via `npm run db:postgres`).

## Project Tree

```text
├── .env.example
├── .gitignore
├── index.html
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── tsconfig.json
├── tsconfig.server.json
├── vite.config.ts
├── scripts/
│   ├── switch-db.mjs                # Switch Prisma schema between SQLite & PostgreSQL
│   └── create-super-admin.ts        # One-time Super Admin bootstrap
├── prisma/
│   ├── schema.prisma                # Active schema (SQLite default)
│   ├── schema.postgresql.prisma     # PostgreSQL production schema
│   └── seed.ts                      # Multi-tenant seed (IronHouse Mumbai w/ 2 Rahuls + Shakti Pune)
├── server/
│   └── src/
│       ├── index.ts                 # Express entry (raw body capture for webhook HMACs)
│       ├── config/
│       │   └── env.ts
│       ├── middleware/
│       │   ├── auth.ts              # Multi-tenant session auth (cookie + Bearer)
│       │   └── superAdminAuth.ts    # Separate platform-admin session auth
│       ├── lib/
│       │   ├── prisma.ts
│       │   ├── crypto.ts            # scrypt password hashing + HMAC-SHA256 verification
│       │   ├── phone.ts             # E.164 normalization & last-4 extraction
│       │   ├── format.ts            # INR paise formatting & renewal period calculation
│       │   └── membershipStatus.ts  # Live status badges & Hisab calculator
│       ├── services/
│       │   ├── whatsapp.ts          # Mock sandbox & Meta WhatsApp Cloud API adapter
│       │   ├── paymentProvider.ts   # Razorpay / Stripe / Mock checkout & signature verifier
│       │   ├── renewalService.ts    # Atomic Prisma $transaction cash & online renewals
│       │   ├── reminderService.ts   # T-5 / T-2 / T-0 / OVERDUE scanner + ReminderLog dedupe
│       │   └── commandParser.ts     # Owner WA parser ("paid <Name>", disambiguation, "report")
│       ├── jobs/
│       │   └── reminderJob.ts       # Optional node-cron scheduler
│       └── routes/
│           ├── auth.ts
│           ├── public.ts            # /join/:gymSlug & /pay/:token checkout endpoints
│           ├── payments.ts          # /api/payments/checkout & /api/webhooks/payments
│           ├── whatsapp.ts          # /api/webhooks/whatsapp & simulator
│           ├── admin.ts             # Tenant-isolated dashboard APIs
│           └── superAdmin.ts        # /api/super-admin platform APIs
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── index.css
    ├── types.ts
    ├── context/
    │   ├── AuthContext.tsx
    │   └── SuperAdminContext.tsx
    ├── lib/
    │   ├── api.ts
    │   ├── superAdminApi.ts
    │   └── format.ts
    ├── components/
    │   ├── Layout.tsx
    │   ├── StatusBadge.tsx
    │   ├── ManualRenewModal.tsx
    │   ├── PaymentHistoryDrawer.tsx
    │   └── AddMemberModal.tsx
    └── pages/
        ├── LoginPage.tsx
        ├── SuperAdminLoginPage.tsx  # /super-admin/login
        ├── SuperAdminDashboardPage.tsx # /super-admin platform console
        ├── JoinPage.tsx             # /join/:gymSlug mobile-first QR onboarding
        ├── CheckoutPage.tsx         # /pay/:token Razorpay/Stripe-compatible sandbox checkout
        ├── OverviewPage.tsx         # KPIs, collection split, quick actions & audit log
        ├── MembersPage.tsx          # Filters, manual renew, payment links & history drawer
        ├── QrOnboardingPage.tsx     # QR generator + downloadable PNG poster & SVG
        ├── WhatsAppSimulatorPage.tsx# Live WhatsApp chat bot simulator + message ledger
        ├── AutomationPage.tsx       # Reminder queue trigger, ReminderLog & webhook audit
        └── PlansSettingsPage.tsx    # Plans CRUD & provider status
```

## Quick Start (One-Command Local Run)

1. **Install dependencies** (already done if cloned into this workspace):
   ```bash
   npm install
   ```
2. **Copy env file** (already created as `.env` for local dev):
   ```bash
   cp .env.example .env
   ```
3. **Generate Prisma client, push SQLite schema, and seed demo data**:
   ```bash
   npm run setup
   ```
4. **Start both API (`:4000`) and Vite React client (`:5173`)**:
   ```bash
   npm run dev
   ```

Open **http://localhost:5173**!

## Demo Accounts (Password: `demo1234`)

| Tenant | Slug | Owner Email | Owner WhatsApp | Highlights |
| --- | --- | --- | --- | --- |
| **IronHouse Fitness** (Mumbai) | `ironhouse-mumbai` | `kabir@ironhouse.in` | `+919820011223` | 14 members incl. **2 Rahuls** (`•2233` Quarterly T-2, `•4455` Monthly Overdue), T-5 / T-2 / T-0 / Overdue candidates, pending QR signup |
| **Shakti Gym & CrossFit** (Pune) | `shakti-pune` | `divya@shaktigym.in` | `+919890099887` | Second isolated tenant to verify strict `gymId` multi-tenancy |

## Key Workflows to Test

1. **QR Member Onboarding**: Visit `/join/ironhouse-mumbai` (or download PNG poster from `/dashboard/qr`). Submit the form to create a `Member` + `pending` `Membership`, send a mock welcome WhatsApp message, and open `/pay/:token`.
2. **Online Payment → Auto-Renew & Idempotency**: Complete payment on `/pay/:token` (executes HMAC-SHA256 webhook verification + atomic Prisma `$transaction`). Click **Replay Duplicate Webhook** to confirm the expiry date does **not** double-extend.
3. **WhatsApp Owner Command Simulator** (`/dashboard/whatsapp`):
   - `paid Rahul` → triggers disambiguation listing **Rahul Sharma (•2233)** & **Rahul Verma (•4455)**.
   - `paid Rahul 2233` or `paid Rahul Quarterly` → atomically records CASH payment, extends expiry, logs audit trail, and sends confirmation to the member.
   - `report` / `report today` → returns live computed **Hisab**.
   - Toggle sender to **Stranger** → verifies unauthorized phone rejection.
4. **Automated Renewal Reminders** (`/dashboard/automation`): Click **Run Reminder Queue** twice — the first run dispatches T-2 / T-0 / OVERDUE reminders (skipping Priya Nair's pre-seeded T-5), and the second run skips all duplicates via `ReminderLog`.

## Switching to PostgreSQL

1. Update `DATABASE_URL` in `.env` to your PostgreSQL connection string.
2. Run:
   ```bash
   npm run db:postgres
   npm run db:push
   npm run db:seed
   ```
   (To switch back to SQLite anytime: `npm run db:sqlite`.)

## Super Admin Access

The platform console is available at `/super-admin/login` and uses credentials and sessions separate from gym owners. There is no public Super Admin registration endpoint.

After the Super Admin schema has been applied to the intended database, set these variables in the server environment and run the bootstrap command once:

```text
SUPER_ADMIN_NAME=Platform Administrator
SUPER_ADMIN_EMAIL=admin@example.com
SUPER_ADMIN_PASSWORD=<unique password with at least 12 characters>
```

```bash
npm run super-admin:create
```

The script creates the account only if that normalized email does not already exist. It does not print the password or hash, and it must not be run against production without approval.
