# Amazoo Technical Architecture

## 1. High-Level System Design

Amazoo unifies the Customer Storefront (`/`), Enterprise Admin Command Center (`/admin`), and Backend Commerce Engine (`src/server/*` + `src/app/api/*`) in a single Next.js 15 App Router TypeScript deployment backed by PostgreSQL.

- **Database Abstraction (`src/db/index.ts`)**: Dual-driver runtime supporting `@electric-sql/pglite` for zero-install local/test PostgreSQL execution and `pg` (`node-postgres` Pool) for production PostgreSQL clusters. Both execute identical Drizzle ORM (`src/db/schema.ts`) queries and SQL migrations (`./drizzle/`).
- **Server-Authoritative Commerce**: Client payloads never determine unit prices, promo discounts, shipping rates, taxes, payment status, or stock levels. Every cart calculation and checkout submission queries live PostgreSQL state inside a database transaction.

---

## 2. Database Schema Overview (35 Normalized Tables)

| Domain | Tables |
| :--- | :--- |
| **Identity & RBAC** | `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `sessions`, `password_reset_tokens`, `addresses` |
| **Catalog & Variants** | `categories` (self-referencing tree), `brands`, `products`, `product_images`, `product_variants`, `skus` |
| **Inventory Ledger** | `inventory` (`on_hand`, `reserved`, `sold`, `low_stock_threshold`), `inventory_movements` |
| **Shopping & Promos** | `carts`, `cart_items`, `wishlists`, `wishlist_items`, `promotions`, `promotion_usages` |
| **Orders & Shipping** | `orders`, `order_items` (immutable price snapshots), `order_events`, `shipments` |
| **Payments & Banking** | `payment_providers` (AES-256-GCM secrets), `bank_accounts`, `payments`, `payment_transactions` |
| **Ops & Observability** | `reviews`, `notifications`, `audit_logs`, `store_settings`, `support_inquiries` |

---

## 3. Atomic Concurrency & Order State Machine

### Checkout & Oversell Prevention (`src/server/services/order.service.ts`)
1. **Idempotency Guard**: `orders.idempotency_key` (`UNIQUE`) returns the existing order and payment immediately if a customer retries or double-clicks checkout.
2. **Atomic Reservation**: Inside `db.transaction`, each SKU executes:
   ```sql
   UPDATE inventory
   SET reserved = reserved + $qty, updated_at = NOW()
   WHERE sku_id = $skuId AND (on_hand - reserved) >= $qty
   RETURNING *;
   ```
   If zero rows return, `InsufficientStockError` aborts and rolls back the entire transaction—eliminating overselling under parallel requests.

### Explicit Fulfillment Lifecycle (`src/lib/orders/state-machine.ts`)
- `PENDING -> CONFIRMED -> PROCESSING -> PACKED -> SHIPPED -> DELIVERED`
- Exceptions: `CANCELLED` (pre-shipment releases `reserved` stock), `RETURN_REQUESTED -> RETURNED -> REFUNDED` (restocks `on_hand` on `RETURNED`).
- On `SHIPPED`, `on_hand` and `reserved` are both decremented while `sold` and `products.sold_count` are incremented.
- Fulfillment status and payment status (`UNPAID`, `PENDING`, `PAID`, `FAILED`, `EXPIRED`, `PARTIALLY_REFUNDED`, `REFUNDED`) are strictly decoupled.

---

## 4. Payment Adapter Architecture (`src/lib/payments/`)

Every supported payment method implements `PaymentProviderAdapter`:
- `CARD` (`card.adapter.ts` — Visa, Mastercard, Napas with HMAC-SHA256 webhook verification)
- `PAYQR` (`payqr.adapter.ts` — EMVCo/Napas247 TLV CRC-16 QR generator in `vietqr.ts` + signed bank webhook verification & Finance reconciliation)

### Webhook & Reconciliation Integrity
- Webhook endpoints verify signatures with `crypto.timingSafeEqual`, enforce `provider_event_id` uniqueness, validate exact `amount_cents` & `currency` match against the DB payment record, and persist raw payloads into `payment_transactions`.
- Manual bank transfers require `payments:reconcile` (`FINANCE` or `SUPER_ADMIN`), recording `reconciled_by_user_id`, `reconciled_at`, and `environment_mode = 'MANUAL_RECONCILED'`.

---

## 5. Security & Real-Time Operations

- **Authentication**: Random 32-byte session tokens stored as SHA-256 hashes in PostgreSQL (`HttpOnly`, `SameSite=Lax` cookies). Passwords use per-user salted `scrypt`.
- **RBAC Enforcement**: `src/middleware.ts` checks cookie presence and attaches `x-request-id` + security headers without importing DB code; Server Layouts and every `/api/admin/*` route enforce `requirePermission(...)` directly against DB role-permission bindings.
- **Real-Time Telemetry**: `/api/admin/realtime/stream` broadcasts Server-Sent Events (`NEW_ORDER`, `PAYMENT_CONFIRMED`, `ORDER_STATUS_CHANGED`, `LOW_STOCK`, `CUSTOMER_REGISTERED`) with automatic fallback to `/api/admin/realtime/poll`.
