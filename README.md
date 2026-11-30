# Amazoo — Full-Stack E-Commerce Platform

Amazoo is an Amazon-inspired online marketplace and operations platform built with Next.js 15, TypeScript, Tailwind CSS, Drizzle ORM, and PostgreSQL. It delivers an authentic end-to-end commerce workflow spanning storefront browsing, guest-to-user cart merging, idempotent server-verified checkout, Visa/Mastercard/Napas card gateway & PayQR payment adapters, atomic SKU inventory locking, RBAC administration, and live operational monitoring.

---

## Quick Start (Local Development Mode)

### Prerequisites
- Node.js `>= 20.18.0` (`npm 10+`)
- No external PostgreSQL server is required for local development — Amazoo runs an embedded PostgreSQL engine (`@electric-sql/pglite`) persisted to `./.data/postgres`, and seamlessly switches to standard `pg` (`node-postgres`) when `DATABASE_URL=postgresql://...` is provided.

### 1. Install Dependencies & Environment
```bash
cp .env.example .env
npm install
```

### 2. Apply Migrations & Seed Catalog / Accounts
```bash
npm run db:setup
```
This runs:
1. `tsx src/db/migrate.ts` — Applies SQL migrations from `./drizzle/` across all 35 normalized PostgreSQL tables.
2. `tsx src/db/seed.ts` — Ensures high-resolution JPEG product, category, and hero photography (`public/images/`) and seeds RBAC roles, test accounts, 25 multi-variant products, inventory, promotions, PayQR receiving bank account, strictly `CARD` (Visa/Mastercard/Napas) & `PAYQR` payment providers, and 6 clearly tagged `isDemo=true` sample orders.

### 3. Run Development Server
```bash
npm run dev
```
Open:
- **Customer Storefront**: `http://localhost:3000`
- **Admin Command Center**: `http://localhost:3000/admin`
- **Health Check**: `http://localhost:3000/api/health`

---

## Documented Development Accounts

> Local development only. On a public deployment any of these accounts still using the password below is suspended at start-up (`src/db/judges.ts`; opt out with `AMAZOO_PUBLIC_SAMPLE_ACCOUNTS=true`), and the sign-in page lists no accounts.

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| `SUPER_ADMIN` | `superadmin@amazoo.local` | `AmazooAdmin!2026` | Full access, payment credentials, banks, users, roles |
| `ADMIN` | `admin@amazoo.local` | `AmazooOps!2026` | Store ops, products, inventory, orders, customers, promotions |
| `ORDER_MANAGER` | `orders@amazoo.local` | `AmazooOrder!2026` | Order lifecycle, shipments, returns, customer order read |
| `PRODUCT_MANAGER` | `catalog@amazoo.local` | `AmazooProd!2026` | Products, categories, brands, inventory adjustments |
| `FINANCE` | `finance@amazoo.local` | `AmazooFin!2026` | Payment ledger, bank transfer reconciliation, refunds, analytics |
| `CUSTOMER` | `alex.customer@amazoo.local` | `AmazooShop!2026` | Storefront purchasing, saved addresses, personal order history |
| `CUSTOMER` | `maria.customer@amazoo.local` | `AmazooShop!2026` | Second customer account for cross-account isolation testing |

Sample Promo Codes: `WELCOME10` (10% off $50+), `SAVE25` ($25 off $150+), `AUDIO15` (15% off Audio & Headphones).

---

## Payment Provider Guide (`CARD` & `PAYQR`)

1. Sign in as `SUPER_ADMIN` (`superadmin@amazoo.local`) and navigate to **`/admin/settings/payments`**.
2. **Visa / Mastercard / Napas Card Gateway (`CARD`)**:
   - Configure Merchant ID (`CARD_MERCHANT_ID`), Access Key (`CARD_ACCESS_KEY`), and Webhook Secret (`CARD_WEBHOOK_SECRET`) in `/admin/settings/payments` or environment variables.
   - Secrets are encrypted at rest via AES-256-GCM (`SECRETS_ENCRYPTION_KEY`) and never exposed to browsers.
   - **Sandbox Mode**: Enables `/checkout/card-gateway/[paymentId]` with Visa/Mastercard/Napas BIN auto-detection and sandbox test cards that trigger signed HMAC-SHA256 payloads through the production webhook verifier (`/api/webhooks/CARD`).
   - **Production Mode**: Enforced by `validateProductionProviderCredentials()` to require valid merchant credentials.
3. **PayQR Instant Bank QR (`PAYQR`)**:
   - Add or update your receiving bank account (Bank Code, Napas BIN e.g. `970436` for Vietcombank, Account Number, Account Holder Name, PayQR toggle).
   - At checkout, Amazoo generates an EMVCo / Napas247 QR payload with a verified CRC-16/CCITT-FALSE checksum and unique transfer reference (`PAYQR_WEBHOOK_SECRET` optional for automated bank webhook verification).
   - Unreconciled PayQR transfers stay `PENDING` until an incoming signed webhook arrives or a `FINANCE` / `SUPER_ADMIN` user reconciles it on `/admin/payments` or `/admin/orders/[id]` (marking `environmentMode = MANUAL_RECONCILED` with audit attribution).

---

## Automated Testing

```bash
# 1. TypeScript static verification
npm run typecheck

# 2. Integration & security workflow tests (isolated in-memory PGlite PostgreSQL)
npm test

# 3. Production build
npm run build

# 4. End-to-end Playwright browser verification (requires built app)
npm run test:e2e
```

---

## Production Deployment (Docker & PostgreSQL)

1. Generate strong secrets (`openssl rand -hex 32`) for `SESSION_SECRET` and `SECRETS_ENCRYPTION_KEY`.
2. Update `docker-compose.yml` or provide environment variables:
   - `APP_MODE=production`
   - `DATABASE_URL=postgresql://amazoo:<password>@postgres:5432/amazoo`
   - `NEXT_PUBLIC_APP_URL=https://your-domain.com`
3. Start PostgreSQL + Amazoo:
   ```bash
   docker compose up -d --build
   ```
4. The container entrypoint runs `npx tsx src/db/migrate.ts` automatically before starting `next start`.
5. Run initial RBAC & settings setup (without demo orders when `APP_MODE=production`):
   ```bash
   docker compose exec amazoo npm run db:seed
   ```
6. Configure real bank accounts and production gateway credentials inside `/admin/settings/payments` before flipping providers from `SANDBOX` / `UNCONFIGURED` to `PRODUCTION`.
