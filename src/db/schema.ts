import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Users & Admins (RBAC)
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').unique(), // Firebase Auth UID (nullable for native email/password accounts)
    username: text('username').notNull().unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull().default(''),
    passwordHash: text('password_hash'), // scrypt salt:hash for email/password auth
    role: text('role').notNull().default('user'), // user | support | moderator | admin | super_admin
    status: text('status').notNull().default('active'), // active | banned | suspended
    balance: numeric('balance', { precision: 14, scale: 4 }).notNull().default('0.0000'),
    spent: numeric('spent', { precision: 14, scale: 4 }).notNull().default('0.0000'),
    discountRate: numeric('discount_rate', { precision: 5, scale: 2 }).notNull().default('0.00'),
    apiKeyPreview: text('api_key_preview'),
    referralCode: text('referral_code').notNull().unique(),
    referredById: integer('referred_by_id'),
    referralEarnings: numeric('referral_earnings', { precision: 14, scale: 4 }).notNull().default('0.0000'),
    currencyCode: text('currency_code').notNull().default('USD'),
    languageCode: text('language_code').notNull().default('en'),
    timezone: text('timezone').notNull().default('UTC'),
    phone: text('phone').notNull().default(''),
    avatarUrl: text('avatar_url').notNull().default(''),
    themePreference: text('theme_preference').notNull().default('light'), // light | dark
    liquidGlass: boolean('liquid_glass').notNull().default(true),
    twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
    emailVerified: boolean('email_verified').notNull().default(false),
    smsVerified: boolean('sms_verified').notNull().default(false),
    lastLoginAt: timestamp('last_login_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_users_role').on(table.role),
    index('idx_users_status').on(table.status),
    index('idx_users_referred_by').on(table.referredById),
  ],
);

// 2. Sessions (Native Email/Password Auth Sessions)
export const sessions = pgTable(
  'sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_sessions_user_id').on(table.userId)],
);

// 3. Password Resets
export const passwordResets = pgTable(
  'password_resets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_password_resets_user').on(table.userId)],
);

// 4. API Keys (User API v2 Auth)
export const apiKeys = pgTable(
  'api_keys',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull().default('Default API Key'),
    keyPrefix: text('key_prefix').notNull(),
    keyHash: text('key_hash').notNull().unique(),
    isActive: boolean('is_active').notNull().default(true),
    lastUsedAt: timestamp('last_used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_api_keys_user_id').on(table.userId)],
);

