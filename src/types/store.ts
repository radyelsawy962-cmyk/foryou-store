export type OrderStatus = 'pending' | 'processing' | 'completed' | 'rejected';
export type PaymentMethod = 'wallet' | 'card' | 'bank_transfer';
export type DepositMethod = string;

export interface DepositMethodItem {
  id: number;
  slug: string;
  nameAr: string;
  accountLabelAr: string;
  accountValue: string;
  instructionsAr: string;
  imageUrl: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
}
export type DepositStatus = 'pending' | 'approved' | 'rejected';
export type WalletTxType =
  | 'deposit'
  | 'order_payment'
  | 'admin_credit'
  | 'admin_debit'
  | 'refund';
export type AppCategory = 'voice' | 'live';

export interface PackageItem {
  id: number;
  appId: number;
  title: string;
  coinsAmount: number;
  bonusCoins: number;
  priceCents: number;
  isActive: boolean;
  isPopular: boolean;
  sortOrder: number;
}

export interface PublicPriceTier {
  minCoins: number;
  sellRatePriceCents: number;
  label?: string;
}

export interface ProfitTierRule {
  minCoins: number;
  marginBps: number;
  sellRatePriceCents?: number | null;
  label?: string;
}

export interface StoreApp {
  id: number;
  slug: string;
  name: string;
  nameAr: string;
  category: AppCategory;
  currencyUnit: string;
  descriptionAr: string;
  idHelperAr: string;
  imageUrl: string;
  trackStock: boolean;
  coinStock: number;
  rateCoins: number;
  ratePriceCents: number;
  minCoins: number;
  tieredPricingEnabled?: boolean;
  sellTiers?: PublicPriceTier[];
  costRatePriceCents?: number;
  profitMarginBps?: number;
  profitTiers?: ProfitTierRule[];
  verifyEndpointUrl?: string | null;
  hasVerifyApiKey?: boolean;
  supplierProviderId?: number | null;
  supplierServiceId?: string | null;
  supplierAutoEnabled?: boolean;
  isActive: boolean;
  sortOrder: number;
  packages: PackageItem[];
}

export type SupplierAdapterType = 'generic_json' | 'smm_v2' | 'form_action';
export type SupplierAuthType = 'bearer' | 'x_api_key' | 'body_key' | 'basic';
export type SupplierOrderStatus =
  | 'manual'
  | 'queued'
  | 'sent'
  | 'processing'
  | 'completed'
  | 'failed';

