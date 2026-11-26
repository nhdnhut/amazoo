import {
  pgTable,
  uuid,
  text,
  varchar,
  integer,
  boolean,
  timestamp,
  jsonb,
  numeric,
  primaryKey,
  uniqueIndex,
  index,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

// ============================================================================
// 1. IDENTITY, RBAC & CUSTOMER ACCOUNTS
// ============================================================================

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    phone: varchar('phone', { length: 40 }),
    passwordHash: text('password_hash').notNull(),
    status: varchar('status', { length: 24 }).notNull().default('ACTIVE'), // ACTIVE | SUSPENDED | ARCHIVED
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    preferences: jsonb('preferences').$type<Record<string, unknown>>().notNull().default({}),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_email_idx').on(table.email),
    index('users_status_idx').on(table.status),
  ]
);

export const roles = pgTable(
  'roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull(), // SUPER_ADMIN | ADMIN | ORDER_MANAGER | PRODUCT_MANAGER | FINANCE | CUSTOMER
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    isSystem: boolean('is_system').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('roles_code_idx').on(table.code)]
);

export const permissions = pgTable(
  'permissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 100 }).notNull(),
    name: varchar('name', { length: 140 }).notNull(),
    module: varchar('module', { length: 64 }).notNull(),
    description: text('description'),
  },
  (table) => [uniqueIndex('permissions_code_idx').on(table.code)]
);

export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: uuid('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.roleId, table.permissionId] })]
);

export const userRoles = pgTable(
  'user_roles',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.roleId] })]
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    ipAddress: varchar('ip_address', { length: 64 }),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_idx').on(table.tokenHash),
    index('sessions_user_id_idx').on(table.userId),
  ]
);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('password_reset_token_hash_idx').on(table.tokenHash)]
);

export const addresses = pgTable(
  'addresses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    fullName: varchar('full_name', { length: 160 }).notNull(),
    phone: varchar('phone', { length: 40 }).notNull(),
    province: varchar('province', { length: 120 }).notNull(),
    district: varchar('district', { length: 120 }).notNull(),
    ward: varchar('ward', { length: 120 }).notNull(),
    streetAddress: varchar('street_address', { length: 255 }).notNull(),
    deliveryInstructions: text('delivery_instructions'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('addresses_user_id_idx').on(table.userId)]
);

// ============================================================================
// 2. CATALOG & SKU INVENTORY
// ============================================================================

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    parentId: uuid('parent_id').references((): AnyPgColumn => categories.id, {
      onDelete: 'set null',
    }),
    name: varchar('name', { length: 140 }).notNull(),
    slug: varchar('slug', { length: 160 }).notNull(),
    description: text('description'),
    imageUrl: text('image_url'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('categories_slug_idx').on(table.slug),
    index('categories_parent_id_idx').on(table.parentId),
  ]
);

export const brands = pgTable(
  'brands',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 140 }).notNull(),
    slug: varchar('slug', { length: 160 }).notNull(),
    description: text('description'),
    logoUrl: text('logo_url'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('brands_slug_idx').on(table.slug)]
);

export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    brandId: uuid('brand_id')
      .notNull()
      .references(() => brands.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 240 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    shortDescription: text('short_description'),
    description: text('description').notNull(),
    specifications: jsonb('specifications').$type<Record<string, string>>().notNull().default({}),
    attributes: jsonb('attributes').$type<Record<string, unknown>>().notNull().default({}),
    basePriceCents: integer('base_price_cents').notNull(),
    compareAtPriceCents: integer('compare_at_price_cents'),
    status: varchar('status', { length: 24 }).notNull().default('DRAFT'), // DRAFT | PUBLISHED | ARCHIVED
    isFeatured: boolean('is_featured').notNull().default(false),
    isDeal: boolean('is_deal').notNull().default(false),
    ratingAvg: numeric('rating_avg', { precision: 3, scale: 2 }).notNull().default('0.00'),
    reviewCount: integer('review_count').notNull().default(0),
    soldCount: integer('sold_count').notNull().default(0),
    seoTitle: varchar('seo_title', { length: 255 }),
    seoDescription: text('seo_description'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('products_slug_idx').on(table.slug),
    index('products_category_id_idx').on(table.categoryId),
    index('products_brand_id_idx').on(table.brandId),
    index('products_status_idx').on(table.status),
  ]
);

export const productImages = pgTable(
  'product_images',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    altText: varchar('alt_text', { length: 255 }).notNull().default('Product image'),
    sortOrder: integer('sort_order').notNull().default(0),
    isPrimary: boolean('is_primary').notNull().default(false),
  },
  (table) => [index('product_images_product_id_idx').on(table.productId)]
);