// 5. Admin Roles & Permissions
export const adminRoles = pgTable('admin_roles', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  permissionsJson: jsonb('permissions_json').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. Service Categories
export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    platform: text('platform').notNull(), // Instagram, TikTok, YouTube, X, Telegram, Facebook, Spotify, LinkedIn, Traffic
    icon: text('icon').notNull().default('globe'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_categories_platform').on(table.platform)],
);

// 7. External SMM Providers
export const providers = pgTable('providers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  apiUrl: text('api_url').notNull(),
  apiKeySecret: text('api_key_secret').notNull(), // Stored server-side only, masked in API responses
  apiSecret: text('api_secret').notNull().default(''), // Optional secondary secret
  balance: numeric('balance', { precision: 14, scale: 4 }).notNull().default('0.0000'),
  currency: text('currency').notNull().default('USD'),
  status: text('status').notNull().default('active'), // active | inactive | error
  markupType: text('markup_type').notNull().default('percent'), // percent | fixed
  markupValue: numeric('markup_value', { precision: 10, scale: 4 }).notNull().default('50.0000'),
  minProfitMargin: numeric('min_profit_margin', { precision: 10, scale: 4 }).notNull().default('0.0000'),
  autoSyncRates: boolean('auto_sync_rates').notNull().default(true),
  priority: integer('priority').notNull().default(1),
  lastSyncAt: timestamp('last_sync_at'),
  lastError: text('last_error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 8. Provider Catalog Synced Services
export const providerServices = pgTable(
  'provider_services',
  {
    id: serial('id').primaryKey(),
    providerId: integer('provider_id')
      .references(() => providers.id, { onDelete: 'cascade' })
      .notNull(),
    externalServiceId: text('external_service_id').notNull(),
    name: text('name').notNull(),
    categoryName: text('category_name').notNull(),
    type: text('type').notNull().default('Default'),
    rate: numeric('rate', { precision: 14, scale: 4 }).notNull(),
    minOrder: integer('min_order').notNull().default(10),
    maxOrder: integer('max_order').notNull().default(100000),
    refillSupported: boolean('refill_supported').notNull().default(false),
    cancelSupported: boolean('cancel_supported').notNull().default(false),
    dripfeedSupported: boolean('dripfeed_supported').notNull().default(false),
    isAvailable: boolean('is_available').notNull().default(true),
    rawJson: jsonb('raw_json').$type<Record<string, unknown>>().default({}),
    syncedAt: timestamp('synced_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('idx_provider_external_svc').on(table.providerId, table.externalServiceId),
  ],
);

// 9. Storefront Services
export const services = pgTable(
  'services',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .references(() => categories.id, { onDelete: 'cascade' })
      .notNull(),
    providerId: integer('provider_id').references(() => providers.id, { onDelete: 'set null' }),
    fallbackProviderId: integer('fallback_provider_id').references(() => providers.id, { onDelete: 'set null' }),
    externalServiceId: text('external_service_id'),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    instructions: text('instructions').notNull().default(''),
    serviceType: text('service_type').notNull().default('default'), // default | package | custom_comments | dripfeed | subscriptions
    ratePer1000: numeric('rate_per_1000', { precision: 14, scale: 4 }).notNull(),
    providerRatePer1000: numeric('provider_rate_per_1000', { precision: 14, scale: 4 }).notNull().default('0.0000'),
    pricingMode: text('pricing_mode').notNull().default('auto'), // auto | manual_override
    markupType: text('markup_type').notNull().default('percent'), // percent | fixed
    markupValue: numeric('markup_value', { precision: 10, scale: 4 }).notNull().default('50.0000'),
    minProfit: numeric('min_profit', { precision: 10, scale: 4 }).notNull().default('0.0000'),
    priority: integer('priority').notNull().default(1),
    minQuantity: integer('min_quantity').notNull().default(10),
    maxQuantity: integer('max_quantity').notNull().default(100000),
    avgTime: text('avg_time').notNull().default('15 minutes'),
    refillEnabled: boolean('refill_enabled').notNull().default(false),
    refillDays: integer('refill_days').notNull().default(30),
    cancelEnabled: boolean('cancel_enabled').notNull().default(false),
    dripfeedEnabled: boolean('dripfeed_enabled').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_services_category').on(table.categoryId),
    index('idx_services_active').on(table.isActive),
  ],
);

// 10. User Favorite Services
export const favoriteServices = pgTable(
  'favorite_services',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    serviceId: integer('service_id')
      .references(() => services.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('idx_fav_user_service').on(table.userId, table.serviceId)],
);

// 11. Orders
export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: integer('order_number').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    serviceId: integer('service_id')
      .references(() => services.id, { onDelete: 'restrict' })
      .notNull(),
    providerId: integer('provider_id').references(() => providers.id, { onDelete: 'set null' }),
    externalOrderId: text('external_order_id'),
    link: text('link').notNull(),
    quantity: integer('quantity').notNull(),
    charge: numeric('charge', { precision: 14, scale: 4 }).notNull(),
    providerCost: numeric('provider_cost', { precision: 14, scale: 4 }).notNull().default('0.0000'),
    profit: numeric('profit', { precision: 14, scale: 4 }).notNull().default('0.0000'),
    startCount: integer('start_count').notNull().default(0),
    remains: integer('remains').notNull().default(0),
    status: text('status').notNull().default('pending'), // pending | processing | in_progress | completed | partial | canceled | refunded | error
    orderMode: text('order_mode').notNull().default('single'), // single | mass | dripfeed | subscription | api
    dripfeedRuns: integer('dripfeed_runs'),
    dripfeedInterval: integer('dripfeed_interval'), // minutes
    subscriptionPosts: integer('subscription_posts'),
    subscriptionMin: integer('subscription_min'),
    subscriptionMax: integer('subscription_max'),
    subscriptionExpiry: text('subscription_expiry'),
    subscriptionStatus: text('subscription_status').notNull().default('active'), // active | paused | canceled | completed
    customComments: text('custom_comments'),
    refillStatus: text('refill_status').notNull().default('none'), // none | requested | processing | completed | rejected
    cancelRequested: boolean('cancel_requested').notNull().default(false),
    idempotencyKey: text('idempotency_key').unique(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_orders_user_id').on(table.userId),
    index('idx_orders_status').on(table.status),
    index('idx_orders_created_at').on(table.createdAt),
  ],
);

// 12. Order Audit Logs
export const orderLogs = pgTable(
  'order_logs',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    actorId: integer('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    previousStatus: text('previous_status'),
    newStatus: text('new_status'),
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_order_logs_order_id').on(table.orderId)],
);

// 13. Refill Requests
export const refillRequests = pgTable(
  'refill_requests',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    externalRefillId: text('external_refill_id'),
    status: text('status').notNull().default('pending'), // pending | processing | completed | rejected
    adminNote: text('admin_note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_refill_order').on(table.orderId)],
);

// 14. Payment Gateways
export const paymentGateways = pgTable('payment_gateways', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  displayName: text('display_name').notNull().default(''),
  logoUrl: text('logo_url').notNull().default(''),
  currency: text('currency').notNull().default('USD'),
  type: text('type').notNull().default('manual'), // automatic | manual
  minAmount: numeric('min_amount', { precision: 14, scale: 2 }).notNull().default('5.00'),
  maxAmount: numeric('max_amount', { precision: 14, scale: 2 }).notNull().default('10000.00'),
  feePercent: numeric('fee_percent', { precision: 5, scale: 2 }).notNull().default('0.00'),
  bonusPercent: numeric('bonus_percent', { precision: 5, scale: 2 }).notNull().default('0.00'),
  instructions: text('instructions').notNull().default(''),
  configJson: jsonb('config_json').$type<Record<string, string>>().default({}),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 15. Deposits
export const deposits = pgTable(
  'deposits',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    gatewayId: integer('gateway_id')
      .references(() => paymentGateways.id, { onDelete: 'restrict' })
      .notNull(),
    amount: numeric('amount', { precision: 14, scale: 4 }).notNull(),
    fee: numeric('fee', { precision: 14, scale: 4 }).notNull().default('0.0000'),
    bonus: numeric('bonus', { precision: 14, scale: 4 }).notNull().default('0.0000'),
    netCredited: numeric('net_credited', { precision: 14, scale: 4 }).notNull(),
    currency: text('currency').notNull().default('USD'),
    referenceCode: text('reference_code').notNull().unique(),
    senderNumber: text('sender_number').notNull().default(''),
    proofNote: text('proof_note').notNull().default(''),
    receiptImageUrl: text('receipt_image_url'),
    rejectionReason: text('rejection_reason').notNull().default(''),
    status: text('status').notNull().default('pending'), // pending | completed | rejected
    reviewedBy: integer('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_deposits_user').on(table.userId),
    index('idx_deposits_status').on(table.status),
  ],
);

// 16. Payment Logs
export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    depositId: integer('deposit_id').references(() => deposits.id, { onDelete: 'set null' }),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    gatewayCode: text('gateway_code').notNull(),
    externalTxnId: text('external_txn_id').notNull(),
    amount: numeric('amount', { precision: 14, scale: 4 }).notNull(),
    status: text('status').notNull(),
    payloadSummary: jsonb('payload_summary').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_payments_user').on(table.userId)],
);

// 17. Immutable Financial Ledger (Transactions)
export const transactions = pgTable(
  'transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(), // deposit | order_charge | order_refund | partial_refund | admin_credit | admin_debit | referral_commission | coupon_bonus
    amount: numeric('amount', { precision: 14, scale: 4 }).notNull(),
    balanceBefore: numeric('balance_before', { precision: 14, scale: 4 }).notNull(),
    balanceAfter: numeric('balance_after', { precision: 14, scale: 4 }).notNull(),
    referenceType: text('reference_type').notNull(), // order | deposit | referral | coupon | admin
    referenceId: text('reference_id'),
    description: text('description').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_transactions_user').on(table.userId),
    index('idx_transactions_created_at').on(table.createdAt),
  ],
);