export interface SupplierProviderRecord {
  id: number;
  name: string;
  adapterType: SupplierAdapterType | string;
  baseUrl: string;
  authType: SupplierAuthType | string;
  hasApiKey: boolean;
  hasApiSecret: boolean;
  balanceEndpoint: string;
  orderEndpoint: string;
  statusEndpoint: string;
  extraHeadersJson: string | null;
  autoDispatchOnOrder: boolean;
  isActive: boolean;
  lastSyncAt: string | null;
  lastBalanceText: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppFrame {
  id: number;
  name: string;
  imageUrl: string;
  isTransparentCenter: boolean;
  insetShape: 'rounded' | 'circle' | string;
  insetTopPct: number;
  insetLeftPct: number;
  insetSizePct: number;
  sortOrder: number;
  createdAt: string;
}

export type CustomSectionTargetType = 'app' | 'apps' | 'wallet' | 'contact' | 'url';

export interface CustomSectionItem {
  id: number;
  sectionId: number;
  titleAr: string;
  subtitleAr: string;
  badgeText: string;
  priceText: string;
  imageUrl: string;
  targetType: CustomSectionTargetType | string;
  targetValue: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface CustomSection {
  id: number;
  titleAr: string;
  subtitleAr: string;
  imageUrl: string;
  frameImageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  items: CustomSectionItem[];
}

export interface VerifiedAppAccountRecord {
  id: number;
  appId: number;
  appName?: string | null;
  appSlug?: string | null;
  targetUserId: string;
  displayName: string;
  avatarUrl: string | null;
  source: 'tiktok' | 'live_api' | 'admin' | string;
  verifiedAt: string;
  createdAt: string;
}

export interface VerifyIdResponse {
  valid: boolean;
  profileFound?: boolean;
  normalizedId?: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  source?: string;
  accountHint?: string;
  message?: string;
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  appId: number;
  packageId: number | null;
  appNameSnapshot: string;
  packageTitleSnapshot: string;
  coinsAmountSnapshot: number;
  bonusCoinsSnapshot: number;
  priceCentsSnapshot: number;
  costCentsSnapshot?: number | null;
  profitCentsSnapshot?: number | null;
  targetUserId: string;
  targetAccountName: string | null;
  paymentMethod: PaymentMethod;
  receiptImageData: string | null;
  customerNote: string | null;
  status: OrderStatus;
  adminNote: string | null;
  supplierProviderId?: number | null;
  supplierOrderId?: string | null;
  supplierStatus?: SupplierOrderStatus | string;
  supplierResponseMessage?: string | null;
  supplierLastSyncAt?: string | null;
  supplierAttempts?: number;
  createdAt: string;
  updatedAt: string;
}

export interface WalletDepositRecord {
  id: number;
  depositNumber: string;
  userId: number;
  method: DepositMethod;
  methodNameSnapshot?: string | null;
  amountCents: number;
  localAmountText: string | null;
  senderReference: string;
  receiptImageData: string;
  customerNote: string | null;
  status: DepositStatus;
  adminNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  userPlatformCode?: string | null;
  userName?: string | null;
  userEmail?: string | null;
}

export interface WalletTransactionRecord {
  id: number;
  type: WalletTxType;
  amountCents: number;
  balanceAfterCents: number;
  descriptionAr: string;
  referenceCode: string | null;
  createdAt: string;
}

export type NotificationType =
  | 'order_new'
  | 'order_update'
  | 'deposit_new'
  | 'deposit_update'
  | 'wallet_adjust'
  | 'admin_invite'
  | 'ticket_new'
  | 'ticket_reply';

export interface NotificationRecord {
  id: number;
  userId: number;
  type: NotificationType;
  title: string;
  body: string;
  linkPath: string | null;
  isRead: boolean;
  createdAt: string;
}

export type SupportTicketStatus = 'open' | 'replied' | 'closed';

export interface SupportTicketRecord {
  id: number;
  ticketNumber: string;
  userId: number | null;
  senderName: string;
  senderContact: string;
  subject: string;
  orderNumber: string | null;
  message: string;
  status: SupportTicketStatus;
  adminReply: string | null;
  repliedAt: string | null;
  createdAt: string;
  userPlatformCode?: string | null;
  userEmail?: string | null;
}

export type BannerTargetType = 'apps' | 'app' | 'wallet' | 'contact' | 'section' | 'url';

export interface StoreBanner {
  id: number;
  title: string;
  subtitle: string;
  badge: string;
  imageUrl: string;
  targetAppSlug: string | null;
  targetType?: BannerTargetType | string;
  targetUrl?: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
}

export type MusicMode = 'none' | 'preset' | 'custom_url' | 'custom_file';
export type MusicPreset = 'warm_piano' | 'luxury_lounge' | 'gentle_harp';

export interface StoreSettings {
  id: number;
  key: string;
  announcementText: string;
  announcementEnabled: boolean;
  entryCardTitle: string;
  entryCardSubtitle: string;
  entryCardImageUrl: string;
  appsCardFrameUrl?: string | null;
  depositCardTitle?: string;
  depositCardSubtitle?: string;
  depositCardImageUrl?: string;
  depositCardFrameUrl?: string | null;
  activeAppFrameId?: number | null;
  whatsappEnabled?: boolean;
  whatsappNumber1?: string;
  whatsappNumber2?: string;
  whatsappChannelUrl?: string;
  whatsappChannelLabel?: string;
  bankAccountName?: string;
  bankIban?: string;
  vodafoneCashNumber: string;
  instapayHandle: string;
  etisalatOrangeNumber: string;
  egpExchangeRate: number;
  musicMode: MusicMode;
  musicPreset: MusicPreset;
  musicUrl: string | null;
  musicFileName: string | null;
  hasCustomMusicFile: boolean;
  musicVolume: number;
  fallingGemsEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  betaNoticeEnabled?: boolean;
  betaNoticeMessage?: string;
  updatedAt: string;
}

export type BanDuration = '1d' | '1w' | '2w' | '1m' | '3m' | 'permanent' | 'unban';

export interface AdminInvitationRecord {
  id: number;
  message: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  createdAt: string;
  respondedAt?: string | null;
  inviterName?: string | null;
  inviterPlatformCode?: string | null;
  targetUserId?: number;
  targetPlatformCode?: string | null;
  targetName?: string | null;
  targetEmail?: string | null;
}

export interface AdminTeamMember {
  id: number;
  platformCode: string | null;
  email: string;
  displayName: string | null;
  createdAt: string;
}

export interface AdminTeamSummary {
  maxAdmins: number;
  currentUserIsOwner: boolean;
  admins: AdminTeamMember[];
  invitations: AdminInvitationRecord[];
}

export interface ProfitPeriodSummary {
  ordersCount: number;
  costedOrdersCount: number;
  revenueCents: number;
  costCents: number;
  profitCents: number;
  marginBps: number;
}

export interface AppProfitBreakdown {
  appId: number;
  appName: string;
  appNameAr: string;
  imageUrl: string;
  currencyUnit: string;
  completedOrdersCount: number;
  costedOrdersCount: number;
  coinsSold: number;
  revenueCents: number;
  costCents: number;
  profitCents: number;
  marginBps: number;
}

export interface DailyProfitRow {
  dateKey: string;
  labelAr: string;
  ordersCount: number;
  revenueCents: number;
  costCents: number;
  profitCents: number;
}

export interface AdminProfitReport {
  timezoneLabel: string;
  today: ProfitPeriodSummary;
  month: ProfitPeriodSummary;
  allTime: ProfitPeriodSummary;
  pendingPipeline: ProfitPeriodSummary;
  uncostedCompletedCount: number;
  unconfiguredAppsCount: number;
  byApp: AppProfitBreakdown[];
  dailySeries: DailyProfitRow[];
}

export interface AdminStats {
  totalSalesCents: number;
  todaySalesCents: number;
  monthSalesCents: number;
  todayOrdersCount: number;
  monthOrdersCount: number;
  pendingOrdersCount: number;
  pendingDepositsCount: number;
  openTicketsCount?: number;
  totalOrdersCount: number;
  registeredUsersCount: number;
}

export interface AdminCustomerSummary {
  id: number;
  platformCode: string | null;
  email: string;
  displayName: string | null;
  role: string;
  walletBalanceCents: number;
  hasPassword?: boolean;
  isOwner: boolean;
  isBanned: boolean;
  bannedUntil: string | null;
  banReason: string | null;
  createdAt: string;
  ordersCount: number;
}

export interface UserProfile {
  id: number;
  uid: string;
  platformCode: string | null;
  email: string;
  displayName: string | null;
  role: 'admin' | 'customer';
  walletBalanceCents: number;
  hasPassword?: boolean;
  isOwner: boolean;
  isBanned: boolean;
  bannedUntil: string | null;
  banReason: string | null;
  pendingInvitations?: AdminInvitationRecord[];
}

export type VipSpotlightKind = 'vip_customer' | 'featured_agency';
export type ImperialFrameStyle =
  | 'imperial_gold'
  | 'royal_amethyst'
  | 'emerald_crown'
  | 'crimson_ruby';

export interface VipSpotlightItem {
  id: number;
  kind: VipSpotlightKind | string;
  title: string;
  subtitle: string;
  badgeText: string;
  avatarUrl: string;
  frameStyle: ImperialFrameStyle | string;
  linkedUserId?: number | null;
  totalSpentCents: number;
  showAmount: boolean;
  locationText: string;
  displayDays: number | null;
  startsAt: string;
  expiresAt: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface VipCandidateCustomer {
  userId: number;
  platformCode: string | null;
  displayName: string | null;
  email: string;
  completedSpentCents: number;
  completedOrdersCount: number;
  alreadyFeatured: boolean;
}

export interface AdminAuditLogRecord {
  id: number;
  actorUserId: number | null;
  actorEmail: string;
  actorDisplayName: string | null;
  actorPlatformCode: string | null;
  actorIsOwner: boolean;
  actionType: string;
  targetType: string | null;
  targetId: string | null;
  summaryAr: string;
  detailsJson: string | null;
  createdAt: string;
}