export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 180 }).notNull(),
    options: jsonb('options').$type<Record<string, string>>().notNull().default({}),
    priceCents: integer('price_cents').notNull(),
    compareAtPriceCents: integer('compare_at_price_cents'),
    isDefault: boolean('is_default').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('product_variants_product_id_idx').on(table.productId)]
);

export const skus = pgTable(
  'skus',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 100 }).notNull(),
    barcode: varchar('barcode', { length: 100 }),
    weightGrams: integer('weight_grams').notNull().default(500),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('skus_code_idx').on(table.code),
    uniqueIndex('skus_variant_id_idx').on(table.variantId),
    index('skus_product_id_idx').on(table.productId),
  ]
);

export const inventory = pgTable(
  'inventory',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    skuId: uuid('sku_id')
      .notNull()
      .references(() => skus.id, { onDelete: 'cascade' }),
    onHand: integer('on_hand').notNull().default(0),
    reserved: integer('reserved').notNull().default(0),
    sold: integer('sold').notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('inventory_sku_id_idx').on(table.skuId)]
);

export const inventoryMovements = pgTable(
  'inventory_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    skuId: uuid('sku_id')
      .notNull()
      .references(() => skus.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 32 }).notNull(), // INITIAL_SEED | MANUAL_ADJUSTMENT | ORDER_RESERVED | ORDER_DEDUCTED | ORDER_RELEASED | RETURN_RESTOCKED
    quantityDelta: integer('quantity_delta').notNull(),
    previousOnHand: integer('previous_on_hand').notNull(),
    newOnHand: integer('new_on_hand').notNull(),
    previousReserved: integer('previous_reserved').notNull(),
    newReserved: integer('new_reserved').notNull(),
    referenceType: varchar('reference_type', { length: 40 }),
    referenceId: varchar('reference_id', { length: 120 }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('inventory_movements_sku_id_idx').on(table.skuId),
    index('inventory_movements_created_at_idx').on(table.createdAt),
  ]
);

// ============================================================================
// 3. SHOPPING, PROMOTIONS & ORDERS
// ============================================================================

export const carts = pgTable(
  'carts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestToken: varchar('guest_token', { length: 128 }),
    promoCode: varchar('promo_code', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('carts_user_id_idx').on(table.userId),
    uniqueIndex('carts_guest_token_idx').on(table.guestToken),
  ]
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    skuId: uuid('sku_id')
      .notNull()
      .references(() => skus.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('cart_items_cart_variant_idx').on(table.cartId, table.variantId),
    index('cart_items_cart_id_idx').on(table.cartId),
  ]
);

export const wishlists = pgTable(
  'wishlists',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wishlists_user_id_idx').on(table.userId)]
);

export const wishlistItems = pgTable(
  'wishlist_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    wishlistId: uuid('wishlist_id')
      .notNull()
      .references(() => wishlists.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wishlist_items_wishlist_product_idx').on(table.wishlistId, table.productId)]
);

export const promotions = pgTable(
  'promotions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    discountType: varchar('discount_type', { length: 24 }).notNull(), // PERCENTAGE | FIXED_AMOUNT
    discountValue: integer('discount_value').notNull(), // percent (e.g. 10) or cents (e.g. 2500)
    maxDiscountCents: integer('max_discount_cents'),
    minOrderCents: integer('min_order_cents').notNull().default(0),
    usageLimit: integer('usage_limit'),
    usedCount: integer('used_count').notNull().default(0),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('promotions_code_idx').on(table.code)]
);

