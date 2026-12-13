import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  platformCode: text('platform_code'),
  email: text('email').notNull(),
  displayName: text('display_name'),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('customer'), // 'admin' | 'customer'
  walletBalanceCents: integer('wallet_balance_cents').notNull().default(0),
  isBanned: boolean('is_banned').notNull().default(false),
  bannedUntil: timestamp('banned_until'),
  banReason: text('ban_reason'),
  bannedByUserId: integer('banned_by_user_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const walletDeposits = pgTable('wallet_deposits', {
  id: serial('id').primaryKey(),
  depositNumber: text('deposit_number').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  method: text('method').notNull(), // slug referencing deposit_methods.slug
  methodNameSnapshot: text('method_name_snapshot'),
  amountCents: integer('amount_cents').notNull(),
  localAmountText: text('local_amount_text'),
  senderReference: text('sender_reference').notNull(),
  receiptImageData: text('receipt_image_data').notNull(),
  customerNote: text('customer_note'),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
  adminNote: text('admin_note'),
  reviewedByUserId: integer('reviewed_by_user_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  reviewedAt: timestamp('reviewed_at'),
});

export const depositMethods = pgTable('deposit_methods', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  accountLabelAr: text('account_label_ar').notNull(),
  accountValue: text('account_value').notNull(),
  instructionsAr: text('instructions_ar').notNull().default(''),
  imageUrl: text('image_url').notNull().default('icon:wallet'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const walletTransactions = pgTable('wallet_transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(), // 'deposit' | 'order_payment' | 'admin_credit' | 'admin_debit' | 'refund'
  amountCents: integer('amount_cents').notNull(),
  balanceAfterCents: integer('balance_after_cents').notNull(),
  descriptionAr: text('description_ar').notNull(),
  referenceCode: text('reference_code'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminInvitations = pgTable('admin_invitations', {
  id: serial('id').primaryKey(),
  inviterUserId: integer('inviter_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  targetUserId: integer('target_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'accepted' | 'declined' | 'cancelled'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  respondedAt: timestamp('responded_at'),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(), // 'order_new' | 'order_update' | 'deposit_new' | 'deposit_update' | 'wallet_adjust' | 'admin_invite' | 'ticket_new' | 'ticket_reply'
  title: text('title').notNull(),
  body: text('body').notNull(),
  linkPath: text('link_path'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  ticketNumber: text('ticket_number').notNull().unique(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  senderName: text('sender_name').notNull(),
  senderContact: text('sender_contact').notNull(),
  subject: text('subject').notNull(),
  orderNumber: text('order_number'),
  message: text('message').notNull(),
  status: text('status').notNull().default('open'), // 'open' | 'replied' | 'closed'
  adminReply: text('admin_reply'),
  repliedByUserId: integer('replied_by_user_id'),
  repliedAt: timestamp('replied_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const apps = pgTable('apps', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  nameAr: text('name_ar').notNull(),
  category: text('category').notNull().default('live'), // 'voice' | 'live'
  currencyUnit: text('currency_unit').notNull().default('كوينز'),
  descriptionAr: text('description_ar').notNull(),
  idHelperAr: text('id_helper_ar').notNull(),
  imageUrl: text('image_url').notNull(),
  trackStock: boolean('track_stock').notNull().default(false),
  coinStock: integer('coin_stock').notNull().default(0),
  rateCoins: integer('rate_coins').notNull().default(1000),
  ratePriceCents: integer('rate_price_cents').notNull().default(100),
  minCoins: integer('min_coins').notNull().default(100),
  costRatePriceCents: integer('cost_rate_price_cents').notNull().default(0),
  profitMarginBps: integer('profit_margin_bps').notNull().default(0),
  tieredPricingEnabled: boolean('tiered_pricing_enabled').notNull().default(false),
  profitTiersJson: text('profit_tiers_json'),
  verifyEndpointUrl: text('verify_endpoint_url'),
  verifyApiKey: text('verify_api_key'),
  supplierProviderId: integer('supplier_provider_id').references(
    () => supplierProviders.id,
    { onDelete: 'set null' }
  ),
  supplierServiceId: text('supplier_service_id'),
  supplierAutoEnabled: boolean('supplier_auto_enabled').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supplierProviders = pgTable('supplier_providers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  adapterType: text('adapter_type').notNull().default('generic_json'), // 'generic_json' | 'smm_v2' | 'form_action'
  baseUrl: text('base_url').notNull(),
  authType: text('auth_type').notNull().default('bearer'), // 'bearer' | 'x_api_key' | 'body_key' | 'basic'
  apiKey: text('api_key'),
  apiSecret: text('api_secret'),
  balanceEndpoint: text('balance_endpoint').notNull().default('/balance'),
  orderEndpoint: text('order_endpoint').notNull().default('/orders'),
  statusEndpoint: text('status_endpoint').notNull().default('/orders/{externalOrderId}'),
  extraHeadersJson: text('extra_headers_json'),
  autoDispatchOnOrder: boolean('auto_dispatch_on_order').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  lastSyncAt: timestamp('last_sync_at'),
  lastBalanceText: text('last_balance_text'),
  lastError: text('last_error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const appFrames = pgTable('app_frames', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  imageUrl: text('image_url').notNull(),
  isTransparentCenter: boolean('is_transparent_center').notNull().default(false),
  insetShape: text('inset_shape').notNull().default('rounded'), // 'rounded' | 'circle'
  insetTopPct: integer('inset_top_pct').notNull().default(18),
  insetLeftPct: integer('inset_left_pct').notNull().default(18),
  insetSizePct: integer('inset_size_pct').notNull().default(64),
  sortOrder: integer('sort_order').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customSections = pgTable('custom_sections', {
  id: serial('id').primaryKey(),
  titleAr: text('title_ar').notNull(),
  subtitleAr: text('subtitle_ar').notNull().default(''),
  imageUrl: text('image_url').notNull(),
  frameImageUrl: text('frame_image_url'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customSectionItems = pgTable('custom_section_items', {
  id: serial('id').primaryKey(),
  sectionId: integer('section_id')
    .references(() => customSections.id, { onDelete: 'cascade' })
    .notNull(),
  titleAr: text('title_ar').notNull(),
  subtitleAr: text('subtitle_ar').notNull().default(''),
  badgeText: text('badge_text').notNull().default(''),
  priceText: text('price_text').notNull().default(''),
  imageUrl: text('image_url').notNull(),
  targetType: text('target_type').notNull().default('apps'), // 'app' | 'apps' | 'wallet' | 'contact' | 'url'
  targetValue: text('target_value'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const verifiedAppAccounts = pgTable('verified_app_accounts', {
  id: serial('id').primaryKey(),
  appId: integer('app_id')
    .references(() => apps.id, { onDelete: 'cascade' })
    .notNull(),
  targetUserId: text('target_user_id').notNull(),
  normalizedKey: text('normalized_key').notNull(),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  source: text('source').notNull().default('admin'), // 'tiktok' | 'live_api' | 'admin'
  verifiedAt: timestamp('verified_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const packages = pgTable('packages', {
  id: serial('id').primaryKey(),
  appId: integer('app_id')
    .references(() => apps.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  coinsAmount: integer('coins_amount').notNull(),
  bonusCoins: integer('bonus_coins').notNull().default(0),
  priceCents: integer('price_cents').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  isPopular: boolean('is_popular').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  appId: integer('app_id')
    .references(() => apps.id, { onDelete: 'restrict' })
    .notNull(),
  packageId: integer('package_id').references(() => packages.id, {
    onDelete: 'restrict',
  }),
  appNameSnapshot: text('app_name_snapshot').notNull(),
  packageTitleSnapshot: text('package_title_snapshot').notNull(),
  coinsAmountSnapshot: integer('coins_amount_snapshot').notNull(),
  bonusCoinsSnapshot: integer('bonus_coins_snapshot').notNull().default(0),
  priceCentsSnapshot: integer('price_cents_snapshot').notNull(),
  costCentsSnapshot: integer('cost_cents_snapshot'),
  profitCentsSnapshot: integer('profit_cents_snapshot'),
  targetUserId: text('target_user_id').notNull(),
  targetAccountName: text('target_account_name'),
  paymentMethod: text('payment_method').notNull(), // 'wallet' | 'card' | 'bank_transfer'
  receiptImageData: text('receipt_image_data'),
  customerNote: text('customer_note'),
  status: text('status').notNull().default('pending'), // 'pending' | 'processing' | 'completed' | 'rejected'
  adminNote: text('admin_note'),
  supplierProviderId: integer('supplier_provider_id').references(
    () => supplierProviders.id,
    { onDelete: 'set null' }
  ),
  supplierOrderId: text('supplier_order_id'),
  supplierStatus: text('supplier_status').notNull().default('manual'), // 'manual' | 'queued' | 'sent' | 'processing' | 'completed' | 'failed'
  supplierResponseMessage: text('supplier_response_message'),
  supplierLastSyncAt: timestamp('supplier_last_sync_at'),
  supplierAttempts: integer('supplier_attempts').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const banners = pgTable('banners', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  badge: text('badge').notNull().default('FOR YOU STORE'),
  imageUrl: text('image_url').notNull(),
  targetAppSlug: text('target_app_slug'),
  targetType: text('target_type').notNull().default('apps'), // 'apps' | 'app' | 'wallet' | 'contact' | 'section' | 'url'
  targetUrl: text('target_url'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const storeSettings = pgTable('store_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  announcementText: text('announcement_text').notNull(),
  announcementEnabled: boolean('announcement_enabled').notNull().default(true),
  entryCardTitle: text('entry_card_title').notNull(),
  entryCardSubtitle: text('entry_card_subtitle').notNull(),
  entryCardImageUrl: text('entry_card_image_url').notNull(),
  appsCardFrameUrl: text('apps_card_frame_url'),
  depositCardTitle: text('deposit_card_title').notNull().default('إيداع رصيد'),
  depositCardSubtitle: text('deposit_card_subtitle')
    .notNull()
    .default('اشحن محفظتك بسهولة وأمان'),
  depositCardImageUrl: text('deposit_card_image_url')
    .notNull()
    .default('/src/assets/images/card_deposit_showcase_1796692342429.jpg'),
  depositCardFrameUrl: text('deposit_card_frame_url'),
  activeAppFrameId: integer('active_app_frame_id'),
  framesInitialized: boolean('frames_initialized').notNull().default(false),
  whatsappEnabled: boolean('whatsapp_enabled').notNull().default(true),
  whatsappNumber1: text('whatsapp_number_1').notNull().default(''),
  whatsappNumber2: text('whatsapp_number_2').notNull().default(''),
  whatsappChannelUrl: text('whatsapp_channel_url').notNull().default(''),
  whatsappChannelLabel: text('whatsapp_channel_label')
    .notNull()
    .default('انضم لقناة الواتساب لمتابعة كل جديد'),
  bankAccountName: text('bank_account_name').notNull(),
  bankIban: text('bank_iban').notNull(),
  vodafoneCashNumber: text('vodafone_cash_number').notNull().default('01000000000'),
  instapayHandle: text('instapay_handle').notNull().default('foryou@instapay'),
  etisalatOrangeNumber: text('etisalat_orange_number').notNull().default('01100000000'),
  egpExchangeRate: integer('egp_exchange_rate').notNull().default(50),
  musicMode: text('music_mode').notNull().default('preset'), // 'none' | 'preset' | 'custom_url' | 'custom_file'
  musicPreset: text('music_preset').notNull().default('warm_piano'),
  musicUrl: text('music_url'),
  musicFileData: text('music_file_data'),
  musicFileName: text('music_file_name'),
  musicVolume: integer('music_volume').notNull().default(35),
  fallingGemsEnabled: boolean('falling_gems_enabled').notNull().default(true),
  maintenanceMode: boolean('maintenance_mode').notNull().default(false),
  maintenanceMessage: text('maintenance_message')
    .notNull()
    .default(
      'عذراً، جاري تحديث المنصة حالياً لإضافة مزايا وتحسينات جديدة. سنعود للعمل خلال دقائق.'
    ),
  betaNoticeEnabled: boolean('beta_notice_enabled').notNull().default(true),
  betaNoticeMessage: text('beta_notice_message')
    .notNull()
    .default(
      'أهلاً بكم في منصة FOR YOU STORE! المنصة حالياً في فترة تجريبية للمعاينة وليست قيد التشغيل الفعلي بعد. نسعد بتجربتكم لتسجيل الدخول وتصفح المنصة وإرسال آرائكم حول سهولة الاستخدام أو أي تعديل تقترحونه.'
    ),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const adminAuditLogs = pgTable('admin_audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  actorEmail: text('actor_email').notNull(),
  actorDisplayName: text('actor_display_name'),
  actorPlatformCode: text('actor_platform_code'),
  actorIsOwner: boolean('actor_is_owner').notNull().default(false),
  actionType: text('action_type').notNull(),
  targetType: text('target_type'),
  targetId: text('target_id'),
  summaryAr: text('summary_ar').notNull(),
  detailsJson: text('details_json'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const vipSpotlights = pgTable('vip_spotlights', {
  id: serial('id').primaryKey(),
  kind: text('kind').notNull().default('vip_customer'), // 'vip_customer' | 'featured_agency'
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  badgeText: text('badge_text').notNull().default('VIP الإمبراطور'),
  avatarUrl: text('avatar_url').notNull().default(''),
  frameStyle: text('frame_style').notNull().default('imperial_gold'), // 'imperial_gold' | 'royal_amethyst' | 'emerald_crown' | 'crimson_ruby'
  linkedUserId: integer('linked_user_id').references(() => users.id, { onDelete: 'set null' }),
  totalSpentCents: integer('total_spent_cents').notNull().default(0),
  showAmount: boolean('show_amount').notNull().default(false),
  locationText: text('location_text').notNull().default(''),
  displayDays: integer('display_days'),
  startsAt: timestamp('starts_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  orders: many(orders),
  deposits: many(walletDeposits),
  walletTransactions: many(walletTransactions),
  notifications: many(notifications),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));

export const walletDepositsRelations = relations(walletDeposits, ({ one }) => ({
  user: one(users, {
    fields: [walletDeposits.userId],
    references: [users.id],
  }),
}));

export const walletTransactionsRelations = relations(walletTransactions, ({ one }) => ({
  user: one(users, {
    fields: [walletTransactions.userId],
    references: [users.id],
  }),
}));

export const appsRelations = relations(apps, ({ many }) => ({
  packages: many(packages),
  orders: many(orders),
  verifiedAccounts: many(verifiedAppAccounts),
}));

export const customSectionsRelations = relations(customSections, ({ many }) => ({
  items: many(customSectionItems),
}));

export const customSectionItemsRelations = relations(customSectionItems, ({ one }) => ({
  section: one(customSections, {
    fields: [customSectionItems.sectionId],
    references: [customSections.id],
  }),
}));

export const verifiedAppAccountsRelations = relations(
  verifiedAppAccounts,
  ({ one }) => ({
    app: one(apps, {
      fields: [verifiedAppAccounts.appId],
      references: [apps.id],
    }),
  })
);

export const packagesRelations = relations(packages, ({ one, many }) => ({
  app: one(apps, {
    fields: [packages.appId],
    references: [apps.id],
  }),
  orders: many(orders),
}));

export const ordersRelations = relations(orders, ({ one }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  app: one(apps, {
    fields: [orders.appId],
    references: [apps.id],
  }),
  packageItem: one(packages, {
    fields: [orders.packageId],
    references: [packages.id],
  }),
}));