// 18. Referrals
export const referrals = pgTable(
  'referrals',
  {
    id: serial('id').primaryKey(),
    referrerId: integer('referrer_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    referredUserId: integer('referred_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    commissionRate: numeric('commission_rate', { precision: 5, scale: 2 }).notNull().default('5.00'),
    totalEarned: numeric('total_earned', { precision: 14, scale: 4 }).notNull().default('0.0000'),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_referrals_referrer').on(table.referrerId)],
);

// 19. Coupons
export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  type: text('type').notNull().default('bonus_credit'), // bonus_credit | percent_discount
  value: numeric('value', { precision: 10, scale: 2 }).notNull(),
  minDeposit: numeric('min_deposit', { precision: 14, scale: 2 }).notNull().default('0.00'),
  maxUses: integer('max_uses').notNull().default(100),
  usedCount: integer('used_count').notNull().default(0),
  expiresAt: timestamp('expires_at'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 20. Coupon Redemptions
export const couponRedemptions = pgTable(
  'coupon_redemptions',
  {
    id: serial('id').primaryKey(),
    couponId: integer('coupon_id')
      .references(() => coupons.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    amountCredited: numeric('amount_credited', { precision: 14, scale: 4 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('idx_coupon_user_once').on(table.couponId, table.userId)],
);

// 21. Support Tickets
export const tickets = pgTable(
  'tickets',
  {
    id: serial('id').primaryKey(),
    ticketNumber: text('ticket_number').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    subject: text('subject').notNull(),
    category: text('category').notNull().default('order'), // order | payment | api | refill | account | other
    relatedOrderId: text('related_order_id'),
    priority: text('priority').notNull().default('medium'), // low | medium | high
    status: text('status').notNull().default('open'), // open | answered | pending | closed
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_tickets_user').on(table.userId),
    index('idx_tickets_status').on(table.status),
  ],
);

// 22. Ticket Messages & Attachments
export const ticketMessages = pgTable(
  'ticket_messages',
  {
    id: serial('id').primaryKey(),
    ticketId: integer('ticket_id')
      .references(() => tickets.id, { onDelete: 'cascade' })
      .notNull(),
    senderId: integer('sender_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    senderRole: text('sender_role').notNull().default('user'), // user | admin
    message: text('message').notNull(),
    attachmentName: text('attachment_name'),
    attachmentDataUrl: text('attachment_data_url'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_ticket_messages_ticket').on(table.ticketId)],
);

// 23. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }), // null = global notification
    title: text('title').notNull(),
    message: text('message').notNull(),
    type: text('type').notNull().default('system'), // order | payment | ticket | system | promo
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_notifications_user').on(table.userId)],
);

// 24. Announcements
export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  category: text('category').notNull().default('service_update'),
  isPublished: boolean('is_published').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 25. FAQs
export const faqs = pgTable('faqs', {
  id: serial('id').primaryKey(),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
  category: text('category').notNull().default('General'),
  sortOrder: integer('sort_order').notNull().default(0),
  isPublished: boolean('is_published').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 26. Blog Posts
export const blogPosts = pgTable('blog_posts', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  excerpt: text('excerpt').notNull(),
  content: text('content').notNull(),
  category: text('category').notNull().default('Growth Strategy'),
  authorName: text('author_name').notNull().default('Editorial Team'),
  isPublished: boolean('is_published').notNull().default(true),
  publishedAt: timestamp('published_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 27. Custom CMS Pages (Terms, Privacy, Custom)
export const customPages = pgTable('custom_pages', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  metaDescription: text('meta_description').notNull().default(''),
  isPublished: boolean('is_published').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 28. Website & Platform Settings
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  groupName: text('group_name').notNull().default('general'), // general | seo | contact | social | email | tax | referral | api | maintenance
  value: text('value').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 29. Themes
export const themes = pgTable('themes', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  primaryColor: text('primary_color').notNull().default('#059669'),
  surfaceColor: text('surface_color').notNull().default('#FFFFFF'),
  accentColor: text('accent_color').notNull().default('#10B981'),
  isActive: boolean('is_active').notNull().default(false),
  configJson: jsonb('config_json').$type<Record<string, string>>().default({}),
});

// 30. Languages
export const languages = pgTable('languages', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  nativeName: text('native_name').notNull(),
  isRtl: boolean('is_rtl').notNull().default(false),
  isDefault: boolean('is_default').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
});

// 31. Currencies
export const currencies = pgTable('currencies', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  symbol: text('symbol').notNull(),
  rateToUsd: numeric('rate_to_usd', { precision: 14, scale: 6 }).notNull().default('1.000000'),
  isDefault: boolean('is_default').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
});

// 32. Navigation Menus
export const menus = pgTable('menus', {
  id: serial('id').primaryKey(),
  location: text('location').notNull().default('header'), // header | footer | user_sidebar
  label: text('label').notNull(),
  href: text('href').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isExternal: boolean('is_external').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
});

// 33. Activity Logs
export const activityLogs = pgTable(
  'activity_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    ipAddress: text('ip_address'),
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_activity_created').on(table.createdAt)],
);

// 34. Security Logs
export const securityLogs = pgTable(
  'security_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    eventType: text('event_type').notNull(),
    severity: text('severity').notNull().default('info'), // info | warning | critical
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_security_created').on(table.createdAt)],
);

// 35. Provider API Logs
export const providerLogs = pgTable(
  'provider_logs',
  {
    id: serial('id').primaryKey(),
    providerId: integer('provider_id')
      .references(() => providers.id, { onDelete: 'cascade' })
      .notNull(),
    action: text('action').notNull(),
    status: text('status').notNull(), // success | error
    requestSummary: text('request_summary').notNull().default(''),
    responseSummary: text('response_summary').notNull().default(''),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_provider_logs_provider').on(table.providerId)],
);

// 36. Login History & IP Tracking
export const loginHistory = pgTable(
  'login_history',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    ipAddress: text('ip_address').notNull().default('unknown'),
    userAgent: text('user_agent').notNull().default(''),
    method: text('method').notNull().default('password'), // password | google | admin_claim
    status: text('status').notNull().default('success'), // success | blocked | suspicious
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_login_history_user').on(table.userId)],
);

// 37. Email & SMS Verification Logs
export const verificationLogs = pgTable(
  'verification_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    channel: text('channel').notNull().default('email'), // email | sms
    target: text('target').notNull(),
    codeHash: text('code_hash').notNull(),
    status: text('status').notNull().default('pending'), // pending | verified | expired
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_verification_logs_user').on(table.userId)],
);

// 38. Client-Specific Service Pricing & Visibility
export const clientServiceOverrides = pgTable(
  'client_service_overrides',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    serviceId: integer('service_id')
      .references(() => services.id, { onDelete: 'cascade' })
      .notNull(),
    customRatePer1000: numeric('custom_rate_per_1000', { precision: 14, scale: 4 }),
    isHidden: boolean('is_hidden').notNull().default(false),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('idx_client_svc_override').on(table.userId, table.serviceId)],
);

// 39. Child Panels
export const childPanels = pgTable(
  'child_panels',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    domain: text('domain').notNull().unique(),
    currencyCode: text('currency_code').notNull().default('USD'),
    adminUsername: text('admin_username').notNull(),
    pricePerMonth: numeric('price_per_month', { precision: 14, scale: 2 }).notNull().default('25.00'),
    status: text('status').notNull().default('pending'), // pending | active | rejected | suspended
    apiKeyPrefix: text('api_key_prefix').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_child_panels_user').on(table.userId)],
);

// 40. Bank Accounts for Bank Transfer
export const bankAccounts = pgTable('bank_accounts', {
  id: serial('id').primaryKey(),
  bankName: text('bank_name').notNull(),
  accountName: text('account_name').notNull(),
  accountNumber: text('account_number').notNull(),
  branchName: text('branch_name').notNull().default(''),
  routingCode: text('routing_code').notNull().default(''),
  instructions: text('instructions').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 41. Order Templates
export const orderTemplates = pgTable(
  'order_templates',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    serviceId: integer('service_id')
      .references(() => services.id, { onDelete: 'cascade' })
      .notNull(),
    link: text('link').notNull(),
    quantity: integer('quantity').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_order_templates_user').on(table.userId)],
);

// 42. Cron Jobs
export const cronJobs = pgTable('cron_jobs', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  scheduleLabel: text('schedule_label').notNull().default('Every 5 minutes'),
  isEnabled: boolean('is_enabled').notNull().default(true),
  lastRunAt: timestamp('last_run_at'),
  lastStatus: text('last_status').notNull().default('idle'),
  lastSummary: text('last_summary').notNull().default(''),
});

// 43. Cron Execution Logs
export const cronLogs = pgTable(
  'cron_logs',
  {
    id: serial('id').primaryKey(),
    cronJobId: integer('cron_job_id')
      .references(() => cronJobs.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('success'), // success | error
    itemsProcessed: integer('items_processed').notNull().default(0),
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_cron_logs_job').on(table.cronJobId)],
);

// 44. Admin Tasks
export const adminTasks = pgTable('admin_tasks', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  priority: text('priority').notNull().default('medium'), // low | medium | high
  status: text('status').notNull().default('pending'), // pending | in_progress | completed
  assignedToId: integer('assigned_to_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  orders: many(orders),
  transactions: many(transactions),
  deposits: many(deposits),
  tickets: many(tickets),
  apiKeys: many(apiKeys),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  services: many(services),
}));

export const servicesRelations = relations(services, ({ one, many }) => ({
  category: one(categories, {
    fields: [services.categoryId],
    references: [categories.id],
  }),
  provider: one(providers, {
    fields: [services.providerId],
    references: [providers.id],
  }),
  orders: many(orders),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  service: one(services, {
    fields: [orders.serviceId],
    references: [services.id],
  }),
  logs: many(orderLogs),
}));

export const ticketsRelations = relations(tickets, ({ one, many }) => ({
  user: one(users, {
    fields: [tickets.userId],
    references: [users.id],
  }),
  messages: many(ticketMessages),
}));