export interface ShippingAddressSnapshot {
  fullName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  deliveryInstructions?: string | null;
}

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderNumber: varchar('order_number', { length: 40 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    customerEmail: varchar('customer_email', { length: 255 }).notNull(),
    customerName: varchar('customer_name', { length: 160 }).notNull(),
    customerPhone: varchar('customer_phone', { length: 40 }).notNull(),
    shippingAddressSnapshot: jsonb('shipping_address_snapshot').$type<ShippingAddressSnapshot>().notNull(),
    shippingMethod: varchar('shipping_method', { length: 32 }).notNull(), // STANDARD | EXPRESS | NEXT_DAY
    fulfillmentStatus: varchar('fulfillment_status', { length: 32 }).notNull().default('PENDING'),
    paymentStatus: varchar('payment_status', { length: 32 }).notNull().default('UNPAID'),
    paymentMethod: varchar('payment_method', { length: 32 }).notNull(), // CARD | PAYQR
    currency: varchar('currency', { length: 8 }).notNull().default('USD'),
    subtotalCents: integer('subtotal_cents').notNull(),
    discountCents: integer('discount_cents').notNull().default(0),
    shippingCents: integer('shipping_cents').notNull().default(0),
    taxCents: integer('tax_cents').notNull().default(0),
    totalCents: integer('total_cents').notNull(),
    promoCode: varchar('promo_code', { length: 64 }),
    promotionId: uuid('promotion_id').references(() => promotions.id, { onDelete: 'set null' }),
    internalNotes: text('internal_notes'),
    cancelReason: text('cancel_reason'),
    returnReason: text('return_reason'),
    isDemo: boolean('is_demo').notNull().default(false),
    environmentMode: varchar('environment_mode', { length: 24 }).notNull().default('DEVELOPMENT'),
    placedAt: timestamp('placed_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('orders_order_number_idx').on(table.orderNumber),
    uniqueIndex('orders_idempotency_key_idx').on(table.idempotencyKey),
    index('orders_user_id_idx').on(table.userId),
    index('orders_fulfillment_status_idx').on(table.fulfillmentStatus),
    index('orders_payment_status_idx').on(table.paymentStatus),
    index('orders_placed_at_idx').on(table.placedAt),
  ]
);

export const promotionUsages = pgTable(
  'promotion_usages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    promotionId: uuid('promotion_id')
      .notNull()
      .references(() => promotions.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    discountCents: integer('discount_cents').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('promotion_usages_promo_id_idx').on(table.promotionId)]
);

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),
    skuId: uuid('sku_id')
      .notNull()
      .references(() => skus.id, { onDelete: 'restrict' }),
    productNameSnapshot: varchar('product_name_snapshot', { length: 240 }).notNull(),
    variantNameSnapshot: varchar('variant_name_snapshot', { length: 180 }).notNull(),
    skuCodeSnapshot: varchar('sku_code_snapshot', { length: 100 }).notNull(),
    imageUrlSnapshot: text('image_url_snapshot').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
    originalUnitPriceCents: integer('original_unit_price_cents'),
    quantity: integer('quantity').notNull(),
    lineTotalCents: integer('line_total_cents').notNull(),
  },
  (table) => [index('order_items_order_id_idx').on(table.orderId)]
);

export const orderEvents = pgTable(
  'order_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 48 }).notNull(),
    fromStatus: varchar('from_status', { length: 32 }),
    toStatus: varchar('to_status', { length: 32 }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorRole: varchar('actor_role', { length: 48 }),
    message: text('message').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('order_events_order_id_idx').on(table.orderId),
    index('order_events_created_at_idx').on(table.createdAt),
  ]
);

