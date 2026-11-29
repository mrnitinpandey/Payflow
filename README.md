# PayFlow 💳

PayFlow is a production-style simulated digital wallet and payment processing platform built with a high-performance modern tech stack. It features double-entry ledger accounting, atomic peer-to-peer transfers, merchant checkout workflows, automated ledger reconciliation, and dedicated role-based portals for Customers, Merchants, and Administrators.

---

## 🌟 Key Features

### 👤 Customer Portal (`/dashboard`)
- **Real-Time Digital Wallet**: Displays live balance in INR minor units (paise) with available and pending funds.
- **Deposit & Withdrawal**: Simulated deposits and overdraft-protected bank withdrawals creating immutable double-entry ledger records.
- **Peer-to-Peer Transfers**: Instant money transfers to any registered customer or merchant by email or user ID.
- **Payment Requests**: Generate custom payment links and manage incoming payment requests with instant accept/reject settlement.
- **Transaction History**: Real-time filtering by type (Deposit, Withdrawal, Transfer, Merchant Payment), text search by reference/description, and one-click CSV export.

### 🏢 Merchant Portal (`/merchant/dashboard`)
- **Business Performance Analytics**: Total sales volume, payment success rates, and real-time order statistics.
- **Hosted Checkout Sessions**: Generate payment links (`/checkout/[reference]`) with order details and 256-bit simulated encrypted payment processing.
- **Refund Management**: Execute full or partial customer refunds with ledger adjustments.
- **API Key Management**: Create and revoke sandbox API secret keys (`pf_live_...`) with SHA-256 hashed storage.
- **Webhook Management**: Register webhook endpoints with HMAC signing secrets (`whsec_...`).
- **Reports**: Export comprehensive payment records to CSV.

### 🛡️ Platform Admin Portal (`/admin/dashboard`)
- **Platform Overview**: System-wide counts for registered users, active merchants, gross volume, and ledger balance verification.
- **User Directory**: Search, inspect, and toggle account statuses (`ACTIVE` / `SUSPENDED`).
- **Merchant Verification**: Review and approve or suspend merchant store applications.
- **Double-Entry Ledger**: Live view of every debit and credit ledger entry across all platform accounts.
- **Automated Reconciliation**: One-click reconciliation engine verifying debit-credit equality (`total_debits == total_credits`).
- **Audit Trail**: Immutable logs of all administrative and financial activities.

---

## 🏗️ Architecture & Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Monorepo** | npm Workspaces (`apps/*`, `packages/*`) |
| **Frontend** | [Next.js 15](https://nextjs.org/) (App Router), React 19, Tailwind CSS, Lucide Icons |
| **Backend API** | [NestJS](https://nestjs.com/), Express, Passport JWT, class-validator, Helmet |
| **Database & ORM** | [PostgreSQL 16](https://www.postgresql.org/), [Prisma ORM](https://www.prisma.io/) |
| **Ledger System** | Double-Entry Accounting with row-level locks and `BigInt` minor units |
| **Background Jobs** | [BullMQ](https://bullmq.io/), [Redis 7](https://redis.io/) |
| **Dev Orchestration** | Custom cross-platform multi-process runner (`scripts/dev.js`) |

---

## 📁 Repository Structure

```text
PayFlow/
├── apps/
│   ├── api/            # NestJS Backend API (port 4000)
│   │   ├── prisma/     # Prisma Schema, Migrations, and Seed script
│   │   └── src/        # Auth, Ledger, Wallet, Merchant, Admin, Checkout modules
│   ├── web/            # Next.js 15 Frontend (port 3000)
│   │   └── src/app/    # Customer, Merchant, Admin dashboards, Login, Register, Checkout
│   └── worker/         # BullMQ Background Worker
├── packages/
│   └── shared/         # Shared TypeScript types, enums, and currency utilities
├── infrastructure/     # Dockerfiles and Nginx configuration
├── scripts/
│   └── dev.js          # Cross-platform parallel dev runner
├── docker-compose.yml  # Local PostgreSQL and Redis service orchestration
└── package.json        # Root workspace configuration
```

---

## 🚀 Quick Start

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v20+)
- [PostgreSQL](https://www.postgresql.org/) (or Docker for containerized services)
- [Redis](https://redis.io/) (optional for local queue processing)

### 2. Installation
Clone the repository and install root and workspace dependencies:

```bash
git clone https://github.com/mrnitinpandey/Payflow.git
cd Payflow
npm install
```

### 3. Environment Setup
Copy the example environment file:

```bash
cp .env.example .env
```

Ensure your PostgreSQL credentials in `.env` match your local setup:
```env
DATABASE_URL="postgresql://payflow:payflow_dev_password@localhost:5432/payflow_db?schema=public"
```

*(Optional: If using Docker, spin up PostgreSQL and Redis with `docker compose up -d postgres redis`)*

### 4. Database Migration & Seeding
Initialize the database schema and seed default demo accounts:

```bash
npm run prisma:migrate
npm run prisma:seed
```

### 5. Start the Application
Run all three services (API, Web Frontend, and Background Worker) with a single command:

```bash
npm run dev
```

The services will be available at:
- **Frontend**: [http://localhost:3000](http://localhost:3000)
- **Backend API**: [http://localhost:4000/api/v1](http://localhost:4000/api/v1)
- **API Swagger Docs**: [http://localhost:4000/api/docs](http://localhost:4000/api/docs)

---

## 🔑 Demo Accounts

Use these pre-seeded demo accounts to explore the different roles:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Customer** | `customer@payflow.dev` | `PayFlow@Dev2026!` |
| **Merchant** | `merchant@payflow.dev` | `PayFlow@Dev2026!` |
| **Administrator** | `admin@payflow.dev` | `PayFlow@Dev2026!` |

---

## 🛡️ Financial Integrity & Security Principles

- **ACID Transactions**: Financial operations are wrapped inside PostgreSQL atomic transactions (`prisma.$transaction`).
- **No Floating-Point Money**: All financial values are calculated in integer minor currency units (`BigInt` / paise).
- **Double-Entry Ledger**: Every fund movement records matching debit and credit entries to guarantee balance sheet equality.
- **Password Security**: Passwords are encrypted using bcrypt (12 rounds) with no plaintext storage.
- **Role-Based Access Control**: Route-level guards enforce permissions on every API endpoint.

---

## 📄 License

This project is licensed under the MIT License.