export const shipments = pgTable(
  'shipments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    carrier: varchar('carrier', { length: 120 }).notNull().default('Amazoo Logistics'),
    trackingNumber: varchar('tracking_number', { length: 120 }),
    shippingMethod: varchar('shipping_method', { length: 32 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('PREPARING'), // PREPARING | SHIPPED | IN_TRANSIT | DELIVERED | RETURNED
    estimatedDeliveryAt: timestamp('estimated_delivery_at', { withTimezone: true }),
    shippedAt: timestamp('shipped_at', { withTimezone: true }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('shipments_order_id_idx').on(table.orderId)]
);

// ============================================================================
// 4. PAYMENTS, BANKING, REVIEWS, NOTIFICATIONS, AUDIT & SETTINGS
// ============================================================================

export const paymentProviders = pgTable(
  'payment_providers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 32 }).notNull(), // CARD | PAYQR
    displayName: varchar('display_name', { length: 120 }).notNull(),
    isEnabled: boolean('is_enabled').notNull().default(false),
    mode: varchar('mode', { length: 24 }).notNull().default('UNCONFIGURED'), // UNCONFIGURED | DEVELOPMENT_MOCK | SANDBOX | PRODUCTION
    instructions: text('instructions'),
    supportedCurrencies: jsonb('supported_currencies').$type<string[]>().notNull().default(['USD', 'VND']),
    publicConfig: jsonb('public_config').$type<Record<string, unknown>>().notNull().default({}),
    encryptedSecretConfig: text('encrypted_secret_config'),
    sortOrder: integer('sort_order').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('payment_providers_code_idx').on(table.code)]
);

export const bankAccounts = pgTable('bank_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  bankCode: varchar('bank_code', { length: 32 }).notNull(), // e.g. VCB
  napasBin: varchar('napas_bin', { length: 16 }).notNull(), // e.g. 970436
  bankName: varchar('bank_name', { length: 160 }).notNull(),
  accountNumber: varchar('account_number', { length: 64 }).notNull(),
  accountHolderName: varchar('account_holder_name', { length: 160 }).notNull(),
  branch: varchar('branch', { length: 160 }),
  currency: varchar('currency', { length: 8 }).notNull().default('VND'),
  enableVietQr: boolean('enable_vietqr').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export interface BankAccountSnapshot {
  bankCode: string;
  napasBin: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  branch?: string | null;
  currency: string;
}

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    providerCode: varchar('provider_code', { length: 32 }).notNull(),
    method: varchar('method', { length: 32 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('PENDING'), // UNPAID | PENDING | PAID | FAILED | EXPIRED | PARTIALLY_REFUNDED | REFUNDED
    environmentMode: varchar('environment_mode', { length: 24 }).notNull().default('DEVELOPMENT_MOCK'), // DEVELOPMENT_MOCK | SANDBOX | PRODUCTION | MANUAL_RECONCILED
    amountCents: integer('amount_cents').notNull(),
    refundedAmountCents: integer('refunded_amount_cents').notNull().default(0),
    currency: varchar('currency', { length: 8 }).notNull().default('USD'),
    transferReference: varchar('transfer_reference', { length: 64 }),
    qrPayload: text('qr_payload'),
    qrDataUrl: text('qr_data_url'),
    bankAccountSnapshot: jsonb('bank_account_snapshot').$type<BankAccountSnapshot>(),
    externalPaymentId: varchar('external_payment_id', { length: 120 }),
    checkoutUrl: text('checkout_url'),
    customerSubmittedNote: text('customer_submitted_note'),
    reconciledByUserId: uuid('reconciled_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    reconciledAt: timestamp('reconciled_at', { withTimezone: true }),
    reconciliationNote: text('reconciliation_note'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('payments_order_id_idx').on(table.orderId),
    uniqueIndex('payments_transfer_ref_idx').on(table.transferReference),
    index('payments_status_idx').on(table.status),
  ]
);

export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 32 }).notNull(), // INITIATED | WEBHOOK | RECONCILIATION | REFUND | FAILURE
    status: varchar('status', { length: 32 }).notNull(),
    amountCents: integer('amount_cents').notNull(),
    currency: varchar('currency', { length: 8 }).notNull().default('USD'),
    providerEventId: varchar('provider_event_id', { length: 128 }),
    providerTransactionRef: varchar('provider_transaction_ref', { length: 128 }),
    signatureVerified: boolean('signature_verified').notNull().default(false),
    rawPayload: jsonb('raw_payload').$type<Record<string, unknown>>().notNull().default({}),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('payment_transactions_payment_id_idx').on(table.paymentId),
    index('payment_transactions_order_id_idx').on(table.orderId),
    uniqueIndex('payment_transactions_event_id_idx').on(table.providerEventId),
  ]
);

export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    rating: integer('rating').notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    comment: text('comment').notNull(),
    isVerifiedPurchase: boolean('is_verified_purchase').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('reviews_product_id_idx').on(table.productId)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    recipientUserId: uuid('recipient_user_id').references(() => users.id, { onDelete: 'cascade' }),
    audience: varchar('audience', { length: 24 }).notNull(), // CUSTOMER | ADMIN
    type: varchar('type', { length: 48 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    body: text('body').notNull(),
    linkUrl: text('link_url'),
    isRead: boolean('is_read').notNull().default(false),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('notifications_recipient_idx').on(table.recipientUserId),
    index('notifications_audience_idx').on(table.audience),
    index('notifications_created_at_idx').on(table.createdAt),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: varchar('actor_email', { length: 255 }),
    actorRole: varchar('actor_role', { length: 64 }),
    action: varchar('action', { length: 120 }).notNull(),
    entityType: varchar('entity_type', { length: 64 }).notNull(),
    entityId: varchar('entity_id', { length: 120 }).notNull(),
    requestId: varchar('request_id', { length: 80 }),
    ipAddress: varchar('ip_address', { length: 64 }),
    beforeState: jsonb('before_state').$type<Record<string, unknown> | null>(),
    afterState: jsonb('after_state').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_entity_idx').on(table.entityType, table.entityId),
    index('audit_logs_created_at_idx').on(table.createdAt),
  ]
);

export const storeSettings = pgTable('store_settings', {
  key: varchar('key', { length: 80 }).primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedByUserId: uuid('updated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const supportInquiries = pgTable('support_inquiries', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 160 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  orderNumber: varchar('order_number', { length: 40 }),
  subject: varchar('subject', { length: 200 }).notNull(),
  message: text('message').notNull(),
  status: varchar('status', { length: 24 }).notNull().default('OPEN'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
