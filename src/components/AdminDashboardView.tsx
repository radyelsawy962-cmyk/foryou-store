import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  BellRing,
  Check,
  Coins,
  Copy,
  Crown,
  Download,
  Edit3,
  Eye,
  FlaskConical,
  History,
  ImagePlus,
  KeyRound,
  ListOrdered,
  Loader2,
  Lock,
  LogIn,
  MessageSquareText,
  Music,
  Plus,
  Power,
  RefreshCw,
  Save,
  Send,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Star,
  Trash2,
  TrendingUp,
  Unlock,
  Upload,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  AdminAuditLogRecord,
  AdminCustomerSummary,
  AdminProfitReport,
  AdminStats,
  AdminTeamSummary,
  AppFrame,
  BanDuration,
  BannerTargetType,
  CustomSection,
  DepositMethodItem,
  MusicMode,
  MusicPreset,
  OrderRecord,
  OrderStatus,
  PackageItem,
  StoreApp,
  StoreBanner,
  StoreSettings,
  SupplierProviderRecord,
  SupportTicketRecord,
  VerifiedAppAccountRecord,
  VipCandidateCustomer,
  VipSpotlightItem,
  WalletDepositRecord,
} from '../types/store';
import {
  DEPOSIT_METHOD_LABELS,
  DEPOSIT_STATUS_META,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  calculateCustomCoinsPriceCents,
  formatDateTimeAr,
  formatNumber,
  formatPriceUsd,
} from '../utils/format';
import { playAdminAlertChime, unlockAdminAudio } from '../utils/adminAlertSound';
import { ambientMusic, readAudioFileAsDataUrl } from '../utils/backgroundMusic';
import {
  type ImageUploadPreset,
  readAndOptimizeImageFile,
} from '../utils/imageUpload';
import { AppArtwork } from './AppArtwork';
import { AdminAuditLogPanel } from './AdminAuditLogPanel';
import { AdminFramesSectionsPanel } from './AdminFramesSectionsPanel';
import { AdminProfitsPanel } from './AdminProfitsPanel';
import { AdminSupplierPanel } from './AdminSupplierPanel';
import { AdminVipSpotlightPanel } from './AdminVipSpotlightPanel';

export type AdminTab =
  | 'orders'
  | 'profits'
  | 'deposits'
  | 'catalog'
  | 'supplier'
  | 'appearance'
  | 'music'
  | 'customers'
  | 'support'
  | 'vip'
  | 'audit'
  | 'team';

interface AdminDashboardViewProps {
  initialTab?: AdminTab;
  onCatalogUpdated: () => void;
}

const BAN_DURATION_OPTIONS: { value: Exclude<BanDuration, 'unban'>; label: string }[] = [
  { value: '1d', label: 'يوم واحد (24 ساعة)' },
  { value: '1w', label: 'أسبوع واحد (7 أيام)' },
  { value: '2w', label: 'أسبوعين (14 يوماً)' },
  { value: '1m', label: 'شهر واحد (30 يوماً)' },
  { value: '3m', label: '3 أشهر (90 يوماً)' },
  { value: 'permanent', label: 'حظر دائم' },
];

export function AdminDashboardView({ initialTab, onCatalogUpdated }: AdminDashboardViewProps) {
  const {
    firebaseUser,
    profile,
    loading: authLoading,
    openAuthModal,
    getToken,
    refreshProfile,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab || 'orders');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [profitReport, setProfitReport] = useState<AdminProfitReport | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [deposits, setDeposits] = useState<WalletDepositRecord[]>([]);
  const [depositMethods, setDepositMethods] = useState<DepositMethodItem[]>([]);
  const [apps, setApps] = useState<StoreApp[]>([]);
  const [banners, setBanners] = useState<StoreBanner[]>([]);
  const [appFrames, setAppFrames] = useState<AppFrame[]>([]);
  const [customSections, setCustomSections] = useState<CustomSection[]>([]);
  const [supplierProviders, setSupplierProviders] = useState<SupplierProviderRecord[]>([]);
  const [dispatchingOrderId, setDispatchingOrderId] = useState<number | null>(null);
  const [overviewSettings, setOverviewSettings] = useState<StoreSettings | null>(null);
  const [reorderingAppBusy, setReorderingAppBusy] = useState(false);
  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketRecord[]>([]);
  const [verifiedAccounts, setVerifiedAccounts] = useState<VerifiedAppAccountRecord[]>([]);
  const [ticketFilter, setTicketFilter] = useState<'all' | 'open' | 'replied' | 'closed'>('all');
  const [ticketReplyDrafts, setTicketReplyDrafts] = useState<Record<number, string>>({});
  const [replyingTicketId, setReplyingTicketId] = useState<number | null>(null);
  const [adminTeam, setAdminTeam] = useState<AdminTeamSummary | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [vipSpotlights, setVipSpotlights] = useState<VipSpotlightItem[]>([]);
  const [vipCandidates, setVipCandidates] = useState<VipCandidateCustomer[]>([]);
  const [soundAlertsEnabled, setSoundAlertsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('fy_admin_sound_alert');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const soundAlertsEnabledRef = useRef<boolean>(soundAlertsEnabled);
  useEffect(() => {
    soundAlertsEnabledRef.current = soundAlertsEnabled;
  }, [soundAlertsEnabled]);
  const [liveAlertBanner, setLiveAlertBanner] = useState<{
    type: 'order' | 'deposit';
    text: string;
  } | null>(null);
  const prevMaxOrderIdRef = useRef<number | null>(null);
  const prevMaxDepositIdRef = useRef<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (
      profile &&
      !profile.isOwner &&
      (activeTab === 'profits' || activeTab === 'vip' || activeTab === 'audit')
    ) {
      setActiveTab('orders');
    }
  }, [profile, activeTab]);

  // Deposits & Wallet Management state
  const [depositStatusFilter, setDepositStatusFilter] = useState<
    'all' | 'pending' | 'approved' | 'rejected'
  >('all');
  const [depositNotesDraft, setDepositNotesDraft] = useState<Record<number, string>>({});
  const [reviewingDepositId, setReviewingDepositId] = useState<number | null>(null);
  const [manualWalletCode, setManualWalletCode] = useState('');
  const [manualWalletAction, setManualWalletAction] = useState<'credit' | 'debit'>('credit');
  const [manualWalletAmountDollars, setManualWalletAmountDollars] = useState('');
  const [manualWalletReason, setManualWalletReason] = useState('');
  const [manualWalletBusy, setManualWalletBusy] = useState(false);
  const [savingDepositSettings, setSavingDepositSettings] = useState(false);

  // Deposit Methods CRUD state
  const [showAddDepositMethod, setShowAddDepositMethod] = useState(false);
  const [newMethodNameAr, setNewMethodNameAr] = useState('');
  const [newMethodAccountLabelAr, setNewMethodAccountLabelAr] = useState('');
  const [newMethodAccountValue, setNewMethodAccountValue] = useState('');
  const [newMethodInstructionsAr, setNewMethodInstructionsAr] = useState('');
  const [newMethodImageUrl, setNewMethodImageUrl] = useState('icon:smartphone');
  const [newMethodSortOrder, setNewMethodSortOrder] = useState('10');
  const [savingDepositMethod, setSavingDepositMethod] = useState(false);
  const [editingMethodId, setEditingMethodId] = useState<number | null>(null);
  const [methodDraft, setMethodDraft] = useState<{
    nameAr: string;
    accountLabelAr: string;
    accountValue: string;
    instructionsAr: string;
    imageUrl: string;
    sortOrder: string;
  } | null>(null);

  // App Coin Vault / Stock Management state
  const [stockAmountDrafts, setStockAmountDrafts] = useState<Record<number, string>>({});
  const [stockBusyAppId, setStockBusyAppId] = useState<number | null>(null);
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [savingBetaNotice, setSavingBetaNotice] = useState(false);

  // Users & Ban Management state
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userBanFilter, setUserBanFilter] = useState<'all' | 'active' | 'banned'>('all');
  const [banTargetIdInput, setBanTargetIdInput] = useState('');
  const [banDurationSelect, setBanDurationSelect] =
    useState<Exclude<BanDuration, 'unban'>>('1d');
  const [banReasonInput, setBanReasonInput] = useState('');
  const [banningBusy, setBanningBusy] = useState(false);
  const [banModalUser, setBanModalUser] = useState<AdminCustomerSummary | null>(null);
  const [modalBanDuration, setModalBanDuration] =
    useState<Exclude<BanDuration, 'unban'>>('1w');
  const [modalBanReason, setModalBanReason] = useState('');
  const [copiedUserCode, setCopiedUserCode] = useState<string | null>(null);
  const [resetPwModalUser, setResetPwModalUser] =
    useState<AdminCustomerSummary | null>(null);
  const [resetPwCustomInput, setResetPwCustomInput] = useState('');
  const [resetPwBusy, setResetPwBusy] = useState(false);
  const [issuedTempPwResult, setIssuedTempPwResult] = useState<{
    email: string;
    platformCode: string | null;
    temporaryPassword: string;
  } | null>(null);
  const [copiedTempPw, setCopiedTempPw] = useState(false);
  const [uploadingImageKey, setUploadingImageKey] = useState<string | null>(null);
  const [appImageDirty, setAppImageDirty] = useState(false);

  // Admin Team Invitation state (up to 10)
  const [invitePlatformCode, setInvitePlatformCode] = useState('');
  const [inviteMessage, setInviteMessage] = useState(
    'يريد مالك المنصة إضافتك كمدير لإدارة المنصة معه.'
  );
  const [invitingBusy, setInvitingBusy] = useState(false);
  const [teamActionBusyId, setTeamActionBusyId] = useState<number | null>(null);

  // Orders filter & notes
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);
  const [orderNotesDraft, setOrderNotesDraft] = useState<Record<number, string>>({});
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);

  // Add New App Form
  const [showAddAppForm, setShowAddAppForm] = useState(false);
  const [newAppName, setNewAppName] = useState('');
  const [newAppNameAr, setNewAppNameAr] = useState('');
  const [newAppCategory, setNewAppCategory] = useState<'voice' | 'live'>('live');
  const [newAppCurrency, setNewAppCurrency] = useState('كوينز');
  const [newAppDesc, setNewAppDesc] = useState('');
  const [newAppIdHelper, setNewAppIdHelper] = useState('');
  const [newAppImageUrl, setNewAppImageUrl] = useState('');
  const [newAppRateCoins, setNewAppRateCoins] = useState('10000');
  const [newAppRatePriceDollars, setNewAppRatePriceDollars] = useState('10.00');
  const [newAppMinCoins, setNewAppMinCoins] = useState('100');
  const [savingNewApp, setSavingNewApp] = useState(false);

  // Per-app coin-to-price rate drafts
  const [rateDrafts, setRateDrafts] = useState<
    Record<number, { rateCoins: string; ratePriceDollars: string; minCoins: string }>
  >({});
  const [savingRateAppId, setSavingRateAppId] = useState<number | null>(null);

  // Edit Existing App Form
  const [editingAppId, setEditingAppId] = useState<number | null>(null);
  const [appDraft, setAppDraft] = useState<{
    name: string;
    nameAr: string;
    category: 'voice' | 'live';
    currencyUnit: string;
    descriptionAr: string;
    idHelperAr: string;
    imageUrl: string;
    rateCoins: string;
    ratePriceDollars: string;
    minCoins: string;
    verifyEndpointUrl: string;
    verifyApiKey: string;
    hasVerifyApiKey: boolean;
    clearVerifyApiKey: boolean;
    sortOrder: string;
  } | null>(null);
  const [savingAppId, setSavingAppId] = useState<number | null>(null);

  // Verified Accounts Directory (ID + Name + Avatar)
  const [vaAppId, setVaAppId] = useState<string>('');
  const [vaTargetUserId, setVaTargetUserId] = useState('');
  const [vaDisplayName, setVaDisplayName] = useState('');
  const [vaAvatarUrl, setVaAvatarUrl] = useState('');
  const [vaSaving, setVaSaving] = useState(false);
  const [vaDeletingId, setVaDeletingId] = useState<number | null>(null);

  // Package editing drafts
  const [pkgDrafts, setPkgDrafts] = useState<
    Record<number, { title: string; priceDollars: string; bonusCoins: string }>
  >({});
  const [savingPkgId, setSavingPkgId] = useState<number | null>(null);

  // Add package per app
  const [addingPkgForAppId, setAddingPkgForAppId] = useState<number | null>(null);
  const [newPkgTitle, setNewPkgTitle] = useState('');
  const [newPkgCoins, setNewPkgCoins] = useState('');
  const [newPkgBonus, setNewPkgBonus] = useState('0');
  const [newPkgPriceDollars, setNewPkgPriceDollars] = useState('');
  const [newPkgPopular, setNewPkgPopular] = useState(false);

  // Banners Management
  const [showAddBannerForm, setShowAddBannerForm] = useState(false);
  const [newBannerTitle, setNewBannerTitle] = useState('');
  const [newBannerSubtitle, setNewBannerSubtitle] = useState('');
  const [newBannerBadge, setNewBannerBadge] = useState('عرض خاص');
  const [newBannerTargetType, setNewBannerTargetType] = useState<BannerTargetType>('apps');
  const [newBannerTargetSlug, setNewBannerTargetSlug] = useState('');
  const [newBannerTargetUrl, setNewBannerTargetUrl] = useState('');
  const [newBannerImageUrl, setNewBannerImageUrl] = useState('');
  const [savingBanner, setSavingBanner] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState<number | null>(null);
  const [bannerDraft, setBannerDraft] = useState<{
    title: string;
    subtitle: string;
    badge: string;
    targetType: BannerTargetType;
    targetAppSlug: string;
    targetUrl: string;
    imageUrl: string;
    sortOrder: string;
  } | null>(null);

  // Storefront Settings Form
  const [settingsDraft, setSettingsDraft] = useState<{
    announcementText: string;
    announcementEnabled: boolean;
    entryCardTitle: string;
    entryCardSubtitle: string;
    entryCardImageUrl: string;
    bankAccountName: string;
    bankIban: string;
    vodafoneCashNumber: string;
    instapayHandle: string;
    etisalatOrangeNumber: string;
    egpExchangeRate: string;
    musicMode: MusicMode;
    musicPreset: MusicPreset;
    musicUrl: string;
    musicFileName: string;
    hasCustomMusicFile: boolean;
    musicVolume: number;
    fallingGemsEnabled: boolean;
    maintenanceMode: boolean;
    maintenanceMessage: string;
    betaNoticeEnabled: boolean;
    betaNoticeMessage: string;
  }>({
    announcementText: '',
    announcementEnabled: true,
    entryCardTitle: 'شحن تطبيقات',
    entryCardSubtitle: 'الدردشة الصوتية والبث المباشر',
    entryCardImageUrl: '',
    bankAccountName: '',
    bankIban: '',
    vodafoneCashNumber: '',
    instapayHandle: '',
    etisalatOrangeNumber: '',
    egpExchangeRate: '50',
    musicMode: 'preset',
    musicPreset: 'warm_piano',
    musicUrl: '',
    musicFileName: '',
    hasCustomMusicFile: false,
    musicVolume: 35,
    fallingGemsEnabled: true,
    maintenanceMode: false,
    maintenanceMessage:
      'عذراً، جاري تحديث المنصة حالياً لإضافة مزايا وتحسينات جديدة. سنعود للعمل خلال دقائق.',
    betaNoticeEnabled: true,
    betaNoticeMessage:
      'أهلاً بكم في منصة FOR YOU STORE! المنصة حالياً في فترة تجريبية للمعاينة وليست قيد التشغيل الفعلي بعد. نسعد بتجربتكم لتسجيل الدخول وتصفح المنصة وإرسال آرائكم حول سهولة الاستخدام أو أي تعديل تقترحونه.',
  });
  const [pendingMusicFileData, setPendingMusicFileData] = useState<string | null>(null);
  const [musicNotice, setMusicNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const notify = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const fetchOverview = async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        if (!silent) {
          setError(data.error || 'تعذر تحميل لوحة الإدارة.');
        }
        return;
      }

      const incomingOrders = (data.orders ?? []) as OrderRecord[];
      const incomingDeposits = (data.deposits ?? []) as WalletDepositRecord[];
      const maxOrderId = incomingOrders.reduce(
        (max, o) => (o.id > max ? o.id : max),
        0
      );
      const maxDepositId = incomingDeposits.reduce(
        (max, d) => (d.id > max ? d.id : max),
        0
      );

      const hasNewPendingOrder =
        prevMaxOrderIdRef.current !== null &&
        incomingOrders.some(
          (o) =>
            o.id > prevMaxOrderIdRef.current! &&
            (o.status === 'pending' || o.status === 'processing')
        );
      const hasNewPendingDeposit =
        prevMaxDepositIdRef.current !== null &&
        incomingDeposits.some(
          (d) => d.id > prevMaxDepositIdRef.current! && d.status === 'pending'
        );

      prevMaxOrderIdRef.current = maxOrderId;
      prevMaxDepositIdRef.current = maxDepositId;

      if (hasNewPendingOrder) {
        if (soundAlertsEnabledRef.current) {
          void playAdminAlertChime('order');
        }
        setLiveAlertBanner({
          type: 'order',
          text: 'وصل طلب شحن جديد بانتظار المراجعة الآن!',
        });
      } else if (hasNewPendingDeposit) {
        if (soundAlertsEnabledRef.current) {
          void playAdminAlertChime('deposit');
        }
        setLiveAlertBanner({
          type: 'deposit',
          text: 'وصل طلب إيداع رصيد جديد للمراجعة الآن!',
        });
      }

      setStats(data.stats);
      setProfitReport(data.profitReport ?? null);
      setOrders(incomingOrders);
      setDeposits(incomingDeposits);
      setDepositMethods(data.depositMethods ?? []);
      setApps(data.apps ?? []);
      setBanners(data.banners ?? []);
      setAppFrames(data.appFrames ?? []);
      setCustomSections(data.customSections ?? []);
      setSupplierProviders(data.supplierProviders ?? []);
      setOverviewSettings(data.settings ?? null);
      setCustomers(data.customers ?? []);
      setSupportTickets(data.supportTickets ?? []);
      setVerifiedAccounts(data.verifiedAccounts ?? []);
      if (!vaAppId && Array.isArray(data.apps) && data.apps.length > 0) {
        setVaAppId(String(data.apps[0].id));
      }
      setAdminTeam(data.adminTeam ?? null);
      setAuditLogs(data.auditLogs ?? []);
      setVipSpotlights(data.vipSpotlights ?? []);
      setVipCandidates(data.vipCandidates ?? []);

      const ticketDrafts: Record<number, string> = {};
      for (const t of (data.supportTickets ?? []) as SupportTicketRecord[]) {
        ticketDrafts[t.id] = t.adminReply ?? '';
      }
      setTicketReplyDrafts(ticketDrafts);

      const notes: Record<number, string> = {};
      for (const ord of (data.orders ?? []) as OrderRecord[]) {
        notes[ord.id] = ord.adminNote ?? '';
      }
      setOrderNotesDraft(notes);

      const depNotes: Record<number, string> = {};
      for (const dep of (data.deposits ?? []) as WalletDepositRecord[]) {
        depNotes[dep.id] = dep.adminNote ?? '';
      }
      setDepositNotesDraft(depNotes);

      const drafts: Record<
        number,
        { title: string; priceDollars: string; bonusCoins: string }
      > = {};
      const nextRates: Record<
        number,
        { rateCoins: string; ratePriceDollars: string; minCoins: string }
      > = {};
      for (const app of (data.apps ?? []) as StoreApp[]) {
        nextRates[app.id] = {
          rateCoins: String(app.rateCoins ?? 1000),
          ratePriceDollars: ((app.ratePriceCents ?? 100) / 100).toFixed(2),
          minCoins: String(app.minCoins ?? 100),
        };
        for (const p of app.packages) {
          drafts[p.id] = {
            title: p.title,
            priceDollars: (p.priceCents / 100).toFixed(2),
            bonusCoins: String(p.bonusCoins),
          };
        }
      }
      setRateDrafts(nextRates);
      setPkgDrafts(drafts);

      if (data.settings) {
        const s = data.settings as StoreSettings;
        setSettingsDraft({
          announcementText: s.announcementText,
          announcementEnabled: s.announcementEnabled,
          entryCardTitle: s.entryCardTitle,
          entryCardSubtitle: s.entryCardSubtitle,
          entryCardImageUrl: s.entryCardImageUrl,
          bankAccountName: s.bankAccountName ?? '',
          bankIban: s.bankIban ?? '',
          vodafoneCashNumber: s.vodafoneCashNumber ?? '',
          instapayHandle: s.instapayHandle ?? '',
          etisalatOrangeNumber: s.etisalatOrangeNumber ?? '',
          egpExchangeRate: String(s.egpExchangeRate ?? 50),
          musicMode: s.musicMode ?? 'preset',
          musicPreset: s.musicPreset ?? 'warm_piano',
          musicUrl: s.musicUrl ?? '',
          musicFileName: s.musicFileName ?? '',
          hasCustomMusicFile: Boolean(s.hasCustomMusicFile),
          musicVolume: typeof s.musicVolume === 'number' ? s.musicVolume : 35,
          fallingGemsEnabled:
            typeof s.fallingGemsEnabled === 'boolean' ? s.fallingGemsEnabled : true,
          maintenanceMode: Boolean(s.maintenanceMode),
          maintenanceMessage:
            s.maintenanceMessage ||
            'عذراً، جاري تحديث المنصة حالياً لإضافة مزايا وتحسينات جديدة. سنعود للعمل خلال دقائق.',
          betaNoticeEnabled:
            typeof s.betaNoticeEnabled === 'boolean' ? s.betaNoticeEnabled : true,
          betaNoticeMessage:
            s.betaNoticeMessage ||
            'أهلاً بكم في منصة FOR YOU STORE! المنصة حالياً في فترة تجريبية للمعاينة وليست قيد التشغيل الفعلي بعد. نسعد بتجربتكم لتسجيل الدخول وتصفح المنصة وإرسال آرائكم حول سهولة الاستخدام أو أي تعديل تقترحونه.',
        });
        setPendingMusicFileData(null);
      }
    } catch {
      if (!silent) {
        setError('حدث خطأ أثناء الاتصال بالخادم.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (firebaseUser && profile?.role === 'admin') {
      void fetchOverview(false);
    }
  }, [firebaseUser, profile?.role, profile?.isOwner]);

  useEffect(() => {
    if (!firebaseUser || profile?.role !== 'admin') return;
    const handleUnlock = () => {
      void unlockAdminAudio();
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchOverview(true);
      }
    }, 20_000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchOverview(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [firebaseUser, profile?.role]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
      const matchesQ =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.targetUserId.toLowerCase().includes(q) ||
        o.appNameSnapshot.toLowerCase().includes(q);
      return matchesStatus && matchesQ;
    });
  }, [orders, statusFilter, searchQuery]);

  const filteredCustomers = useMemo(() => {
    const q = userSearchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      const matchesFilter =
        userBanFilter === 'all' ||
        (userBanFilter === 'banned' && c.isBanned) ||
        (userBanFilter === 'active' && !c.isBanned);
      const matchesQ =
        !q ||
        (c.platformCode || '').toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.displayName || '').toLowerCase().includes(q);
      return matchesFilter && matchesQ;
    });
  }, [customers, userSearchQuery, userBanFilter]);

  const filteredTickets = useMemo(() => {
    return supportTickets.filter((t) => ticketFilter === 'all' || t.status === ticketFilter);
  }, [supportTickets, ticketFilter]);

  const handleReplySupportTicket = async (ticketId: number, status: 'replied' | 'closed') => {
    const replyText = (ticketReplyDrafts[ticketId] ?? '').trim();
    if (status === 'replied' && !replyText) {
      setError('يرجى كتابة نص الرد أولاً قبل إرساله للعميل.');
      return;
    }

    setReplyingTicketId(ticketId);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/support/${ticketId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status,
          adminReply: replyText || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر حفظ الرد على الشكوى.');
        return;
      }
      await fetchOverview();
      notify(
        status === 'replied'
          ? 'تم إرسال الرد وإشعار العميل فوراً.'
          : 'تم إغلاق الشكوى بنجاح.'
      );
    } catch {
      setError('حدث خطأ أثناء الاتصال بالخادم.');
    } finally {
      setReplyingTicketId(null);
    }
  };

  const handleDispatchOrderToSupplier = async (orderId: number) => {
    setDispatchingOrderId(orderId);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/orders/${orderId}/dispatch`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر إرسال الطلب للموزع.');
        await fetchOverview();
        return;
      }
      await fetchOverview();
      notify('تم إرسال الطلب إلى الموزع المعتمد بنجاح.');
    } catch {
      setError('حدث خطأ أثناء الاتصال بالموزع.');
    } finally {
      setDispatchingOrderId(null);
    }
  };

  const handleSyncOrderSupplier = async (orderId: number) => {
    setDispatchingOrderId(orderId);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/orders/${orderId}/sync-supplier`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر تحديث حالة الطلب من الموزع.');
        return;
      }
      await fetchOverview();
      notify('تم تحديث حالة الطلب من الموزع بنجاح.');
    } catch {
      setError('حدث خطأ أثناء مزامنة حالة الطلب.');
    } finally {
      setDispatchingOrderId(null);
    }
  };

  const handleCopyCode = (code: string) => {
    void navigator.clipboard.writeText(code);
    setCopiedUserCode(code);
    setTimeout(() => setCopiedUserCode(null), 1800);
  };

  const handleApplyBan = async (payload: {
    targetUserId?: number;
    platformCode?: string;
    duration: BanDuration;
    reason?: string;
  }) => {
    setBanningBusy(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/users/ban', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر تنفيذ إجراء الحظر.');
        return;
      }
      setBanTargetIdInput('');
      setBanReasonInput('');
      setBanModalUser(null);
      setModalBanReason('');
      await fetchOverview();
      notify(
        payload.duration === 'unban'
          ? 'تم فك الحظر عن المستخدم بنجاح.'
          : 'تم تطبيق الحظر على المستخدم بنجاح.'
      );
    } finally {
      setBanningBusy(false);
    }
  };

  const handleAdminResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwModalUser) return;
    const trimmed = resetPwCustomInput.trim();
    if (trimmed.length > 0 && trimmed.length < 6) {
      setError('كلمة المرور المؤقتة يجب أن تكون 6 أحرف على الأقل.');
      return;
    }

    setResetPwBusy(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/users/${resetPwModalUser.id}/password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...(trimmed ? { newPassword: trimmed } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر تعيين كلمة مرور مؤقتة للعميل.');
        return;
      }
      setIssuedTempPwResult({
        email: resetPwModalUser.email,
        platformCode: resetPwModalUser.platformCode,
        temporaryPassword: data.temporaryPassword,
      });
      setCopiedTempPw(false);
      setResetPwCustomInput('');
      await fetchOverview();
      notify('تم إصدار كلمة مرور مؤقتة مشفّرة للعميل بنجاح.');
    } catch {
      setError('تعذر الاتصال بالخادم أثناء تعيين كلمة المرور.');
    } finally {
      setResetPwBusy(false);
    }
  };

  const handleSendAdminInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invitePlatformCode.trim()) return;
    setInvitingBusy(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/team/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          platformCode: invitePlatformCode.trim(),
          message: inviteMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر إرسال دعوة الإدارة.');
        return;
      }
      setInvitePlatformCode('');
      await fetchOverview();
      notify('تم إرسال رسالة دعوة الإدارة إلى حساب المستخدم بالمنصة.');
    } finally {
      setInvitingBusy(false);
    }
  };

  const handleCancelInvitation = async (invitationId: number) => {
    setTeamActionBusyId(invitationId);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/team/invitations/${invitationId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر إلغاء الدعوة.');
        return;
      }
      await fetchOverview();
      notify('تم إلغاء الدعوة الإدارية.');
    } finally {
      setTeamActionBusyId(null);
    }
  };

  const handleRemoveAdminMember = async (memberId: number) => {
    setTeamActionBusyId(memberId);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/team/members/${memberId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر سحب صلاحية الإدارة.');
        return;
      }
      await fetchOverview();
      notify('تم سحب صلاحية الإدارة وإعادة الحساب إلى عميل.');
    } finally {
      setTeamActionBusyId(null);
    }
  };

  const filteredDeposits = useMemo(() => {
    if (depositStatusFilter === 'all') return deposits;
    return deposits.filter((d) => d.status === depositStatusFilter);
  }, [deposits, depositStatusFilter]);

  const handleReviewDeposit = async (depositId: number, action: 'approve' | 'reject') => {
    setReviewingDepositId(depositId);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/deposits/${depositId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,
          adminNote: depositNotesDraft[depositId] ?? '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر مراجعة طلب الإيداع.');
        return;
      }
      await Promise.all([fetchOverview(), refreshProfile()]);
      notify(
        action === 'approve'
          ? 'تمت الموافقة على الإيداع وإضافة الرصيد لمحفظة العميل بنجاح.'
          : 'تم رفض طلب الإيداع.'
      );
    } finally {
      setReviewingDepositId(null);
    }
  };

  const handleManualWalletAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const amountDollars = Number(manualWalletAmountDollars);
    if (!manualWalletCode.trim() || !Number.isFinite(amountDollars) || amountDollars <= 0) {
      setError('أدخل ID المستخدم ومبلغاً صحيحاً بالدولار أكبر من صفر.');
      return;
    }
    const amountCents = Math.round(amountDollars * 100);
    setManualWalletBusy(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/users/wallet', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          platformCode: manualWalletCode.trim(),
          action: manualWalletAction,
          amountCents,
          reason: manualWalletReason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر تعديل رصيد المحفظة.');
        return;
      }
      setManualWalletCode('');
      setManualWalletAmountDollars('');
      setManualWalletReason('');
      await Promise.all([fetchOverview(), refreshProfile()]);
      notify(
        manualWalletAction === 'credit'
          ? 'تمت إضافة الرصيد إلى محفظة المستخدم بنجاح.'
          : 'تم خصم الرصيد من محفظة المستخدم بنجاح.'
      );
    } finally {
      setManualWalletBusy(false);
    }
  };

  const handleSaveDepositSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDepositSettings(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const parsedRate = Math.max(1, Math.round(Number(settingsDraft.egpExchangeRate) || 50));
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          egpExchangeRate: parsedRate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر حفظ إعدادات سعر الصرف.');
        return;
      }
      await fetchOverview();
      onCatalogUpdated();
      notify('تم حفظ سعر الصرف بنجاح.');
    } finally {
      setSavingDepositSettings(false);
    }
  };

  const handleToggleMaintenanceMode = async (nextLocked: boolean) => {
    setSavingMaintenance(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        setError('انتهت جلسة الدخول. يرجى تحديث الصفحة والمحاولة مرة أخرى.');
        return;
      }
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          maintenanceMode: nextLocked,
          maintenanceMessage: settingsDraft.maintenanceMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر تغيير وضع الصيانة.');
        return;
      }
      await fetchOverview();
      onCatalogUpdated();
      notify(
        nextLocked
          ? 'تم قفل المنصة للزوار — يمكنك الآن الضغط على «معاينة شاشة القفل كزائر» بالأعلى للتأكد.'
          : 'تم فتح المنصة بنجاح وعادت متاحة لجميع العملاء!'
      );
    } catch {
      setError('تعذر الاتصال بالخادم لتغيير وضع الصيانة.');
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleSaveMaintenanceMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMaintenance(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        setError('انتهت جلسة الدخول. يرجى تحديث الصفحة والمحاولة مرة أخرى.');
        return;
      }
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          maintenanceMessage: settingsDraft.maintenanceMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر حفظ رسالة التحديث.');
        return;
      }
      await fetchOverview();
      onCatalogUpdated();
      notify('تم تحديث رسالة وضع الصيانة بنجاح.');
    } catch {
      setError('تعذر الاتصال بالخادم لحفظ رسالة التحديث.');
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleToggleBetaNotice = async (nextEnabled: boolean) => {
    setSavingBetaNotice(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) {
        setError('انتهت جلسة الدخول.');
        return;
      }
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          betaNoticeEnabled: nextEnabled,
          betaNoticeMessage: settingsDraft.betaNoticeMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر تحديث حالة رسالة الفترة التجريبية.');
        return;
      }
      await fetchOverview();
      onCatalogUpdated();
      notify(
        nextEnabled
          ? 'تم تفعيل رسالة الترحيب والتقييم التجريبي للزوار والأصدقاء.'
          : 'تمت إزالة رسالة الفترة التجريبية عن الواجهة بالكامل!'
      );
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setSavingBetaNotice(false);
    }
  };

  const handleSaveBetaMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBetaNotice(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          betaNoticeMessage: settingsDraft.betaNoticeMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر حفظ نص رسالة الترحيب.');
        return;
      }
      await fetchOverview();
      onCatalogUpdated();
      notify('تم حفظ نص رسالة الترحيب بالفترة التجريبية بنجاح.');
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setSavingBetaNotice(false);
    }
  };

  const handleCreateDepositMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDepositMethod(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/deposit-methods', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          nameAr: newMethodNameAr.trim(),
          accountLabelAr: newMethodAccountLabelAr.trim(),
          accountValue: newMethodAccountValue.trim(),
          instructionsAr: newMethodInstructionsAr.trim(),
          imageUrl: newMethodImageUrl || 'icon:smartphone',
          sortOrder: Number(newMethodSortOrder) || 20,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر إضافة طريقة الإيداع.');
        return;
      }
      setShowAddDepositMethod(false);
      setNewMethodNameAr('');
      setNewMethodAccountLabelAr('');
      setNewMethodAccountValue('');
      setNewMethodInstructionsAr('');
      setNewMethodImageUrl('icon:smartphone');
      setNewMethodSortOrder('20');
      await fetchOverview();
      onCatalogUpdated();
      notify('تمت إضافة طريقة الإيداع الجديدة وتفعيلها بالمحفظة.');
    } finally {
      setSavingDepositMethod(false);
    }
  };

  const startEditingMethod = (m: DepositMethodItem) => {
    if (editingMethodId === m.id) {
      setEditingMethodId(null);
      setMethodDraft(null);
      return;
    }
    setEditingMethodId(m.id);
    setMethodDraft({
      nameAr: m.nameAr,
      accountLabelAr: m.accountLabelAr,
      accountValue: m.accountValue,
      instructionsAr: m.instructionsAr,
      imageUrl: m.imageUrl,
      sortOrder: String(m.sortOrder),
    });
  };

  const handleSaveDepositMethodEdit = async (e: React.FormEvent, methodId: number) => {
    e.preventDefault();
    if (!methodDraft) return;
    setSavingDepositMethod(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/deposit-methods/${methodId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          nameAr: methodDraft.nameAr.trim(),
          accountLabelAr: methodDraft.accountLabelAr.trim(),
          accountValue: methodDraft.accountValue.trim(),
          instructionsAr: methodDraft.instructionsAr.trim(),
          imageUrl: methodDraft.imageUrl,
          sortOrder: Number(methodDraft.sortOrder) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر تحديث طريقة الإيداع.');
        return;
      }
      setEditingMethodId(null);
      setMethodDraft(null);
      await fetchOverview();
      onCatalogUpdated();
      notify('تم حفظ تعديلات طريقة الإيداع وصورتها بنجاح.');
    } finally {
      setSavingDepositMethod(false);
    }
  };

  const handleToggleDepositMethod = async (m: DepositMethodItem) => {
    const token = await getToken();
    if (!token) return;
    const res = await fetch(`/api/admin/deposit-methods/${m.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isActive: !m.isActive }),
    });
    if (res.ok) {
      await fetchOverview();
      onCatalogUpdated();
      notify(m.isActive ? `تم إيقاف "${m.nameAr}" مؤقتاً.` : `تم تفعيل "${m.nameAr}".`);
    }
  };

  const handleDeleteDepositMethod = async (m: DepositMethodItem) => {
    setError(null);
    const token = await getToken();
    if (!token) return;
    const res = await fetch(`/api/admin/deposit-methods/${m.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'تعذر حذف طريقة الإيداع.');
      return;
    }
    await fetchOverview();
    onCatalogUpdated();
    notify(`تم حذف طريقة الإيداع "${m.nameAr}".`);
  };

  const handleAppVaultAction = async (
    appId: number,
    payload: { trackStock?: boolean; mode?: 'set' | 'add' | 'deduct'; amount?: number }
  ) => {
    setStockBusyAppId(appId);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/apps/${appId}/stock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر تحديث خزنة الكوينز.');
        return;
      }
      if (payload.mode) {
        setStockAmountDrafts((prev) => ({ ...prev, [appId]: '' }));
      }
      await fetchOverview();
      onCatalogUpdated();
      notify('تم تحديث خزنة ومخزون الكوينز بنجاح.');
    } finally {
      setStockBusyAppId(null);
    }
  };

  const handleOrderStatusChange = async (orderId: number, status: OrderStatus) => {
    setUpdatingOrderId(orderId);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status,
          adminNote: orderNotesDraft[orderId] ?? '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر تحديث الطلب.');
        return;
      }
      await fetchOverview();
      notify('تم تحديث حالة الطلب بنجاح.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleExportOrdersCsv = () => {
    const header = [
      'رقم الطلب',
      'التطبيق',
      'معرف العميل',
      'الباقة',
      'السعر ($)',
      'وسيلة الدفع',
      'الحالة',
      'التاريخ',
    ];
    const rows = filteredOrders.map((o) => [
      o.orderNumber,
      o.appNameSnapshot,
      o.targetUserId,
      o.packageTitleSnapshot,
      (o.priceCentsSnapshot / 100).toFixed(2),
      PAYMENT_METHOD_LABELS[o.paymentMethod],
      ORDER_STATUS_META[o.status].label,
      formatDateTimeAr(o.createdAt),
    ]);
    const csvContent =
      '\uFEFF' +
      [header, ...rows]
        .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `foryou-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUploadToSetter = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (dataUrl: string) => void,
    options?: {
      preset?: ImageUploadPreset;
      key?: string;
      onDone?: () => void;
    }
  ) => {
    setError(null);
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    const uploadKey = options?.key ?? 'default';
    setUploadingImageKey(uploadKey);
    try {
      const dataUrl = await readAndOptimizeImageFile(
        file,
        options?.preset ?? 'icon'
      );
      setter(dataUrl);
      options?.onDone?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'تعذر قراءة الصورة.');
    } finally {
      setUploadingImageKey((prev) => (prev === uploadKey ? null : prev));
      inputEl.value = '';
    }
  };

  const handleCreateApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAppName.trim()) return;
    const rateCoinsNum = Math.round(Number(newAppRateCoins) || 10000);
    const ratePriceCentsNum = Math.round(
      (parseFloat(newAppRatePriceDollars) || 10) * 100
    );
    const minCoinsNum = Math.round(Number(newAppMinCoins) || 100);
    if (rateCoinsNum < 1 || ratePriceCentsNum < 1 || minCoinsNum < 1) {
      setError('يرجى إدخال تسعير كوينز وحد أدنى صالحين.');
      return;
    }

    setSavingNewApp(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/apps', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newAppName.trim(),
          nameAr: newAppNameAr.trim() || newAppName.trim(),
          category: newAppCategory,
          currencyUnit: newAppCurrency.trim() || 'كوينز',
          descriptionAr: newAppDesc.trim(),
          idHelperAr: newAppIdHelper.trim(),
          imageUrl: newAppImageUrl || undefined,
          rateCoins: rateCoinsNum,
          ratePriceCents: ratePriceCentsNum,
          minCoins: minCoinsNum,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'تعذر إضافة التطبيق.');
        return;
      }
      setShowAddAppForm(false);
      setNewAppName('');
      setNewAppNameAr('');
      setNewAppDesc('');
      setNewAppIdHelper('');
      setNewAppImageUrl('');
      setNewAppRateCoins('10000');
      setNewAppRatePriceDollars('10.00');
      setNewAppMinCoins('100');
      await fetchOverview();
      onCatalogUpdated();
      notify('تمت إضافة التطبيق الجديد إلى المتجر.');
    } catch {
      setError('حدث خطأ في الاتصال أو حجم الصورة كبير جداً. حاول مرة أخرى.');
    } finally {
      setSavingNewApp(false);
    }
  };

  const handleSaveAppRate = async (app: StoreApp) => {
    const draft = rateDrafts[app.id];
    if (!draft) return;
    const rateCoinsNum = Math.round(Number(draft.rateCoins));
    const ratePriceCentsNum = Math.round(parseFloat(draft.ratePriceDollars) * 100);
    const minCoinsNum = Math.round(Number(draft.minCoins));

    if (
      !Number.isFinite(rateCoinsNum) ||
      rateCoinsNum < 1 ||
      !Number.isFinite(ratePriceCentsNum) ||
      ratePriceCentsNum < 1 ||
      !Number.isFinite(minCoinsNum) ||
      minCoinsNum < 1
    ) {
      setError('يرجى إدخال كمية كوينز وسعر وحد أدنى صحيحين (أكبر من صفر).');
      return;
    }

    setSavingRateAppId(app.id);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/apps/${app.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          rateCoins: rateCoinsNum,
          ratePriceCents: ratePriceCentsNum,
          minCoins: minCoinsNum,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر حفظ تسعير التطبيق.');
        return;
      }
      await fetchOverview();
      onCatalogUpdated();
      notify(
        `تم تحديث تسعير ${app.name}: كل ${formatNumber(rateCoinsNum)} ${app.currencyUnit} = ${formatPriceUsd(ratePriceCentsNum)}`
      );
    } finally {
      setSavingRateAppId(null);
    }
  };

  const startEditingApp = (app: StoreApp) => {
    setAppImageDirty(false);
    if (editingAppId === app.id) {
      setEditingAppId(null);
      setAppDraft(null);
      return;
    }
    setEditingAppId(app.id);
    setAppDraft({
      name: app.name,
      nameAr: app.nameAr,
      category: app.category,
      currencyUnit: app.currencyUnit,
      descriptionAr: app.descriptionAr,
      idHelperAr: app.idHelperAr,
      imageUrl: app.imageUrl,
      rateCoins: String(app.rateCoins ?? 1000),
      ratePriceDollars: ((app.ratePriceCents ?? 100) / 100).toFixed(2),
      minCoins: String(app.minCoins ?? 100),
      verifyEndpointUrl: app.verifyEndpointUrl ?? '',
      verifyApiKey: '',
      hasVerifyApiKey: Boolean(app.hasVerifyApiKey),
      clearVerifyApiKey: false,
      sortOrder: String(app.sortOrder),
    });
  };

  const handleSaveAppEdit = async (e: React.FormEvent, appId: number) => {
    e.preventDefault();
    if (!appDraft) return;
    const rateCoinsNum = Math.round(Number(appDraft.rateCoins));
    const ratePriceCentsNum = Math.round(parseFloat(appDraft.ratePriceDollars) * 100);
    const minCoinsNum = Math.round(Number(appDraft.minCoins));

    if (
      !Number.isFinite(rateCoinsNum) ||
      rateCoinsNum < 1 ||
      !Number.isFinite(ratePriceCentsNum) ||
      ratePriceCentsNum < 1 ||
      !Number.isFinite(minCoinsNum) ||
      minCoinsNum < 1
    ) {
      setError('يرجى إدخال قيم تسعير وحد أدنى صحيحة.');
      return;
    }

    setSavingAppId(appId);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/apps/${appId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: appDraft.name.trim(),
          nameAr: appDraft.nameAr.trim() || appDraft.name.trim(),
          category: appDraft.category,
          currencyUnit: appDraft.currencyUnit.trim() || 'كوينز',
          descriptionAr: appDraft.descriptionAr.trim(),
          idHelperAr: appDraft.idHelperAr.trim(),
          imageUrl: appDraft.imageUrl,
          rateCoins: rateCoinsNum,
          ratePriceCents: ratePriceCentsNum,
          minCoins: minCoinsNum,
          verifyEndpointUrl: appDraft.verifyEndpointUrl.trim() || null,
          verifyApiKey: appDraft.verifyApiKey.trim() || undefined,
          clearVerifyApiKey: appDraft.clearVerifyApiKey,
          sortOrder: Number(appDraft.sortOrder) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'تعذر حفظ تعديلات التطبيق.');
        return;
      }
      setEditingAppId(null);
      setAppDraft(null);
      setAppImageDirty(false);
      await fetchOverview();
      onCatalogUpdated();
      notify('تم حفظ تعديلات التطبيق والصورة بنجاح.');
    } catch {
      setError('تعذر الاتصال بالخادم أثناء حفظ التطبيق. تحقق من الإنترنت وحاول مجدداً.');
    } finally {
      setSavingAppId(null);
    }
  };

  const handleSaveVerifiedAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedAppId = Number(vaAppId);
    if (!Number.isInteger(parsedAppId) || !vaTargetUserId.trim() || !vaDisplayName.trim()) {
      setError('يرجى اختيار التطبيق وإدخال رقم المعرف واسم الشخص.');
      return;
    }
    setVaSaving(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/verified-accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          appId: parsedAppId,
          targetUserId: vaTargetUserId.trim(),
          displayName: vaDisplayName.trim(),
          avatarUrl: vaAvatarUrl || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر حفظ بيانات الحساب الموثق.');
        return;
      }
      setVaTargetUserId('');
      setVaDisplayName('');
      setVaAvatarUrl('');
      await fetchOverview();
      notify('تم حفظ الحساب الموثق (الاسم والصورة) بنجاح.');
    } finally {
      setVaSaving(false);
    }
  };

  const handleDeleteVerifiedAccount = async (accountId: number) => {
    setVaDeletingId(accountId);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/verified-accounts/${accountId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'تعذر حذف السجل.');
        return;
      }
      await fetchOverview();
      notify('تم حذف الحساب من دليل التحقق.');
    } finally {
      setVaDeletingId(null);
    }
  };

  const handleToggleApp = async (app: StoreApp) => {
    const token = await getToken();
    if (!token) return;
    const res = await fetch(`/api/admin/apps/${app.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isActive: !app.isActive }),
    });
    if (res.ok) {
      await fetchOverview();
      onCatalogUpdated();
      notify(app.isActive ? 'تم إيقاف التطبيق مؤقتاً.' : 'تم تفعيل التطبيق.');
    }
  };

  const handleReorderApp = async (appId: number, direction: 'up' | 'down') => {
    setReorderingAppBusy(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/apps/reorder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ appId, direction }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'تعذر تغيير ترتيب التطبيق.');
        return;
      }
      await fetchOverview();
      onCatalogUpdated();
      notify('تم تحديث الترتيب التلقائي للتطبيقات بنجاح.');
    } finally {
      setReorderingAppBusy(false);
    }
  };

  const handleNormalizeAppsOrder = async () => {
    setReorderingAppBusy(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/apps/reorder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        await fetchOverview();
        onCatalogUpdated();
        notify('تمت إعادة ترقيم جميع التطبيقات تسلسلياً (1..N) بنجاح.');
      }
    } finally {
      setReorderingAppBusy(false);
    }
  };

  const handleDeleteApp = async (app: StoreApp) => {
    setError(null);
    const token = await getToken();
    if (!token) return;
    const res = await fetch(`/api/admin/apps/${app.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'تعذر حذف التطبيق.');
      return;
    }
    await fetchOverview();
    onCatalogUpdated();
    notify('تم حذف التطبيق وإعادة ترتيب التطبيقات تلقائياً.');
  };

  const handleSavePackage = async (pkg: PackageItem) => {
    const draft = pkgDrafts[pkg.id];
    if (!draft) return;
    const priceCents = Math.round(parseFloat(draft.priceDollars) * 100);
    const bonusCoins = Math.max(0, Math.round(Number(draft.bonusCoins) || 0));
    if (!Number.isFinite(priceCents) || priceCents <= 0) return;

    setSavingPkgId(pkg.id);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/packages/${pkg.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: draft.title.trim() || pkg.title,
          priceCents,
          bonusCoins,
        }),
      });
      if (res.ok) {
        await fetchOverview();
        onCatalogUpdated();
        notify('تم تحديث الباقة.');
      }
    } finally {
      setSavingPkgId(null);
    }
  };

  const handleTogglePackageField = async (
    pkg: PackageItem,
    patch: { isActive?: boolean; isPopular?: boolean }
  ) => {
    setSavingPkgId(pkg.id);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/packages/${pkg.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        await fetchOverview();
        onCatalogUpdated();
      }
    } finally {
      setSavingPkgId(null);
    }
  };

  const handleDeletePackage = async (pkg: PackageItem) => {
    setError(null);
    setSavingPkgId(pkg.id);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/packages/${pkg.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر حذف الباقة.');
        return;
      }
      await fetchOverview();
      onCatalogUpdated();
      notify('تم حذف الباقة.');
    } finally {
      setSavingPkgId(null);
    }
  };

  const handleCreatePackage = async (e: React.FormEvent, appId: number) => {
    e.preventDefault();
    const coinsAmount = Math.round(Number(newPkgCoins));
    const bonusCoins = Math.max(0, Math.round(Number(newPkgBonus) || 0));
    const priceCents = Math.round(parseFloat(newPkgPriceDollars) * 100);
    if (!newPkgTitle.trim() || coinsAmount <= 0 || priceCents <= 0) return;

    const token = await getToken();
    if (!token) return;
    const res = await fetch('/api/admin/packages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        appId,
        title: newPkgTitle.trim(),
        coinsAmount,
        bonusCoins,
        priceCents,
        isPopular: newPkgPopular,
      }),
    });
    if (res.ok) {
      setAddingPkgForAppId(null);
      setNewPkgTitle('');
      setNewPkgCoins('');
      setNewPkgBonus('0');
      setNewPkgPriceDollars('');
      setNewPkgPopular(false);
      await fetchOverview();
      onCatalogUpdated();
      notify('تمت إضافة الباقة بنجاح.');
    }
  };

  // Banner Handlers
  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBannerTitle.trim()) return;
    setSavingBanner(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/banners', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newBannerTitle.trim(),
          subtitle: newBannerSubtitle.trim(),
          badge: newBannerBadge.trim() || 'FOR YOU STORE',
          targetType: newBannerTargetType,
          targetAppSlug: newBannerTargetType === 'app' ? newBannerTargetSlug || null : null,
          targetUrl:
            newBannerTargetType === 'section' || newBannerTargetType === 'url'
              ? newBannerTargetUrl.trim() || null
              : null,
          imageUrl: newBannerImageUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر إضافة البنر.');
        return;
      }
      setShowAddBannerForm(false);
      setNewBannerTitle('');
      setNewBannerSubtitle('');
      setNewBannerBadge('عرض خاص');
      setNewBannerTargetType('apps');
      setNewBannerTargetSlug('');
      setNewBannerTargetUrl('');
      setNewBannerImageUrl('');
      await fetchOverview();
      onCatalogUpdated();
      notify('تمت إضافة البنر الجديد إلى الواجهة.');
    } finally {
      setSavingBanner(false);
    }
  };

  const startEditingBanner = (b: StoreBanner) => {
    if (editingBannerId === b.id) {
      setEditingBannerId(null);
      setBannerDraft(null);
      return;
    }
    setEditingBannerId(b.id);
    const derivedType: BannerTargetType =
      (b.targetType as BannerTargetType) || (b.targetAppSlug ? 'app' : 'apps');
    setBannerDraft({
      title: b.title,
      subtitle: b.subtitle,
      badge: b.badge,
      targetType: derivedType,
      targetAppSlug: b.targetAppSlug || '',
      targetUrl: b.targetUrl || '',
      imageUrl: b.imageUrl,
      sortOrder: String(b.sortOrder),
    });
  };

  const handleSaveBannerEdit = async (e: React.FormEvent, bannerId: number) => {
    e.preventDefault();
    if (!bannerDraft) return;
    setSavingBanner(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/banners/${bannerId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: bannerDraft.title.trim(),
          subtitle: bannerDraft.subtitle.trim(),
          badge: bannerDraft.badge.trim(),
          targetType: bannerDraft.targetType,
          targetAppSlug: bannerDraft.targetType === 'app' ? bannerDraft.targetAppSlug || null : null,
          targetUrl:
            bannerDraft.targetType === 'section' || bannerDraft.targetType === 'url'
              ? bannerDraft.targetUrl.trim() || null
              : null,
          imageUrl: bannerDraft.imageUrl,
          sortOrder: Number(bannerDraft.sortOrder) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر تحديث البنر.');
        return;
      }
      setEditingBannerId(null);
      setBannerDraft(null);
      await fetchOverview();
      onCatalogUpdated();
      notify('تم تحديث البنر بنجاح.');
    } finally {
      setSavingBanner(false);
    }
  };

  const handleToggleBanner = async (b: StoreBanner) => {
    const token = await getToken();
    if (!token) return;
    const res = await fetch(`/api/admin/banners/${b.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isActive: !b.isActive }),
    });
    if (res.ok) {
      await fetchOverview();
      onCatalogUpdated();
      notify(b.isActive ? 'تم إخفاء البنر من الواجهة.' : 'تم إظهار البنر في الواجهة.');
    }
  };

  const handleDeleteBanner = async (bannerId: number) => {
    const token = await getToken();
    if (!token) return;
    const res = await fetch(`/api/admin/banners/${bannerId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await fetchOverview();
      onCatalogUpdated();
      notify('تم حذف البنر نهائياً.');
    }
  };

  const handleAudioFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setMusicNotice(null);
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      const { dataUrl, fileName } = await readAudioFileAsDataUrl(file);
      inputEl.value = '';
      setPendingMusicFileData(dataUrl);
      setSettingsDraft((prev) => ({
        ...prev,
        musicMode: 'custom_file',
        musicFileName: fileName,
        hasCustomMusicFile: true,
      }));
      ambientMusic.applySettings({
        musicMode: 'custom_file',
        musicPreset: settingsDraft.musicPreset,
        musicUrl: null,
        hasCustomMusicFile: true,
        previewDataUrl: dataUrl,
        musicVolume: settingsDraft.musicVolume,
      });
      const playRes = await ambientMusic.play();
      const msg = playRes.ok
        ? `تم تجهيز وتشغيل الملف الصوتي (${fileName}) — اضغط «حفظ إعدادات الموسيقى والصوت» لتثبيته لجميع الزوار.`
        : `تم تجهيز الملف الصوتي (${fileName}) — اضغط «تجربة الصوت» أو «حفظ إعدادات الموسيقى والصوت».`;
      setMusicNotice({ type: 'success', text: msg });
      notify(msg);
    } catch (err: unknown) {
      inputEl.value = '';
      const msg = err instanceof Error ? err.message : 'تعذر قراءة الملف الصوتي.';
      setError(msg);
      setMusicNotice({ type: 'error', text: msg });
    }
  };

  const handlePreviewCurrentAudio = async () => {
    setMusicNotice(null);
    if (settingsDraft.musicMode === 'custom_url' && !settingsDraft.musicUrl.trim()) {
      setMusicNotice({ type: 'error', text: 'يرجى إدخال رابط صوتي أولاً.' });
      return;
    }
    if (
      settingsDraft.musicMode === 'custom_file' &&
      !pendingMusicFileData &&
      !settingsDraft.hasCustomMusicFile
    ) {
      setMusicNotice({ type: 'error', text: 'يرجى اختيار ملف صوتي من جهازك أولاً.' });
      return;
    }
    ambientMusic.applySettings({
      musicMode: settingsDraft.musicMode,
      musicPreset: settingsDraft.musicPreset,
      musicUrl: settingsDraft.musicUrl.trim() || null,
      hasCustomMusicFile: settingsDraft.hasCustomMusicFile || Boolean(pendingMusicFileData),
      previewDataUrl: pendingMusicFileData,
      musicVolume: settingsDraft.musicVolume,
      updatedAt: overviewSettings?.updatedAt,
    });
    const res = await ambientMusic.play();
    if (!res.ok && res.error) {
      setMusicNotice({ type: 'error', text: res.error });
    } else if (res.ok) {
      setMusicNotice({ type: 'success', text: 'يتم الآن تشغيل الصوت بنجاح.' });
    }
  };

  const handleDeleteMusicCompletely = async () => {
    setSavingSettings(true);
    setError(null);
    setMusicNotice(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ clearMusic: true }),
      });
      const rawText = await res.text();
      let data: { error?: string } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as { error?: string }) : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        const msg = data.error || 'تعذر حذف الموسيقى.';
        setError(msg);
        setMusicNotice({ type: 'error', text: msg });
        return;
      }
      setPendingMusicFileData(null);
      ambientMusic.pause();
      await fetchOverview();
      onCatalogUpdated();
      const okMsg = 'تم حذف الموسيقى وإيقافها نهائياً من المنصة.';
      setMusicNotice({ type: 'success', text: okMsg });
      notify(okMsg);
    } catch {
      const msg = 'حدث خطأ أثناء الاتصال بالخادم.';
      setError(msg);
      setMusicNotice({ type: 'error', text: msg });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const payload: Record<string, unknown> = {
        announcementText: settingsDraft.announcementText,
        announcementEnabled: settingsDraft.announcementEnabled,
        entryCardTitle: settingsDraft.entryCardTitle,
        entryCardSubtitle: settingsDraft.entryCardSubtitle,
        entryCardImageUrl: settingsDraft.entryCardImageUrl,
      };

      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'تعذر حفظ إعدادات الواجهة.');
        return;
      }
      await fetchOverview();
      onCatalogUpdated();
      notify('تم حفظ إعدادات الواجهة بنجاح.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveMusicSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMusicNotice(null);

    if (
      settingsDraft.musicMode === 'custom_file' &&
      !pendingMusicFileData &&
      !settingsDraft.hasCustomMusicFile
    ) {
      const msg = 'يرجى اختيار ملف صوتي من جهازك قبل الحفظ.';
      setError(msg);
      setMusicNotice({ type: 'error', text: msg });
      return;
    }

    if (settingsDraft.musicMode === 'custom_url' && !settingsDraft.musicUrl.trim()) {
      const msg = 'يرجى إدخال رابط الملف الصوتي المباشر قبل الحفظ.';
      setError(msg);
      setMusicNotice({ type: 'error', text: msg });
      return;
    }

    setSavingSettings(true);
    try {
      const token = await getToken();
      if (!token) return;
      const payload: Record<string, unknown> = {
        musicMode: settingsDraft.musicMode,
        musicPreset: settingsDraft.musicPreset,
        musicUrl: settingsDraft.musicUrl.trim() || null,
        musicVolume: settingsDraft.musicVolume,
        fallingGemsEnabled: settingsDraft.fallingGemsEnabled,
      };
      if (pendingMusicFileData) {
        payload.musicFileData = pendingMusicFileData;
        payload.musicFileName = settingsDraft.musicFileName;
      }

      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const rawText = await res.text();
      let data: { error?: string; settings?: StoreSettings } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        const msg =
          res.status === 413
            ? 'حجم الملف الصوتي أكبر من الحد المسموح للرفع. يرجى اختيار ملف أصغر من 4.2 ميجابايت.'
            : data.error || 'تعذر حفظ إعدادات الموسيقى.';
        setError(msg);
        setMusicNotice({ type: 'error', text: msg });
        return;
      }

      setPendingMusicFileData(null);
      await fetchOverview();
      onCatalogUpdated();

      if (data.settings) {
        ambientMusic.applySettings({
          musicMode: data.settings.musicMode ?? settingsDraft.musicMode,
          musicPreset: data.settings.musicPreset ?? settingsDraft.musicPreset,
          musicUrl: data.settings.musicUrl ?? null,
          hasCustomMusicFile: Boolean(data.settings.hasCustomMusicFile),
          previewDataUrl: null,
          musicVolume:
            typeof data.settings.musicVolume === 'number'
              ? data.settings.musicVolume
              : settingsDraft.musicVolume,
          updatedAt: data.settings.updatedAt,
        });
        if (data.settings.musicMode !== 'none') {
          void ambientMusic.play();
        }
      }

      const okMsg = 'تم حفظ إعدادات الموسيقى والصوت والمؤثرات بنجاح.';
      setMusicNotice({ type: 'success', text: okMsg });
      notify(okMsg);
    } catch {
      const msg = 'تعذر رفع وحفظ الملف الصوتي. تأكد أن حجم الملف أقل من 4.2 ميجابايت ثم أعد المحاولة.';
      setError(msg);
      setMusicNotice({ type: 'error', text: msg });
    } finally {
      setSavingSettings(false);
    }
  };

  if (authLoading) {
    return (
      <main className="w-full min-w-0 max-w-6xl mx-auto px-4 sm:px-6 py-16 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#8B5CF6]" />
      </main>
    );
  }

  if (!firebaseUser) {
    return (
      <main className="w-full min-w-0 max-w-lg mx-auto px-4 sm:px-6 py-16">
        <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-8 text-center space-y-5">
          <ShieldAlert className="w-10 h-10 text-[#FACC15] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-white">
            تسجيل الدخول مطلوب
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            يرجى تسجيل الدخول بحساب المدير المعتمد للمتابعة.
          </p>
          <button
            type="button"
            onClick={() => {
              openAuthModal();
            }}
            className="shimmer-btn w-full h-12 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-semibold text-sm transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>تسجيل الدخول إلى لوحة الإدارة</span>
          </button>
        </div>
      </main>
    );
  }

  if (profile && (profile.role !== 'admin' || profile.isBanned)) {
    return (
      <main className="w-full min-w-0 max-w-lg mx-auto px-4 sm:px-6 py-16">
        <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-rose-500/30 p-8 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
          <h1 className="font-display text-xl font-bold text-white">
            وصول غير مصرح به
          </h1>
          <p className="text-sm text-slate-300">
            {profile.isBanned
              ? 'هذا الحساب محظور حالياً ولا يمكنه دخول لوحة الإدارة.'
              : `الحساب الحالي (${profile.email}) مسجل كعميل ولا يملك صلاحيات الإدارة.`}
          </p>
        </div>
      </main>
    );
  }

  if (loading && !stats) {
    return (
      <main className="w-full min-w-0 max-w-6xl mx-auto px-4 sm:px-6 py-16">
        <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-10 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#FACC15] mx-auto" />
          <p className="font-display text-base font-bold text-white">
            جاري تحميل بيانات لوحة التحكم...
          </p>
          <p className="text-xs text-slate-400">
            يتم الآن جلب الطلبات والتطبيقات وإعدادات المنصة من قاعدة البيانات
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="w-full min-w-0 max-w-6xl mx-auto px-3.5 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12 space-y-5 sm:space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 min-w-0">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-3xl font-bold text-white leading-snug">
            لوحة تحكم الإدارة — FOR YOU STORE
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            التحكم الكامل في الطلبات، التطبيقات، الصور المخصصة، البنرات، وإعدادات الواجهة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = !soundAlertsEnabled;
              setSoundAlertsEnabled(next);
              try {
                localStorage.setItem('fy_admin_sound_alert', String(next));
              } catch {
                // ignore storage failure
              }
              if (next) {
                void unlockAdminAudio().then(() => playAdminAlertChime('order'));
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              soundAlertsEnabled
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
                : 'bg-[#12121F] border-white/15 text-slate-400 hover:text-white'
            }`}
          >
            {soundAlertsEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-300" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
            <span>{soundAlertsEnabled ? 'التنبيه الصوتي: مفعّل' : 'التنبيه الصوتي: صامت'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void unlockAdminAudio().then(() => playAdminAlertChime('order'));
            }}
            title="اختبار جرس التنبيه الفوري"
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-2.5 rounded-xl bg-[#12121F] border border-[#FACC15]/30 text-xs font-semibold text-[#FACC15] hover:bg-[#FACC15]/10 transition-colors cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>اختبار الجرس</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void fetchOverview();
            }}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-[#12121F] border border-purple-400/20 text-xs sm:text-sm text-slate-200 hover:border-[#FACC15]/50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث البيانات</span>
          </button>
        </div>
      </div>

      {liveAlertBanner && (
        <div className="shimmer-surface rounded-xl bg-gradient-to-l from-amber-500/20 via-[#1C1430]/95 to-emerald-500/15 border border-[#FACC15]/55 px-4 py-3 text-sm text-white flex flex-wrap items-center justify-between gap-2 shadow-lg">
          <div className="flex items-center gap-2 font-bold">
            <BellRing className="w-4 h-4 text-[#FACC15] animate-bounce shrink-0" />
            <span>{liveAlertBanner.text}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab(liveAlertBanner.type === 'deposit' ? 'deposits' : 'orders');
                setLiveAlertBanner(null);
              }}
              className="px-3 py-1 rounded-lg bg-[#FACC15] text-[#07070D] text-xs font-extrabold cursor-pointer"
            >
              عرض الآن
            </button>
            <button
              type="button"
              onClick={() => setLiveAlertBanner(null)}
              className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {feedbackMsg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-3 text-sm text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-200 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Row (4 Cards) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 w-full min-w-0">
        <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-3.5 sm:p-5 space-y-1.5 min-w-0">
          <p className="text-[11px] sm:text-xs text-slate-400 truncate">إجمالي المبيعات (المكتملة)</p>
          <p dir="ltr" className="font-mono-tabular text-lg sm:text-3xl font-bold text-[#FACC15] truncate text-right">
            {stats ? formatPriceUsd(stats.totalSalesCents) : '$0.00'}
          </p>
          <div className="pt-1 border-t border-white/8 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] text-slate-300 font-mono-tabular">
            <span>
              اليوم:{' '}
              <strong dir="ltr" className="text-emerald-300">
                {stats ? formatPriceUsd(stats.todaySalesCents ?? 0) : '$0.00'}
              </strong>
            </span>
            <span>
              الشهر:{' '}
              <strong dir="ltr" className="text-[#FACC15]">
                {stats ? formatPriceUsd(stats.monthSalesCents ?? 0) : '$0.00'}
              </strong>
            </span>
          </div>
        </div>
        <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-3.5 sm:p-5 space-y-1.5 min-w-0">
          <p className="text-[11px] sm:text-xs text-slate-400 truncate">عدد الطلبات اليومية</p>
          <p className="font-mono-tabular text-lg sm:text-3xl font-bold text-white truncate">
            {stats ? formatNumber(stats.todayOrdersCount) : '0'}
          </p>
          <div className="pt-1 border-t border-white/8 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] text-slate-400 font-mono-tabular">
            <span>
              الشهر:{' '}
              <strong className="text-slate-200">
                {stats ? formatNumber(stats.monthOrdersCount ?? 0) : '0'}
              </strong>
            </span>
            <span>
              الكل:{' '}
              <strong className="text-slate-200">
                {stats ? formatNumber(stats.totalOrdersCount) : '0'}
              </strong>
            </span>
          </div>
        </div>
        <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-3.5 sm:p-5 space-y-1 min-w-0">
          <p className="text-[11px] sm:text-xs text-slate-400 truncate">الطلبات المعلقة / قيد الشحن</p>
          <p className="font-mono-tabular text-lg sm:text-3xl font-bold text-[#A78BFA] truncate">
            {stats ? formatNumber(stats.pendingOrdersCount) : '0'}
          </p>
        </div>
        <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-3.5 sm:p-5 space-y-1 min-w-0">
          <p className="text-[11px] sm:text-xs text-slate-400 truncate">العملاء المسجلون</p>
          <p className="font-mono-tabular text-lg sm:text-3xl font-bold text-emerald-300 truncate">
            {stats ? formatNumber(stats.registeredUsersCount) : '0'}
          </p>
        </div>
      </section>

      {/* Owner-Only Live Profit Strip */}
      {profile?.isOwner && profitReport && (
        <section className="shimmer-surface rounded-2xl bg-gradient-to-l from-emerald-950/50 via-[#12121F]/95 to-[#17122B]/95 border border-emerald-400/35 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-300 shrink-0" />
              <h2 className="font-display text-sm sm:text-base font-bold text-white">
                ملخص مبيعات وأرباح المالك (صافي الربح بعد التكلفة)
              </h2>
              <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 font-semibold">
                سري للمالك فقط
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('profits')}
              className="px-3 py-1.5 rounded-lg bg-[#FACC15] hover:bg-amber-300 text-[#07070D] text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>إدارة الأرباح والشرائح</span>
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="rounded-xl bg-[#07070D]/75 border border-white/10 p-3 space-y-1">
              <p className="text-[11px] text-slate-400">أرباح اليوم</p>
              <p dir="ltr" className="font-mono-tabular text-base sm:text-xl font-extrabold text-emerald-300 text-right">
                {formatPriceUsd(profitReport.today.profitCents)}
              </p>
              <p className="text-[10px] text-slate-400 font-mono-tabular flex flex-wrap items-center justify-between gap-1">
                <span>مبيعات: {formatPriceUsd(profitReport.today.revenueCents)}</span>
                <span>{formatNumber(profitReport.today.ordersCount)} طلب</span>
              </p>
            </div>
            <div className="rounded-xl bg-[#07070D]/75 border border-white/10 p-3 space-y-1">
              <p className="text-[11px] text-slate-400">أرباح هذا الشهر</p>
              <p dir="ltr" className="font-mono-tabular text-base sm:text-xl font-extrabold text-[#FACC15] text-right">
                {formatPriceUsd(profitReport.month.profitCents)}
              </p>
              <p className="text-[10px] text-slate-400 font-mono-tabular flex flex-wrap items-center justify-between gap-1">
                <span>مبيعات: {formatPriceUsd(profitReport.month.revenueCents)}</span>
                <span>{formatNumber(profitReport.month.ordersCount)} طلب</span>
              </p>
            </div>
            <div className="rounded-xl bg-[#07070D]/75 border border-white/10 p-3 space-y-1">
              <p className="text-[11px] text-slate-400">إجمالي أرباح المنصة</p>
              <p dir="ltr" className="font-mono-tabular text-base sm:text-xl font-extrabold text-purple-200 text-right">
                {formatPriceUsd(profitReport.allTime.profitCents)}
              </p>
              <p className="text-[10px] text-slate-400 font-mono-tabular flex flex-wrap items-center justify-between gap-1">
                <span>مبيعات: {formatPriceUsd(profitReport.allTime.revenueCents)}</span>
                <span>{formatNumber(profitReport.allTime.ordersCount)} طلب</span>
              </p>
            </div>
            <div className="rounded-xl bg-[#07070D]/75 border border-white/10 p-3 space-y-1">
              <p className="text-[11px] text-slate-400">أرباح قيد التنفيذ</p>
              <p dir="ltr" className="font-mono-tabular text-base sm:text-xl font-extrabold text-sky-300 text-right">
                {formatPriceUsd(profitReport.pendingPipeline.profitCents)}
              </p>
              <p className="text-[10px] text-slate-400 font-mono-tabular flex flex-wrap items-center justify-between gap-1">
                <span>قيمة: {formatPriceUsd(profitReport.pendingPipeline.revenueCents)}</span>
                <span>{formatNumber(profitReport.pendingPipeline.ordersCount)} طلب</span>
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Platform Maintenance / Update Lock Control Strip */}
      <section
        className={`shimmer-surface rounded-2xl border p-4 sm:p-5 space-y-3 transition-colors ${
          settingsDraft.maintenanceMode
            ? 'bg-amber-950/35 border-amber-400/55'
            : 'bg-[#12121F]/90 border-purple-400/20'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                settingsDraft.maintenanceMode
                  ? 'bg-amber-500/20 text-[#FACC15]'
                  : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {settingsDraft.maintenanceMode ? (
                <Lock className="w-5 h-5" />
              ) : (
                <Wrench className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display font-bold text-sm sm:text-base text-white">
                  وضع التحديث والصيانة (قفل المنصة مؤقتاً)
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    settingsDraft.maintenanceMode
                      ? 'bg-amber-500/20 text-[#FACC15]'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {settingsDraft.maintenanceMode ? 'مقفلة للزوار حالياً' : 'مفتوحة وتعمل'}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                فعّل القفل أثناء إجراء أي تعديلات أو صيانة؛ سيظهر للزوار شعار المنصة مع عبارة «عذراً، جاري تحديث المنصة»، بينما تبقى لوحة الإدارة متاحة لك.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={savingMaintenance}
            onClick={() => {
              void handleToggleMaintenanceMode(!settingsDraft.maintenanceMode);
            }}
            className={`shimmer-btn px-4 py-2.5 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 ${
              settingsDraft.maintenanceMode
                ? 'bg-emerald-500 hover:bg-emerald-400 text-[#07070D]'
                : 'bg-amber-500 hover:bg-amber-400 text-[#07070D]'
            }`}
          >
            {settingsDraft.maintenanceMode ? (
              <>
                <Unlock className="w-4 h-4" />
                <span>إلغاء القفل وفتح المنصة</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>قفل المنصة للتحديث</span>
              </>
            )}
          </button>
        </div>

        <form
          onSubmit={handleSaveMaintenanceMessage}
          className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-white/8"
        >
          <input
            type="text"
            value={settingsDraft.maintenanceMessage}
            onChange={(e) =>
              setSettingsDraft((prev) => ({
                ...prev,
                maintenanceMessage: e.target.value,
              }))
            }
            placeholder="الرسالة التي تظهر للزوار أثناء التحديث..."
            className="flex-1 h-9 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-xs"
          />
          <button
            type="submit"
            disabled={savingMaintenance}
            className="px-4 h-9 rounded-lg bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-semibold text-white shrink-0 cursor-pointer"
          >
            حفظ رسالة التحديث
          </button>
        </form>
      </section>

      {/* Beta Trial Welcome & Feedback Control Strip */}
      <section
        className={`shimmer-surface rounded-2xl border p-4 sm:p-5 space-y-3 transition-colors ${
          settingsDraft.betaNoticeEnabled
            ? 'bg-gradient-to-l from-[#1C123B]/90 via-[#12121F]/95 to-[#1B1508]/90 border-[#FACC15]/45'
            : 'bg-[#12121F]/90 border-purple-400/20'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                settingsDraft.betaNoticeEnabled
                  ? 'bg-[#FACC15]/20 text-[#FACC15]'
                  : 'bg-white/10 text-slate-400'
              }`}
            >
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display font-bold text-sm sm:text-base text-white">
                  رسالة الترحيب والفترة التجريبية (جمع آراء الأصدقاء)
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    settingsDraft.betaNoticeEnabled
                      ? 'bg-[#FACC15]/20 text-[#FACC15]'
                      : 'bg-slate-500/20 text-slate-300'
                  }`}
                >
                  {settingsDraft.betaNoticeEnabled ? 'مفعّلة وتظهر للزوار' : 'متوقفة / مخفية'}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                تعرض للزوار نافذة ترحيب تبلغهم أن المنصة في فترة تجريبية وتتيح لهم إرسال تقييمهم مباشرة إلى تبويب «الشكاوى والرسائل». يمكنك إزالتها بضغطة واحدة عند التشغيل الرسمي.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={savingBetaNotice}
            onClick={() => {
              void handleToggleBetaNotice(!settingsDraft.betaNoticeEnabled);
            }}
            className={`shimmer-btn px-4 py-2.5 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 ${
              settingsDraft.betaNoticeEnabled
                ? 'bg-rose-500 hover:bg-rose-400 text-white'
                : 'bg-emerald-500 hover:bg-emerald-400 text-[#07070D]'
            }`}
          >
            <FlaskConical className="w-4 h-4" />
            <span>
              {settingsDraft.betaNoticeEnabled
                ? 'إزالة رسالة الفترة التجريبية'
                : 'تفعيل رسالة الفترة التجريبية'}
            </span>
          </button>
        </div>

        <form
          onSubmit={handleSaveBetaMessage}
          className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-white/8"
        >
          <input
            type="text"
            value={settingsDraft.betaNoticeMessage}
            onChange={(e) =>
              setSettingsDraft((prev) => ({
                ...prev,
                betaNoticeMessage: e.target.value,
              }))
            }
            placeholder="نص رسالة الترحيب للزوار في الفترة التجريبية..."
            className="flex-1 h-9 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-xs"
          />
          <button
            type="submit"
            disabled={savingBetaNotice}
            className="px-4 h-9 rounded-lg bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-semibold text-white shrink-0 cursor-pointer"
          >
            حفظ نص الترحيب
          </button>
        </form>
      </section>

      {/* Workspace Tabs */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#12121F]/90 border border-purple-400/20 w-full">
        {(
          [
            ['orders', `إدارة الطلبات (${orders.length})`],
            ...(profile?.isOwner ? ([['profits', 'الأرباح والشرائح']] as const) : []),
            [
              'deposits',
              `المحفظة والإيداعات (${
                stats?.pendingDepositsCount ??
                deposits.filter((d) => d.status === 'pending').length
              })`,
            ],
            ['catalog', `التطبيقات والتسعير (${apps.length})`],
            ['supplier', `الموزع والـ API (${supplierProviders.length})`],
            ['appearance', `الواجهة والبنرات (${banners.length})`],
            ['music', 'الموسيقى والصوت'],
            ['customers', `المستخدمون والحظر (${customers.length})`],
            [
              'support',
              `الشكاوى والرسائل (${
                stats?.openTicketsCount ??
                supportTickets.filter((t) => t.status === 'open').length
              })`,
            ],
            ...(profile?.isOwner
              ? ([
                  ['vip', `VIP والوكالات (${vipSpotlights.length})`],
                  ['audit', `سجل الرقابة (${auditLogs.length})`],
                ] as const)
              : []),
            [
              'team',
              `فريق الإدارة (${adminTeam ? `${adminTeam.admins.length}/${adminTeam.maxAdmins}` : '0/10'})`,
            ],
          ] as readonly [AdminTab, string][]
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setActiveTab(tabKey)}
            className={`px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-sm font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 truncate ${
              activeTab === tabKey
                ? 'shimmer-btn bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {tabKey === 'profits' && (
              <TrendingUp className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            )}
            {tabKey === 'supplier' && <Server className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />}
            {tabKey === 'music' && <Music className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />}
            {tabKey === 'deposits' && <Wallet className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />}
            {tabKey === 'support' && (
              <MessageSquareText className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
            )}
            {tabKey === 'vip' && <Crown className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />}
            {tabKey === 'audit' && (
              <History className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            )}
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: ORDERS */}
      {activeTab === 'orders' && (
        <section className="w-full min-w-0 space-y-4">
          <div className="flex flex-col lg:flex-row gap-3 justify-between w-full min-w-0">
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto min-w-0">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث برقم الطلب أو ID العميل أو التطبيق..."
                className="h-11 px-4 rounded-xl bg-[#12121F] border border-purple-400/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FACC15]/60 w-full sm:w-72 min-w-0"
              />
              <button
                type="button"
                onClick={handleExportOrdersCsv}
                disabled={filteredOrders.length === 0}
                className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#12121F] border border-white/12 hover:border-[#FACC15]/60 text-xs sm:text-sm text-slate-200 transition-colors cursor-pointer disabled:opacity-40 self-start"
              >
                <Download className="w-4 h-4 text-[#FACC15]" />
                <span>تصدير CSV</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#12121F] border border-white/10 self-start">
              {(
                [
                  ['all', 'الكل'],
                  ['pending', 'قيد المراجعة'],
                  ['processing', 'جاري الشحن'],
                  ['completed', 'مكتمل'],
                  ['rejected', 'مرفوض'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    statusFilter === key
                      ? 'bg-[#8B5CF6] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 overflow-hidden w-full min-w-0">
            {loading && orders.length === 0 ? (
              <div className="p-12 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#8B5CF6]" />
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-400">
                لا توجد طلبات مطابقة للتصفية الحالية.
              </div>
            ) : (
              <div className="w-full max-w-full overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-[#07070D]/70 text-xs text-slate-400 border-b border-white/8">
                    <tr>
                      <th className="py-3.5 px-4 font-medium">رقم الطلب</th>
                      <th className="py-3.5 px-4 font-medium">التطبيق</th>
                      <th className="py-3.5 px-4 font-medium">ID العميل</th>
                      <th className="py-3.5 px-4 font-medium">الباقة</th>
                      <th className="py-3.5 px-4 font-medium">السعر</th>
                      <th className="py-3.5 px-4 font-medium">الدفع والإيصال</th>
                      <th className="py-3.5 px-4 font-medium">ملاحظة للعميل</th>
                      <th className="py-3.5 px-4 font-medium">الحالة</th>
                      <th className="py-3.5 px-4 font-medium">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {filteredOrders.map((ord) => {
                      const meta = ORDER_STATUS_META[ord.status];
                      const busy = updatingOrderId === ord.id;
                      return (
                        <tr key={ord.id} className="hover:bg-white/[0.02]">
                          <td className="py-3.5 px-4 font-mono-tabular font-semibold text-[#FACC15] whitespace-nowrap">
                            <div>{ord.orderNumber}</div>
                            <div className="text-[11px] font-sans font-normal text-slate-500">
                              {formatDateTimeAr(ord.createdAt)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-white font-medium whitespace-nowrap">
                            {ord.appNameSnapshot}
                          </td>
                          <td className="py-3.5 px-4 font-mono-tabular text-slate-200 whitespace-nowrap">
                            {ord.targetUserId}
                          </td>
                          <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                            {ord.packageTitleSnapshot}
                          </td>
                          <td className="py-3.5 px-4 font-mono-tabular text-white whitespace-nowrap">
                            {formatPriceUsd(ord.priceCentsSnapshot)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="text-xs text-slate-300">
                              {PAYMENT_METHOD_LABELS[ord.paymentMethod]}
                            </div>
                            {ord.receiptImageData && (
                              <button
                                type="button"
                                onClick={() => setReceiptPreview(ord.receiptImageData)}
                                className="mt-1 inline-flex items-center gap-1 text-xs text-[#A78BFA] hover:text-[#FACC15] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>عرض الإيصال</span>
                              </button>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <input
                              type="text"
                              value={orderNotesDraft[ord.id] ?? ''}
                              onChange={(e) =>
                                setOrderNotesDraft((prev) => ({
                                  ...prev,
                                  [ord.id]: e.target.value,
                                }))
                              }
                              placeholder="ملاحظة تظهر بالـ Tracking"
                              className="h-8 px-2.5 rounded-lg bg-[#07070D] border border-white/10 text-xs text-white w-40"
                            />
                          </td>
                          <td className={`py-3.5 px-4 font-semibold whitespace-nowrap ${meta.textClass}`}>
                            <div>{meta.label}</div>
                            {ord.supplierStatus && ord.supplierStatus !== 'manual' && (
                              <div className="mt-1 text-[10px] font-normal text-slate-300">
                                {ord.supplierStatus === 'completed'
                                  ? '✓ منفذ عبر الموزع'
                                  : ord.supplierStatus === 'failed'
                                    ? '⚠ تعذر الإرسال للموزع'
                                    : ord.supplierOrderId
                                      ? `موزع #${ord.supplierOrderId}`
                                      : 'قيد الموزع'}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busy || ord.status === 'completed'}
                                onClick={() => {
                                  void handleOrderStatusChange(ord.id, 'completed');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
                              >
                                مكتمل
                              </button>
                              <button
                                type="button"
                                disabled={busy || ord.status === 'processing'}
                                onClick={() => {
                                  void handleOrderStatusChange(ord.id, 'processing');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/30 text-violet-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
                              >
                                جاري
                              </button>
                              <button
                                type="button"
                                disabled={busy || ord.status === 'rejected'}
                                onClick={() => {
                                  void handleOrderStatusChange(ord.id, 'rejected');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
                              >
                                مرفوض
                              </button>
                              {supplierProviders.length > 0 &&
                                ord.status !== 'completed' &&
                                ord.status !== 'rejected' &&
                                (!ord.supplierOrderId || ord.supplierStatus === 'failed') && (
                                  <button
                                    type="button"
                                    disabled={dispatchingOrderId === ord.id}
                                    onClick={() => {
                                      void handleDispatchOrderToSupplier(ord.id);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#FACC15]/15 hover:bg-[#FACC15]/25 border border-[#FACC15]/40 text-[#FACC15] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
                                  >
                                    {dispatchingOrderId === ord.id
                                      ? 'جاري...'
                                      : 'إرسال للموزع'}
                                  </button>
                                )}
                              {ord.supplierOrderId &&
                                ord.status !== 'completed' &&
                                ord.status !== 'rejected' && (
                                  <button
                                    type="button"
                                    disabled={dispatchingOrderId === ord.id}
                                    onClick={() => {
                                      void handleSyncOrderSupplier(ord.id);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
                                  >
                                    مزامنة
                                  </button>
                                )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB: WALLET & DEPOSITS MANAGEMENT */}
      {activeTab === 'deposits' && (
        <section className="w-full min-w-0 space-y-6">
          {/* Deposit Requests Header & Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full min-w-0">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                طلبات إيداع المحفظة (فودافون كاش / إنستا باي / تحويل)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                راجع إيصالات العملاء ووافق لإضافة الرصيد تلقائياً إلى محافظهم بالمنصة
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#12121F] border border-white/10 self-start">
              {(
                [
                  ['all', 'الكل'],
                  ['pending', 'بانتظار المراجعة'],
                  ['approved', 'مقبول'],
                  ['rejected', 'مرفوض'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDepositStatusFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    depositStatusFilter === key
                      ? 'bg-[#8B5CF6] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Deposit Requests Table */}
          <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 overflow-hidden w-full min-w-0">
            {filteredDeposits.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400 space-y-2">
                <Wallet className="w-8 h-8 mx-auto text-[#FACC15]/60" />
                <p>لا توجد طلبات إيداع مطابقة حالياً.</p>
              </div>
            ) : (
              <div className="w-full max-w-full overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-[#07070D]/70 text-xs text-slate-400 border-b border-white/8">
                    <tr>
                      <th className="py-3.5 px-4 font-medium">رقم الإيداع</th>
                      <th className="py-3.5 px-4 font-medium">العميل و ID</th>
                      <th className="py-3.5 px-4 font-medium">الوسيلة والمرجع</th>
                      <th className="py-3.5 px-4 font-medium">المبلغ</th>
                      <th className="py-3.5 px-4 font-medium">الإيصال</th>
                      <th className="py-3.5 px-4 font-medium">ملاحظة الإدارة</th>
                      <th className="py-3.5 px-4 font-medium">الحالة</th>
                      <th className="py-3.5 px-4 font-medium">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {filteredDeposits.map((dep) => {
                      const depMeta = DEPOSIT_STATUS_META[dep.status];
                      const busy = reviewingDepositId === dep.id;
                      return (
                        <tr key={dep.id} className="hover:bg-white/[0.02]">
                          <td className="py-3.5 px-4 font-mono-tabular whitespace-nowrap">
                            <span className="font-bold text-[#FACC15]">{dep.depositNumber}</span>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {formatDateTimeAr(dep.createdAt)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="text-white text-xs font-medium">
                              {dep.userName || dep.userEmail || 'عميل'}
                            </div>
                            {dep.userPlatformCode && (
                              <span
                                dir="ltr"
                                className="text-[11px] font-mono-tabular text-[#FACC15]"
                              >
                                {dep.userPlatformCode}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="text-xs font-semibold text-white">
                              {dep.methodNameSnapshot ||
                                DEPOSIT_METHOD_LABELS[dep.method] ||
                                dep.method}
                            </div>
                            {dep.senderReference && (
                              <div
                                dir="ltr"
                                className="text-[11px] font-mono-tabular text-slate-400 mt-0.5"
                              >
                                {dep.senderReference}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div
                              dir="ltr"
                              className="font-mono-tabular font-bold text-emerald-300"
                            >
                              +{formatPriceUsd(dep.amountCents)}
                            </div>
                            {dep.localAmountText && (
                              <div className="text-[11px] text-slate-400">
                                {dep.localAmountText}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setReceiptPreview(dep.receiptImageData)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/35 border border-[#8B5CF6]/40 text-xs text-white cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>عرض الإيصال</span>
                            </button>
                          </td>
                          <td className="py-3.5 px-4">
                            <input
                              type="text"
                              disabled={dep.status !== 'pending'}
                              value={depositNotesDraft[dep.id] ?? ''}
                              onChange={(e) =>
                                setDepositNotesDraft((prev) => ({
                                  ...prev,
                                  [dep.id]: e.target.value,
                                }))
                              }
                              placeholder="سبب الرفض أو ملاحظة..."
                              className="h-8 px-2.5 rounded-lg bg-[#07070D] border border-white/10 text-xs text-white w-40 disabled:opacity-60"
                            />
                          </td>
                          <td className={`py-3.5 px-4 text-xs font-semibold whitespace-nowrap ${depMeta.textClass}`}>
                            {depMeta.label}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {dep.status === 'pending' ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    void handleReviewDeposit(dep.id, 'approve');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold cursor-pointer disabled:opacity-40"
                                >
                                  موافقة وإضافة
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    void handleReviewDeposit(dep.id, 'reject');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-semibold cursor-pointer disabled:opacity-40"
                                >
                                  رفض
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">تمت المراجعة</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Dynamic Deposit Methods Manager (Add, Edit, Image Upload, Pause, Delete) */}
          <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  التحكم الكامل في طرق الإيداع وصورها ({depositMethods.length})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  أضف أي طريقة دفع جديدة، عدّل أرقام التحويل أو الصورة المخصصة، أوقف أي طريقة مؤقتاً، أو احذفها.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddDepositMethod((v) => !v)}
                className="shimmer-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة طريقة إيداع جديدة</span>
              </button>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-2.5 text-xs sm:text-sm text-rose-300 flex items-center justify-between gap-2">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="text-rose-200 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {showAddDepositMethod && (
              <form
                onSubmit={handleCreateDepositMethod}
                className="rounded-xl bg-[#07070D]/90 border border-[#FACC15]/40 p-4 sm:p-5 space-y-4"
              >
                <h4 className="font-display font-bold text-sm text-[#FACC15]">
                  بيانات طريقة الإيداع الجديدة
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  <div className="md:col-span-3 space-y-2">
                    <label className="block text-xs text-slate-300">صورة / شعار الطريقة</label>
                    <div className="w-24 h-24 rounded-2xl bg-[#12121F] border border-dashed border-purple-400/40 overflow-hidden flex items-center justify-center p-1">
                      {newMethodImageUrl.startsWith('data:') ||
                      newMethodImageUrl.startsWith('http') ||
                      newMethodImageUrl.startsWith('/src/') ||
                      newMethodImageUrl.startsWith('/assets/') ? (
                        <img
                          src={newMethodImageUrl}
                          alt="معاينة شعار الإيداع"
                          className="w-full h-full object-contain rounded-xl"
                        />
                      ) : newMethodImageUrl === 'icon:zap' ? (
                        <Zap className="w-8 h-8 text-fuchsia-300" />
                      ) : (
                        <Smartphone className="w-8 h-8 text-emerald-300" />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/40 border border-[#8B5CF6]/50 text-[11px] text-white cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>رفع صورة</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            void handleFileUploadToSetter(e, setNewMethodImageUrl);
                          }}
                          className="sr-only"
                        />
                      </label>
                      <select
                        value={
                          newMethodImageUrl.startsWith('icon:') ? newMethodImageUrl : 'custom'
                        }
                        onChange={(e) => {
                          if (e.target.value !== 'custom') {
                            setNewMethodImageUrl(e.target.value);
                          }
                        }}
                        className="h-7 px-2 rounded-lg bg-[#12121F] border border-white/15 text-[11px] text-white"
                      >
                        <option value="icon:smartphone">أيقونة محفظة</option>
                        <option value="icon:zap">أيقونة تحويل فوري</option>
                        <option value="icon:wallet">أيقونة عامة</option>
                        {!newMethodImageUrl.startsWith('icon:') && (
                          <option value="custom">صورة مرفوعة</option>
                        )}
                      </select>
                    </div>
                  </div>

                  <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">
                        اسم طريقة الدفع (مثال: Binance Pay / فودافون كاش)
                      </label>
                      <input
                        type="text"
                        required
                        value={newMethodNameAr}
                        onChange={(e) => setNewMethodNameAr(e.target.value)}
                        placeholder="فودافون كاش / Binance Pay"
                        className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">
                        عنوان حقل الحساب (مثال: رقم المحفظة للتحويل)
                      </label>
                      <input
                        type="text"
                        required
                        value={newMethodAccountLabelAr}
                        onChange={(e) => setNewMethodAccountLabelAr(e.target.value)}
                        placeholder="رقم المحفظة / معرف التحويل"
                        className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">
                        رقم الحساب أو المعرف الذي يستلم الأموال
                      </label>
                      <input
                        type="text"
                        required
                        dir="ltr"
                        value={newMethodAccountValue}
                        onChange={(e) => setNewMethodAccountValue(e.target.value)}
                        placeholder="01012345678 / pay@instapay"
                        className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">
                        الترتيب في الظهور
                      </label>
                      <input
                        type="number"
                        value={newMethodSortOrder}
                        onChange={(e) => setNewMethodSortOrder(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-300 mb-1">
                        تعليمات التحويل للعميل (اختياري)
                      </label>
                      <input
                        type="text"
                        value={newMethodInstructionsAr}
                        onChange={(e) => setNewMethodInstructionsAr(e.target.value)}
                        placeholder="حوّل المبلغ ثم ارفع صورة إيصال التحويل..."
                        className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingDepositMethod}
                    className="shimmer-btn px-5 py-2 rounded-xl bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    {savingDepositMethod ? 'جاري الإضافة...' : 'حفظ وإضافة الطريقة'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddDepositMethod(false)}
                    className="px-4 py-2 rounded-xl border border-white/15 text-slate-300 text-xs cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {depositMethods.map((m) => {
                const isEditing = editingMethodId === m.id && methodDraft !== null;
                return (
                  <div
                    key={m.id}
                    className="rounded-xl bg-[#07070D]/80 border border-white/10 p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-16 h-16 rounded-2xl bg-[#12121F] border border-white/15 overflow-hidden flex items-center justify-center p-1 shrink-0">
                          {m.imageUrl.startsWith('data:') ||
                          m.imageUrl.startsWith('http') ||
                          m.imageUrl.startsWith('/src/') ||
                          m.imageUrl.startsWith('/assets/') ? (
                            <img
                              src={m.imageUrl}
                              alt={m.nameAr}
                              className="w-full h-full object-contain rounded-xl"
                            />
                          ) : m.imageUrl === 'icon:zap' ? (
                            <Zap className="w-7 h-7 text-fuchsia-300" />
                          ) : (
                            <Smartphone className="w-7 h-7 text-emerald-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-display font-bold text-sm text-white">
                              {m.nameAr}
                            </span>
                            <span
                              className={`text-[11px] font-semibold ${
                                m.isActive ? 'text-emerald-300' : 'text-amber-300'
                              }`}
                            >
                              {m.isActive ? 'مفعلة' : 'موقوفة مؤقتاً'}
                            </span>
                          </div>
                          <p
                            dir="ltr"
                            className="text-xs font-mono-tabular text-[#FACC15] truncate mt-0.5"
                          >
                            {m.accountValue}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {m.accountLabelAr} · الترتيب: {m.sortOrder}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditingMethod(m)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/35 border border-[#8B5CF6]/40 text-xs text-white cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{isEditing ? 'إغلاق' : 'تعديل والصورة'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void handleToggleDepositMethod(m);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/15 hover:border-white/30 text-xs text-slate-200 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{m.isActive ? 'إيقاف' : 'تفعيل'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void handleDeleteDepositMethod(m);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/35 hover:bg-rose-500/15 text-xs text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>

                    {isEditing && methodDraft && (
                      <form
                        onSubmit={(e) => {
                          void handleSaveDepositMethodEdit(e, m.id);
                        }}
                        className="pt-3 border-t border-white/10 grid grid-cols-1 md:grid-cols-12 gap-4 items-start"
                      >
                        <div className="md:col-span-3 space-y-2">
                          <div className="w-24 h-24 rounded-2xl bg-[#12121F] border border-white/15 overflow-hidden flex items-center justify-center p-1">
                            {methodDraft.imageUrl.startsWith('data:') ||
                            methodDraft.imageUrl.startsWith('http') ||
                            methodDraft.imageUrl.startsWith('/src/') ||
                            methodDraft.imageUrl.startsWith('/assets/') ? (
                              <img
                                src={methodDraft.imageUrl}
                                alt={methodDraft.nameAr}
                                className="w-full h-full object-contain rounded-xl"
                              />
                            ) : methodDraft.imageUrl === 'icon:zap' ? (
                              <Zap className="w-8 h-8 text-fuchsia-300" />
                            ) : (
                              <Smartphone className="w-8 h-8 text-emerald-300" />
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/40 border border-[#8B5CF6]/50 text-[11px] text-white cursor-pointer">
                              <Upload className="w-3 h-3" />
                              <span>تغيير الصورة</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => {
                                  void handleFileUploadToSetter(e, (url) =>
                                    setMethodDraft((prev) =>
                                      prev ? { ...prev, imageUrl: url } : null
                                    )
                                  );
                                }}
                                className="sr-only"
                              />
                            </label>
                            <select
                              value={
                                methodDraft.imageUrl.startsWith('icon:')
                                  ? methodDraft.imageUrl
                                  : 'custom'
                              }
                              onChange={(e) => {
                                if (e.target.value !== 'custom') {
                                  setMethodDraft((prev) =>
                                    prev ? { ...prev, imageUrl: e.target.value } : null
                                  );
                                }
                              }}
                              className="h-7 px-2 rounded-lg bg-[#12121F] border border-white/15 text-[11px] text-white"
                            >
                              <option value="icon:smartphone">أيقونة محفظة</option>
                              <option value="icon:zap">أيقونة تحويل فوري</option>
                              <option value="icon:wallet">أيقونة عامة</option>
                              {!methodDraft.imageUrl.startsWith('icon:') && (
                                <option value="custom">صورة مخصصة</option>
                              )}
                            </select>
                          </div>
                        </div>

                        <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              اسم الطريقة
                            </label>
                            <input
                              type="text"
                              required
                              value={methodDraft.nameAr}
                              onChange={(e) =>
                                setMethodDraft({ ...methodDraft, nameAr: e.target.value })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              تسمية الحساب
                            </label>
                            <input
                              type="text"
                              required
                              value={methodDraft.accountLabelAr}
                              onChange={(e) =>
                                setMethodDraft({
                                  ...methodDraft,
                                  accountLabelAr: e.target.value,
                                })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              الرقم / الحساب المستلم
                            </label>
                            <input
                              type="text"
                              required
                              dir="ltr"
                              value={methodDraft.accountValue}
                              onChange={(e) =>
                                setMethodDraft({
                                  ...methodDraft,
                                  accountValue: e.target.value,
                                })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              الترتيب
                            </label>
                            <input
                              type="number"
                              value={methodDraft.sortOrder}
                              onChange={(e) =>
                                setMethodDraft({ ...methodDraft, sortOrder: e.target.value })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] text-slate-400 mb-1">
                              التعليمات للعميل
                            </label>
                            <input
                              type="text"
                              value={methodDraft.instructionsAr}
                              onChange={(e) =>
                                setMethodDraft({
                                  ...methodDraft,
                                  instructionsAr: e.target.value,
                                })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            />
                          </div>
                          <div className="sm:col-span-2 flex items-center gap-2">
                            <button
                              type="submit"
                              disabled={savingDepositMethod}
                              className="px-4 py-2 rounded-lg bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer"
                            >
                              {savingDepositMethod ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Exchange Rate Configuration */}
          <form
            onSubmit={handleSaveDepositSettings}
            className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-5 sm:p-6 space-y-5"
          >
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                إعدادات سعر الصرف بالمحفظة
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                يُستخدم سعر الصرف لحساب القيمة بالجنيه تلقائياً داخل المحفظة.
              </p>
            </div>

            <div className="max-w-xs">
              <label className="block text-xs text-slate-300 mb-1">
                سعر الدولار بالجنيه المصري (لكل $1)
              </label>
              <input
                type="number"
                min={1}
                step="1"
                dir="ltr"
                value={settingsDraft.egpExchangeRate}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    egpExchangeRate: e.target.value,
                  }))
                }
                className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-[#FACC15] font-mono-tabular font-bold text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingDepositSettings}
              className="shimmer-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingDepositSettings ? 'جاري الحفظ...' : 'حفظ سعر الصرف'}</span>
            </button>
          </form>

          {/* Manual Wallet Balance Adjustment by Platform ID */}
          <form
            onSubmit={handleManualWalletAdjust}
            className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-[#FACC15]/30 p-5 sm:p-6 space-y-4"
          >
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                تعديل رصيد محفظة عميل يدوياً عبر ID المنصة
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                أضف رصيداً مكافأة أو عدّل رصيد أي مستخدم مباشرة باستخدام معرفه (FY-...)
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                dir="ltr"
                required
                value={manualWalletCode}
                onChange={(e) => setManualWalletCode(e.target.value)}
                placeholder="ID مثل: FY-100001"
                className="h-11 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-sm"
              />
              <select
                value={manualWalletAction}
                onChange={(e) =>
                  setManualWalletAction(e.target.value === 'debit' ? 'debit' : 'credit')
                }
                className="h-11 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
              >
                <option value="credit">إضافة رصيد (+)</option>
                <option value="debit">خصم رصيد (-)</option>
              </select>
              <input
                type="number"
                dir="ltr"
                required
                min="0.01"
                step="0.01"
                value={manualWalletAmountDollars}
                onChange={(e) => setManualWalletAmountDollars(e.target.value)}
                placeholder="المبلغ بالدولار ($)"
                className="h-11 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-sm"
              />
              <input
                type="text"
                value={manualWalletReason}
                onChange={(e) => setManualWalletReason(e.target.value)}
                placeholder="السبب (اختياري)"
                className="h-11 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
              />
              <button
                type="submit"
                disabled={manualWalletBusy}
                className="shimmer-btn h-11 px-4 rounded-xl bg-[#FACC15] text-[#07070D] font-bold text-sm cursor-pointer disabled:opacity-50"
              >
                {manualWalletBusy ? 'جاري التنفيذ...' : 'تطبيق على المحفظة'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 2: APPS & PACKAGES + COIN VAULT */}
      {activeTab === 'catalog' && (
        <section className="space-y-6">
          {/* Platform Coin Vault / Agent Stock Overview */}
          <div className="shimmer-surface rounded-2xl bg-gradient-to-l from-[#221445]/90 via-[#151129]/95 to-[#110E1D] border border-[#FACC15]/35 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Coins className="w-5 h-5 text-[#FACC15] shrink-0" />
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    خزنة ومخزون الكوينز بالمنصة (شحن الوكيل المعتمد)
                  </h2>
                  <p className="text-xs text-slate-300">
                    أضف كميات الكوينز التي تشتريها من الوكيل لكل تطبيق؛ وعند تفعيل «حساب المخزون تلقائياً» تُخصم الكوينز فور كل عملية شراء وتُسترد تلقائياً عند الرفض.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {apps.map((app) => {
                const draftVal = stockAmountDrafts[app.id] ?? '';
                const busy = stockBusyAppId === app.id;
                return (
                  <div
                    key={`vault-${app.id}`}
                    className="rounded-xl bg-[#07070D]/85 border border-white/10 p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AppArtwork imageUrl={app.imageUrl} name={app.name} className="w-9 h-9" />
                        <div className="min-w-0">
                          <p className="font-display font-bold text-xs sm:text-sm text-white truncate">
                            {app.name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            المخزون الحالي:{' '}
                            <span className="font-mono-tabular font-bold text-[#FACC15]">
                              {formatNumber(app.coinStock)} {app.currencyUnit}
                            </span>
                          </p>
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          disabled={busy}
                          checked={app.trackStock}
                          onChange={(e) => {
                            void handleAppVaultAction(app.id, {
                              trackStock: e.target.checked,
                            });
                          }}
                        />
                        <span>خصم تلقائي</span>
                      </label>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        dir="ltr"
                        value={draftVal}
                        onChange={(e) =>
                          setStockAmountDrafts((prev) => ({
                            ...prev,
                            [app.id]: e.target.value,
                          }))
                        }
                        placeholder={`كمية ${app.currencyUnit}...`}
                        className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy || !Number(draftVal)}
                        onClick={() => {
                          void handleAppVaultAction(app.id, {
                            mode: 'add',
                            amount: Math.max(0, Math.round(Number(draftVal))),
                          });
                        }}
                        className="px-2.5 h-8 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-40"
                      >
                        + شحن من الوكيل
                      </button>
                      <button
                        type="button"
                        disabled={busy || draftVal.trim() === ''}
                        onClick={() => {
                          void handleAppVaultAction(app.id, {
                            mode: 'set',
                            amount: Math.max(0, Math.round(Number(draftVal))),
                          });
                        }}
                        className="px-2.5 h-8 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-slate-200 text-[11px] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40"
                      >
                        تعيين
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Verified App Accounts Directory (Name + Photo displayed when user clicks Verify) */}
          <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-emerald-400/30 p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  نظام التحقق بالاسم والصورة (عند الضغط على «تحقق»)
                </h2>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                يعمل البحث التلقائي بالاسم والصورة مباشرة على <strong className="text-white">TikTok</strong> فور كتابة اليوزر. ولباقي التطبيقات يمكنك إضافة حسابات العملاء هنا (رقم الـ ID + الاسم + الصورة) أو ربط رابط API التحقق التلقائي من زر «تعديل الاسم والصورة» بجانب أي تطبيق.
              </p>
            </div>

            <form
              onSubmit={handleSaveVerifiedAccount}
              className="rounded-xl bg-[#07070D]/90 border border-white/10 p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-400 mb-1">التطبيق</label>
                  <select
                    value={vaAppId}
                    onChange={(e) => setVaAppId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                  >
                    {apps.map((a) => (
                      <option key={`va-opt-${a.id}`} value={String(a.id)}>
                        {a.name} ({a.nameAr})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-400 mb-1">رقم الـ ID</label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={vaTargetUserId}
                    onChange={(e) => setVaTargetUserId(e.target.value)}
                    placeholder="مثال: 10293847"
                    className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-400 mb-1">اسم الشخص الظاهر</label>
                  <input
                    type="text"
                    required
                    value={vaDisplayName}
                    onChange={(e) => setVaDisplayName(e.target.value)}
                    placeholder="مثال: أحمد المنصور"
                    className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                  />
                </div>
                <div className="sm:col-span-3 flex items-center gap-2">
                  <label className="flex-1 h-9 px-3 rounded-lg bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/35 border border-[#8B5CF6]/45 text-xs text-white inline-flex items-center justify-center gap-1.5 cursor-pointer truncate">
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{vaAvatarUrl ? 'تم إرفاق صورة ✓' : 'صورة الشخص'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        void handleFileUploadToSetter(e, setVaAvatarUrl);
                      }}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={vaSaving}
                    className="h-9 px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#07070D] font-bold text-xs cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {vaSaving ? 'حفظ...' : 'إضافة'}
                  </button>
                </div>
              </div>
            </form>

            {verifiedAccounts.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-0.5">
                {verifiedAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="rounded-xl bg-[#07070D]/90 border border-white/10 p-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl overflow-hidden bg-white/10 border border-emerald-400/35 flex items-center justify-center shrink-0">
                        {acc.avatarUrl ? (
                          <img
                            src={acc.avatarUrl}
                            alt={acc.displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="font-display font-bold text-xs text-emerald-300">
                            {acc.displayName.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{acc.displayName}</p>
                        <p className="text-[11px] text-slate-400 truncate font-mono-tabular">
                          {acc.appName} · {acc.targetUserId}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={vaDeletingId === acc.id}
                      onClick={() => {
                        void handleDeleteVerifiedAccount(acc.id);
                      }}
                      aria-label="حذف السجل"
                      className="p-1.5 rounded-lg text-rose-300 hover:bg-rose-500/15 cursor-pointer shrink-0 disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-white">
              إدارة التطبيقات والصور والباقات
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={reorderingAppBusy}
                onClick={() => {
                  void handleNormalizeAppsOrder();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-xs font-semibold text-[#FACC15] cursor-pointer disabled:opacity-50"
              >
                <ListOrdered className="w-4 h-4" />
                <span>تنظيم الترتيب التلقائي (1..N)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddAppForm((v) => !v)}
                className="shimmer-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-sm font-semibold transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة تطبيق جديد</span>
              </button>
            </div>
          </div>

          {showAddAppForm && (
            <form
              onSubmit={handleCreateApp}
              className="shimmer-surface rounded-2xl bg-[#12121F]/95 border border-[#FACC15]/40 p-6 space-y-5"
            >
              <h3 className="font-display font-bold text-lg text-white">
                إضافة تطبيق جديد بصورتك واسمك الشخصي
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                {/* Upload Custom App Image */}
                <div className="md:col-span-3 space-y-2">
                  <label className="block text-xs text-slate-300 font-medium">
                    صورة / أيقونة التطبيق (من تصميمك)
                  </label>
                  <div className="w-28 h-28 rounded-2xl bg-[#07070D] border border-dashed border-purple-400/40 overflow-hidden flex items-center justify-center">
                    {newAppImageUrl ? (
                      <img
                        src={newAppImageUrl}
                        alt="معاينة أيقونة التطبيق"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="w-8 h-8 text-purple-300/60" />
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/40 border border-[#8B5CF6]/50 text-xs text-white cursor-pointer">
                      {uploadingImageKey === 'new-app-icon' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FACC15]" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {uploadingImageKey === 'new-app-icon' ? 'جاري تجهيز الصورة...' : 'رفع صورة'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingImageKey === 'new-app-icon'}
                        onChange={(e) => {
                          void handleFileUploadToSetter(e, setNewAppImageUrl, {
                            preset: 'icon',
                            key: 'new-app-icon',
                          });
                        }}
                        className="sr-only"
                      />
                    </label>
                    {newAppImageUrl && (
                      <button
                        type="button"
                        onClick={() => setNewAppImageUrl('')}
                        className="text-xs text-rose-300 hover:underline cursor-pointer"
                      >
                        مسح
                      </button>
                    )}
                  </div>
                </div>

                <div className="md:col-span-9 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        اسم التطبيق (اكتبه بطريقتك الشخصية - عربي أو إنجليزي)
                      </label>
                      <input
                        type="text"
                        required
                        value={newAppName}
                        onChange={(e) => setNewAppName(e.target.value)}
                        placeholder="مثال: ✦ YoHo Live VIP ✦ أو يلا لايف"
                        className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        الاسم الفرعي / الإضافي (اختياري)
                      </label>
                      <input
                        type="text"
                        value={newAppNameAr}
                        onChange={(e) => setNewAppNameAr(e.target.value)}
                        placeholder="مثال: شحن مباشر ومضمون"
                        className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">التصنيف</label>
                      <select
                        value={newAppCategory}
                        onChange={(e) =>
                          setNewAppCategory(
                            e.target.value === 'voice' ? 'voice' : 'live'
                          )
                        }
                        className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                      >
                        <option value="live">بث مباشر</option>
                        <option value="voice">دردشة صوتية</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        وحدة العملة
                      </label>
                      <input
                        type="text"
                        required
                        value={newAppCurrency}
                        onChange={(e) => setNewAppCurrency(e.target.value)}
                        placeholder="كوينز / ماس / ذهب"
                        className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        وصف التطبيق
                      </label>
                      <input
                        type="text"
                        value={newAppDesc}
                        onChange={(e) => setNewAppDesc(e.target.value)}
                        placeholder="شحن فوري ومباشر برقم الـ ID..."
                        className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        تعليمات العثور على ID
                      </label>
                      <input
                        type="text"
                        value={newAppIdHelper}
                        onChange={(e) => setNewAppIdHelper(e.target.value)}
                        placeholder="افتح ملفك الشخصي وانسخ رقم الـ ID..."
                        className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl bg-[#07070D]/80 border border-[#FACC15]/25 p-3.5">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        كمية الكوينز في التسعير
                      </label>
                      <input
                        type="number"
                        dir="ltr"
                        required
                        min={1}
                        value={newAppRateCoins}
                        onChange={(e) => setNewAppRateCoins(e.target.value)}
                        placeholder="10000"
                        className="w-full h-10 px-3 rounded-lg bg-[#12121F] border border-white/15 text-[#FACC15] font-mono-tabular text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        السعر المقابل بالدولار ($)
                      </label>
                      <input
                        type="number"
                        dir="ltr"
                        required
                        step="0.01"
                        min="0.01"
                        value={newAppRatePriceDollars}
                        onChange={(e) => setNewAppRatePriceDollars(e.target.value)}
                        placeholder="10.00"
                        className="w-full h-10 px-3 rounded-lg bg-[#12121F] border border-white/15 text-emerald-300 font-mono-tabular text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        أقل كمية للشحن
                      </label>
                      <input
                        type="number"
                        dir="ltr"
                        required
                        min={1}
                        value={newAppMinCoins}
                        onChange={(e) => setNewAppMinCoins(e.target.value)}
                        placeholder="100"
                        className="w-full h-10 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-sm"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={savingNewApp}
                  className="shimmer-btn px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-sm font-semibold cursor-pointer"
                >
                  {savingNewApp ? 'جاري الإضافة...' : 'إضافة التطبيق للمتجر'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddAppForm(false)}
                  className="px-4 py-2.5 rounded-xl border border-white/15 text-slate-300 text-sm cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          )}

          <div className="space-y-5">
            {apps.map((app, appIndex) => {
              const isEditingThisApp = editingAppId === app.id && appDraft !== null;
              const rateDraft = rateDrafts[app.id] ?? {
                rateCoins: String(app.rateCoins ?? 1000),
                ratePriceDollars: ((app.ratePriceCents ?? 100) / 100).toFixed(2),
                minCoins: String(app.minCoins ?? 100),
              };
              const previewRateCoins = Math.max(1, Math.round(Number(rateDraft.rateCoins) || 0));
              const previewRateCents = Math.max(
                1,
                Math.round((parseFloat(rateDraft.ratePriceDollars) || 0) * 100)
              );
              const sample10kCents = calculateCustomCoinsPriceCents(
                10000,
                previewRateCoins,
                previewRateCents
              );
              const savingRate = savingRateAppId === app.id;

              return (
                <div
                  key={app.id}
                  className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/8">
                    <div className="flex items-center gap-3.5">
                      <span className="font-mono-tabular text-xs font-extrabold px-2 py-1 rounded-lg bg-[#FACC15]/15 border border-[#FACC15]/40 text-[#FACC15] shrink-0">
                        #{app.sortOrder}
                      </span>
                      <AppArtwork
                        imageUrl={app.imageUrl}
                        name={app.name}
                        className="w-14 h-14"
                      />
                      <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h3 className="font-display text-lg font-bold text-white">
                            {app.name}
                          </h3>
                          <span className="text-xs text-slate-400">({app.nameAr})</span>
                          <span
                            className={`text-xs font-medium ${
                              app.isActive ? 'text-emerald-300' : 'text-amber-300'
                            }`}
                          >
                            {app.isActive ? 'مفعل' : 'متوقف مؤقتاً'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          الوحدة: {app.currencyUnit} · الترتيب: {app.sortOrder} · التسعير الحالي:{' '}
                          <span dir="ltr" className="font-mono-tabular text-[#FACC15] font-semibold">
                            {formatNumber(app.rateCoins)} = {formatPriceUsd(app.ratePriceCents)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center rounded-lg border border-white/12 bg-[#07070D] overflow-hidden">
                        <button
                          type="button"
                          disabled={reorderingAppBusy || appIndex === 0}
                          onClick={() => {
                            void handleReorderApp(app.id, 'up');
                          }}
                          title="تحريك للأعلى"
                          className="px-2 py-2 hover:bg-white/10 text-slate-200 cursor-pointer disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={reorderingAppBusy || appIndex === apps.length - 1}
                          onClick={() => {
                            void handleReorderApp(app.id, 'down');
                          }}
                          title="تحريك للأسفل"
                          className="px-2 py-2 hover:bg-white/10 text-slate-200 cursor-pointer border-r border-white/10 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => startEditingApp(app)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/35 border border-[#8B5CF6]/40 text-xs font-medium text-white cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{isEditingThisApp ? 'إغلاق التعديل' : 'تعديل الاسم والصورة'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleToggleApp(app);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/12 hover:border-white/25 text-xs font-medium text-slate-200 cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{app.isActive ? 'إيقاف' : 'تفعيل'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleDeleteApp(app);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-rose-500/30 hover:bg-rose-500/15 text-xs text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>

                  {/* Direct Coin-to-Price Rate Controller */}
                  <div className="rounded-xl bg-[#090A15]/95 border border-[#FACC15]/25 p-3.5 sm:p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FACC15]">
                        <Coins className="w-4 h-4" />
                        <span>معادلة التسعير الحر ({app.currencyUnit} مقابل السعر $)</span>
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono-tabular">
                        مثال للعميل: <strong className="text-white">10,000 {app.currencyUnit}</strong> ={' '}
                        <strong dir="ltr" className="text-emerald-300">
                          {formatPriceUsd(sample10kCents)}
                        </strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] text-slate-400 mb-1">
                          كمية الـ {app.currencyUnit}
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          min={1}
                          value={rateDraft.rateCoins}
                          onChange={(e) =>
                            setRateDrafts((prev) => ({
                              ...prev,
                              [app.id]: { ...rateDraft, rateCoins: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-[#FACC15] font-mono-tabular text-xs font-bold"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] text-slate-400 mb-1">
                          تساوي بالدولار ($)
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          step="0.01"
                          min="0.01"
                          value={rateDraft.ratePriceDollars}
                          onChange={(e) =>
                            setRateDrafts((prev) => ({
                              ...prev,
                              [app.id]: { ...rateDraft, ratePriceDollars: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-emerald-300 font-mono-tabular text-xs font-bold"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] text-slate-400 mb-1">
                          أقل كمية مسموحة
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          min={1}
                          value={rateDraft.minCoins}
                          onChange={(e) =>
                            setRateDrafts((prev) => ({
                              ...prev,
                              [app.id]: { ...rateDraft, minCoins: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          disabled={savingRate}
                          onClick={() => {
                            void handleSaveAppRate(app);
                          }}
                          className="w-full h-9 px-3 rounded-lg bg-[#FACC15] hover:bg-amber-300 text-[#07070D] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{savingRate ? 'حفظ...' : 'حفظ التسعير'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Edit Existing App Form (Name + Custom Image Upload) */}
                  {isEditingThisApp && appDraft && (
                    <form
                      onSubmit={(e) => {
                        void handleSaveAppEdit(e, app.id);
                      }}
                      className="rounded-xl bg-[#07070D]/90 border border-[#FACC15]/35 p-4 space-y-4"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                        <div className="md:col-span-3 flex flex-col items-start gap-2">
                          <AppArtwork
                            imageUrl={appDraft.imageUrl}
                            name={appDraft.name}
                            className="w-20 h-20"
                          />
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/40 border border-[#8B5CF6]/50 text-xs text-white cursor-pointer">
                            {uploadingImageKey === `app-edit-${app.id}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FACC15]" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {uploadingImageKey === `app-edit-${app.id}`
                                ? 'جاري ضغط الصورة...'
                                : 'تغيير الصورة'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingImageKey === `app-edit-${app.id}`}
                              onChange={(e) => {
                                void handleFileUploadToSetter(
                                  e,
                                  (url) =>
                                    setAppDraft((prev) =>
                                      prev ? { ...prev, imageUrl: url } : null
                                    ),
                                  {
                                    preset: 'icon',
                                    key: `app-edit-${app.id}`,
                                    onDone: () => setAppImageDirty(true),
                                  }
                                );
                              }}
                              className="sr-only"
                            />
                          </label>
                          {appImageDirty && (
                            <span className="text-[11px] font-medium text-emerald-300 leading-snug">
                              تم تجهيز الصورة الجديدة — اضغط «حفظ التعديلات» بالأسفل.
                            </span>
                          )}
                        </div>

                        <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              الاسم الرئيسي (بالشكل الذي تفضله)
                            </label>
                            <input
                              type="text"
                              required
                              value={appDraft.name}
                              onChange={(e) =>
                                setAppDraft({ ...appDraft, name: e.target.value })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              الاسم الفرعي
                            </label>
                            <input
                              type="text"
                              value={appDraft.nameAr}
                              onChange={(e) =>
                                setAppDraft({ ...appDraft, nameAr: e.target.value })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              الترتيب
                            </label>
                            <input
                              type="number"
                              value={appDraft.sortOrder}
                              onChange={(e) =>
                                setAppDraft({ ...appDraft, sortOrder: e.target.value })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              التصنيف
                            </label>
                            <select
                              value={appDraft.category}
                              onChange={(e) =>
                                setAppDraft({
                                  ...appDraft,
                                  category:
                                    e.target.value === 'voice' ? 'voice' : 'live',
                                })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            >
                              <option value="live">بث مباشر</option>
                              <option value="voice">دردشة صوتية</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              وحدة العملة
                            </label>
                            <input
                              type="text"
                              value={appDraft.currencyUnit}
                              onChange={(e) =>
                                setAppDraft({
                                  ...appDraft,
                                  currencyUnit: e.target.value,
                                })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              الوصف
                            </label>
                            <input
                              type="text"
                              value={appDraft.descriptionAr}
                              onChange={(e) =>
                                setAppDraft({
                                  ...appDraft,
                                  descriptionAr: e.target.value,
                                })
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] text-slate-400 mb-1">
                              رابط API التحقق التلقائي للاعب (HTTPS اختياري - يدعم {'{id}'})
                            </label>
                            <input
                              type="url"
                              dir="ltr"
                              value={appDraft.verifyEndpointUrl}
                              onChange={(e) =>
                                setAppDraft({
                                  ...appDraft,
                                  verifyEndpointUrl: e.target.value,
                                })
                              }
                              placeholder="https://api.example.com/check-player?id={id}"
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              مفتاح API السري {appDraft.hasVerifyApiKey ? '(محفوظ)' : '(اختياري)'}
                            </label>
                            <input
                              type="password"
                              dir="ltr"
                              value={appDraft.verifyApiKey}
                              onChange={(e) =>
                                setAppDraft({
                                  ...appDraft,
                                  verifyApiKey: e.target.value,
                                  clearVerifyApiKey: false,
                                })
                              }
                              placeholder={
                                appDraft.hasVerifyApiKey
                                  ? 'اتركه فارغاً للإبقاء على المفتاح الحالي'
                                  : 'Bearer / X-Api-Key'
                              }
                              className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={
                            savingAppId === app.id ||
                            uploadingImageKey === `app-edit-${app.id}`
                          }
                          className="px-4 py-2 rounded-lg bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                        >
                          {savingAppId === app.id && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          )}
                          <span>
                            {savingAppId === app.id ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                          </span>
                        </button>
                      </div>
                    </form>
                  )}

                  {addingPkgForAppId === app.id && (
                    <form
                      onSubmit={(e) => {
                        void handleCreatePackage(e, app.id);
                      }}
                      className="rounded-xl bg-[#07070D] border border-[#8B5CF6]/40 p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
                    >
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          عنوان الباقة
                        </label>
                        <input
                          type="text"
                          required
                          value={newPkgTitle}
                          onChange={(e) => setNewPkgTitle(e.target.value)}
                          placeholder="2,000 كوينز"
                          className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/12 text-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          الكمية الأساسية
                        </label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={newPkgCoins}
                          onChange={(e) => setNewPkgCoins(e.target.value)}
                          placeholder="2000"
                          className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/12 text-white font-mono-tabular text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          البونص المجاني
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={newPkgBonus}
                          onChange={(e) => setNewPkgBonus(e.target.value)}
                          placeholder="150"
                          className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/12 text-white font-mono-tabular text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          السعر ($)
                        </label>
                        <input
                          type="number"
                          required
                          step="0.01"
                          min="0.1"
                          value={newPkgPriceDollars}
                          onChange={(e) => setNewPkgPriceDollars(e.target.value)}
                          placeholder="4.99"
                          className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/12 text-white font-mono-tabular text-xs"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-slate-300 h-9 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newPkgPopular}
                          onChange={(e) => setNewPkgPopular(e.target.checked)}
                        />
                        <span>الأكثر طلباً</span>
                      </label>
                      <button
                        type="submit"
                        className="h-9 px-4 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold cursor-pointer"
                      >
                        إضافة وحفظ
                      </button>
                    </form>
                  )}

                  {/* Legacy Packages Collapsible Archive */}
                  <details className="rounded-xl bg-[#080912]/70 border border-white/8 p-3">
                    <summary className="flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 cursor-pointer select-none">
                      <span>الباقات الاختيارية القديمة ({app.packages.length}) — العرض للعميل الآن بنظام الكمية المفتوحة</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setAddingPkgForAppId(
                            addingPkgForAppId === app.id ? null : app.id
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/12 text-[11px] text-white cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>إضافة باقة</span>
                      </button>
                    </summary>

                    <div className="mt-3 w-full max-w-full overflow-x-auto">
                      <table className="w-full text-right text-xs sm:text-sm">
                        <thead className="text-xs text-slate-400 border-b border-white/8">
                          <tr>
                            <th className="py-2.5 px-3 font-medium">اسم الباقة</th>
                            <th className="py-2.5 px-3 font-medium">البونص</th>
                            <th className="py-2.5 px-3 font-medium">السعر ($)</th>
                            <th className="py-2.5 px-3 font-medium">مميز</th>
                            <th className="py-2.5 px-3 font-medium">الحالة</th>
                            <th className="py-2.5 px-3 font-medium">إجراءات</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/6">
                          {app.packages.map((pkg) => {
                            const draft = pkgDrafts[pkg.id] ?? {
                              title: pkg.title,
                              priceDollars: (pkg.priceCents / 100).toFixed(2),
                              bonusCoins: String(pkg.bonusCoins),
                            };
                            const busy = savingPkgId === pkg.id;

                            return (
                              <tr key={pkg.id}>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="text"
                                    value={draft.title}
                                    onChange={(e) =>
                                      setPkgDrafts((prev) => ({
                                        ...prev,
                                        [pkg.id]: { ...draft, title: e.target.value },
                                      }))
                                    }
                                    className="h-9 px-2.5 rounded-lg bg-[#07070D] border border-white/10 text-white text-xs w-36"
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    min={0}
                                    value={draft.bonusCoins}
                                    onChange={(e) =>
                                      setPkgDrafts((prev) => ({
                                        ...prev,
                                        [pkg.id]: {
                                          ...draft,
                                          bonusCoins: e.target.value,
                                        },
                                      }))
                                    }
                                    className="h-9 px-2.5 rounded-lg bg-[#07070D] border border-white/10 text-[#FACC15] font-mono-tabular text-xs w-20"
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0.1"
                                    value={draft.priceDollars}
                                    onChange={(e) =>
                                      setPkgDrafts((prev) => ({
                                        ...prev,
                                        [pkg.id]: {
                                          ...draft,
                                          priceDollars: e.target.value,
                                        },
                                      }))
                                    }
                                    className="h-9 px-2.5 rounded-lg bg-[#07070D] border border-white/10 text-white font-mono-tabular text-xs w-20"
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      void handleTogglePackageField(pkg, {
                                        isPopular: !pkg.isPopular,
                                      });
                                    }}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs cursor-pointer ${
                                      pkg.isPopular
                                        ? 'text-[#FACC15] bg-[#FACC15]/10'
                                        : 'text-slate-500 hover:text-slate-300'
                                    }`}
                                  >
                                    <Star className="w-3.5 h-3.5" />
                                    <span>{pkg.isPopular ? 'مميز' : 'عادي'}</span>
                                  </button>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span
                                    className={
                                      pkg.isActive ? 'text-emerald-300' : 'text-amber-300'
                                    }
                                  >
                                    {pkg.isActive ? 'نشطة' : 'متوقفة'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        void handleSavePackage(pkg);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/35 border border-[#8B5CF6]/40 text-white text-xs cursor-pointer disabled:opacity-50"
                                    >
                                      <Save className="w-3.5 h-3.5" />
                                      <span>حفظ</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        void handleTogglePackageField(pkg, {
                                          isActive: !pkg.isActive,
                                        });
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg border border-white/12 hover:border-white/30 text-slate-300 text-xs cursor-pointer disabled:opacity-50"
                                    >
                                      {pkg.isActive ? 'إيقاف' : 'تفعيل'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      aria-label="حذف الباقة"
                                      onClick={() => {
                                        void handleDeletePackage(pkg);
                                      }}
                                      className="p-1.5 rounded-lg border border-rose-500/25 hover:bg-rose-500/15 text-rose-300 cursor-pointer disabled:opacity-50"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: APPEARANCE, BANNERS & SETTINGS */}
      {activeTab === 'appearance' && (
        <section className="space-y-8">
          {/* Banners Manager */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  إدارة البنرات والعروض المتحركة
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  أضف بنرات للعروض والخصومات مع صور من تصميمك أو احذف/أخفِ أي بنر فوراً
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddBannerForm((v) => !v)}
                className="shimmer-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة بنر جديد</span>
              </button>
            </div>

            {showAddBannerForm && (
              <form
                onSubmit={handleCreateBanner}
                className="shimmer-surface rounded-2xl bg-[#12121F]/95 border border-[#FACC15]/40 p-6 space-y-4"
              >
                <h3 className="font-display font-bold text-base text-white">
                  إنشاء بنر عرض جديد
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  <div className="md:col-span-4 space-y-2">
                    <label className="block text-xs text-slate-300">
                      صورة البنر (من تصميمك - مقاس عرضي 16:9)
                    </label>
                    <div className="w-full h-32 rounded-xl bg-[#07070D] border border-dashed border-purple-400/40 overflow-hidden flex items-center justify-center">
                      {newBannerImageUrl ? (
                        <img
                          src={newBannerImageUrl}
                          alt="معاينة البنر"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs text-slate-500">
                          سيستخدم التصميم الافتراضي إذا لم ترفع صورة
                        </span>
                      )}
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/40 border border-[#8B5CF6]/50 text-xs text-white cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>رفع صورة بنر</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          void handleFileUploadToSetter(e, setNewBannerImageUrl, {
                            preset: 'banner',
                            key: 'new-banner',
                          });
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        عنوان البنر الرئيسي
                      </label>
                      <input
                        type="text"
                        required
                        value={newBannerTitle}
                        onChange={(e) => setNewBannerTitle(e.target.value)}
                        placeholder="مثال: عرض الجمعة الذهبية — بونص +20%"
                        className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        الشارة العلوية (Badge)
                      </label>
                      <input
                        type="text"
                        value={newBannerBadge}
                        onChange={(e) => setNewBannerBadge(e.target.value)}
                        placeholder="عرض حصري"
                        className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        النص الفرعي
                      </label>
                      <input
                        type="text"
                        value={newBannerSubtitle}
                        onChange={(e) => setNewBannerSubtitle(e.target.value)}
                        placeholder="شحن فوري لجميع الباقات طوال اليوم"
                        className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1">
                        نوع الوجهة عند الضغط على البنر
                      </label>
                      <select
                        value={newBannerTargetType}
                        onChange={(e) =>
                          setNewBannerTargetType(e.target.value as BannerTargetType)
                        }
                        className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                      >
                        <option value="apps">صفحة جميع التطبيقات</option>
                        <option value="app">تطبيق شحن محدد</option>
                        <option value="wallet">صفحة المحفظة والإيداع</option>
                        <option value="contact">صفحة الشكاوى والدعم</option>
                        <option value="section">قسم إضافي بالواجهة</option>
                        <option value="url">رابط خارجي (https)</option>
                      </select>
                    </div>
                    {newBannerTargetType === 'app' && (
                      <div className="sm:col-span-2">
                        <label className="block text-xs text-slate-300 mb-1">
                          اختر التطبيق المستهدف
                        </label>
                        <select
                          value={newBannerTargetSlug}
                          onChange={(e) => setNewBannerTargetSlug(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                        >
                          <option value="">اختر التطبيق...</option>
                          {apps.map((a) => (
                            <option key={a.id} value={a.slug}>
                              {a.name} ({a.nameAr})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {newBannerTargetType === 'section' && (
                      <div className="sm:col-span-2">
                        <label className="block text-xs text-slate-300 mb-1">
                          اختر القسم الإضافي المستهدف
                        </label>
                        <select
                          value={newBannerTargetUrl}
                          onChange={(e) => setNewBannerTargetUrl(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                        >
                          <option value="">اختر القسم...</option>
                          {customSections.map((sec) => (
                            <option key={sec.id} value={`/section/${sec.id}`}>
                              {sec.titleAr}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {newBannerTargetType === 'url' && (
                      <div className="sm:col-span-2">
                        <label className="block text-xs text-slate-300 mb-1">
                          الرابط الخارجي (https://)
                        </label>
                        <input
                          type="url"
                          dir="ltr"
                          value={newBannerTargetUrl}
                          onChange={(e) => setNewBannerTargetUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white font-mono-tabular text-sm"
                        />
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingBanner}
                    className="shimmer-btn px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-sm font-semibold cursor-pointer"
                  >
                    {savingBanner ? 'جاري الإضافة...' : 'نشر البنر'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddBannerForm(false)}
                    className="px-4 py-2.5 rounded-xl border border-white/15 text-slate-300 text-sm cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {banners.map((b) => {
                const isEditing = editingBannerId === b.id && bannerDraft !== null;
                return (
                  <div
                    key={b.id}
                    className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-4 space-y-4"
                  >
                    <div className="flex items-start gap-4">
                      <img
                        src={b.imageUrl}
                        alt={b.title}
                        className="w-28 h-20 rounded-xl object-cover border border-white/10 shrink-0 bg-[#07070D]"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#FACC15]">
                            {b.badge}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              b.isActive ? 'text-emerald-300' : 'text-amber-300'
                            }`}
                          >
                            {b.isActive ? 'ظاهر' : 'مخفي'}
                          </span>
                        </div>
                        <h3 className="font-display font-bold text-sm text-white truncate">
                          {b.title}
                        </h3>
                        <p className="text-xs text-slate-400 truncate">{b.subtitle}</p>
                      </div>
                    </div>

                    {isEditing && bannerDraft && (
                      <form
                        onSubmit={(e) => {
                          void handleSaveBannerEdit(e, b.id);
                        }}
                        className="rounded-xl bg-[#07070D] border border-white/10 p-3.5 space-y-3"
                      >
                        <input
                          type="text"
                          required
                          value={bannerDraft.title}
                          onChange={(e) =>
                            setBannerDraft({ ...bannerDraft, title: e.target.value })
                          }
                          placeholder="عنوان البنر"
                          className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                        />
                        <input
                          type="text"
                          value={bannerDraft.subtitle}
                          onChange={(e) =>
                            setBannerDraft({ ...bannerDraft, subtitle: e.target.value })
                          }
                          placeholder="النص الفرعي"
                          className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={bannerDraft.badge}
                            onChange={(e) =>
                              setBannerDraft({ ...bannerDraft, badge: e.target.value })
                            }
                            placeholder="الشارة"
                            className="h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                          />
                          <select
                            value={bannerDraft.targetType}
                            onChange={(e) =>
                              setBannerDraft({
                                ...bannerDraft,
                                targetType: e.target.value as BannerTargetType,
                              })
                            }
                            className="h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                          >
                            <option value="apps">صفحة التطبيقات</option>
                            <option value="app">تطبيق محدد</option>
                            <option value="wallet">المحفظة والإيداع</option>
                            <option value="contact">الشكاوى والتواصل</option>
                            <option value="section">قسم إضافي</option>
                            <option value="url">رابط خارجي</option>
                          </select>
                        </div>
                        {bannerDraft.targetType === 'app' && (
                          <select
                            value={bannerDraft.targetAppSlug}
                            onChange={(e) =>
                              setBannerDraft({
                                ...bannerDraft,
                                targetAppSlug: e.target.value,
                              })
                            }
                            className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                          >
                            <option value="">اختر التطبيق...</option>
                            {apps.map((a) => (
                              <option key={a.id} value={a.slug}>
                                {a.name}
                              </option>
                            ))}
                          </select>
                        )}
                        {bannerDraft.targetType === 'section' && (
                          <select
                            value={bannerDraft.targetUrl}
                            onChange={(e) =>
                              setBannerDraft({
                                ...bannerDraft,
                                targetUrl: e.target.value,
                              })
                            }
                            className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                          >
                            <option value="">اختر القسم...</option>
                            {customSections.map((sec) => (
                              <option key={sec.id} value={`/section/${sec.id}`}>
                                {sec.titleAr}
                              </option>
                            ))}
                          </select>
                        )}
                        {bannerDraft.targetType === 'url' && (
                          <input
                            type="url"
                            dir="ltr"
                            value={bannerDraft.targetUrl}
                            onChange={(e) =>
                              setBannerDraft({
                                ...bannerDraft,
                                targetUrl: e.target.value,
                              })
                            }
                            placeholder="https://..."
                            className="w-full h-9 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                          />
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 text-xs text-white cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            <span>تغيير الصورة</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                void handleFileUploadToSetter(
                                  e,
                                  (url) =>
                                    setBannerDraft((prev) =>
                                      prev ? { ...prev, imageUrl: url } : null
                                    ),
                                  { preset: 'banner', key: `banner-${b.id}` }
                                );
                              }}
                              className="sr-only"
                            />
                          </label>
                          <button
                            type="submit"
                            disabled={savingBanner}
                            className="px-3.5 py-1.5 rounded-lg bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer"
                          >
                            حفظ
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-white/8 text-xs">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditingBanner(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 text-white cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{isEditing ? 'إغلاق' : 'تعديل'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void handleToggleBanner(b);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/12 text-slate-300 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{b.isActive ? 'إخفاء' : 'إظهار'}</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void handleDeleteBanner(b.id);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Frames, Luxury Outer Cards, WhatsApp Hub & Custom Sections */}
          <AdminFramesSectionsPanel
            appFrames={appFrames}
            apps={apps}
            customSections={customSections}
            settings={overviewSettings}
            getToken={getToken}
            onRefresh={async () => {
              await fetchOverview();
              onCatalogUpdated();
            }}
            onNotify={notify}
            onError={setError}
          />

          {/* Storefront Announcement & Entry Card Settings */}
          <form
            onSubmit={handleSaveSettings}
            className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-6 space-y-6"
          >
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                إعدادات الواجهة الرئيسية
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                تحكم في الشريط الإعلاني وبطاقة «شحن تطبيقات» في الصفحة الرئيسية
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 space-y-2">
                <label className="block text-xs text-slate-300 font-medium">
                  صورة بطاقة الدخول («شحن تطبيقات»)
                </label>
                <div className="w-full h-44 rounded-xl bg-[#07070D] border border-white/12 overflow-hidden">
                  {settingsDraft.entryCardImageUrl && (
                    <img
                      src={settingsDraft.entryCardImageUrl}
                      alt="صورة بطاقة الدخول"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/40 border border-[#8B5CF6]/50 text-xs text-white cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>تغيير صورة بطاقة الدخول</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      void handleFileUploadToSetter(
                        e,
                        (url) =>
                          setSettingsDraft((prev) => ({ ...prev, entryCardImageUrl: url })),
                        { preset: 'banner', key: 'entry-card' }
                      );
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="lg:col-span-8 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-slate-300 font-medium">
                      نص الشريط الإعلاني المضيء
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsDraft.announcementEnabled}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            announcementEnabled: e.target.checked,
                          }))
                        }
                      />
                      <span>إظهار الشريط في الرئيسية</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={settingsDraft.announcementText}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        announcementText: e.target.value,
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">
                      عنوان بطاقة الدخول
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.entryCardTitle}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          entryCardTitle: e.target.value,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">
                      الوصف الفرعي لبطاقة الدخول
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.entryCardSubtitle}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          entryCardSubtitle: e.target.value,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="shimmer-btn px-6 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-semibold text-sm cursor-pointer"
            >
              {savingSettings ? 'جاري الحفظ...' : 'حفظ إعدادات الواجهة'}
            </button>
          </form>
        </section>
      )}

      {/* TAB 4: DEDICATED MUSIC, AUDIO & VISUAL EFFECTS */}
      {activeTab === 'music' && (
        <section className="space-y-6">
          <form
            onSubmit={handleSaveMusicSettings}
            className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-5 sm:p-6 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#FACC15]/15 border border-[#FACC15]/35 flex items-center justify-center shrink-0">
                  <Music className="w-5 h-5 text-[#FACC15]" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    التحكم بموسيقى المنصة والمؤثرات البصرية
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    غيّر الموسيقى أو ارفع ملفك الصوتي (MP3) أو احذفها نهائياً وتحكم بمستوى الصوت وتساقط الجواهر
                  </p>
                </div>
              </div>

              {settingsDraft.musicMode !== 'none' && (
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => {
                    void handleDeleteMusicCompletely();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-semibold cursor-pointer self-start sm:self-auto"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف الموسيقى نهائياً</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-xl bg-[#07070D]/80 border border-white/10 p-4 sm:p-5 space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-300 font-semibold">
                    مصدر الموسيقى في المنصة
                  </label>
                  <select
                    value={settingsDraft.musicMode}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        musicMode: e.target.value as MusicMode,
                      }))
                    }
                    className="w-full h-11 px-3 rounded-xl bg-[#12121F] border border-white/15 text-white text-sm"
                  >
                    <option value="none">بدون موسيقى (معطّلة / محذوفة)</option>
                    <option value="preset">نغمات هادئة مدمجة</option>
                    <option value="custom_file">رفع ملف صوتي من جهازك (MP3 / WAV / M4A)</option>
                    <option value="custom_url">رابط صوتي خارجي (HTTPS)</option>
                  </select>
                </div>

                {settingsDraft.musicMode === 'none' && (
                  <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-slate-300">
                    الموسيقى معطلة حالياً ولن تعمل عند فتح المنصة، كما يختفي زر الصوت من الشريط العلوي.
                  </div>
                )}

                {settingsDraft.musicMode === 'preset' && (
                  <div className="space-y-2.5">
                    <label className="block text-xs text-slate-400">
                      اختر النغمة المناسبة:
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={settingsDraft.musicPreset}
                        onChange={(e) => {
                          const nextPreset = e.target.value as MusicPreset;
                          setSettingsDraft((prev) => ({
                            ...prev,
                            musicPreset: nextPreset,
                          }));
                          ambientMusic.applySettings({
                            musicMode: 'preset',
                            musicPreset: nextPreset,
                            musicUrl: null,
                            hasCustomMusicFile: false,
                            musicVolume: settingsDraft.musicVolume,
                          });
                        }}
                        className="flex-1 h-10 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs sm:text-sm"
                      >
                        <option value="warm_piano">بيانو دافئ وهادئ</option>
                        <option value="luxury_lounge">لاونج فخم وناعم</option>
                        <option value="gentle_harp">قيثارة ناعمة مريحة</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          ambientMusic.applySettings({
                            musicMode: 'preset',
                            musicPreset: settingsDraft.musicPreset,
                            musicUrl: null,
                            hasCustomMusicFile: false,
                            musicVolume: settingsDraft.musicVolume,
                          });
                          void ambientMusic.play();
                        }}
                        className="px-3.5 h-10 rounded-lg bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/40 border border-[#8B5CF6]/50 text-xs font-semibold text-white cursor-pointer shrink-0"
                      >
                        تجربة
                      </button>
                    </div>
                  </div>
                )}

                {settingsDraft.musicMode === 'custom_file' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/40 border border-[#8B5CF6]/50 text-xs font-semibold text-white cursor-pointer">
                        <Upload className="w-4 h-4" />
                        <span>رفع ملف صوتي (MP3 / WAV / M4A)</span>
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.webm,.flac"
                          onChange={(e) => {
                            void handleAudioFileSelected(e);
                          }}
                          className="sr-only"
                        />
                      </label>
                      {(pendingMusicFileData || settingsDraft.hasCustomMusicFile) && (
                        <button
                          type="button"
                          onClick={() => {
                            void handlePreviewCurrentAudio();
                          }}
                          className="px-3.5 py-2.5 rounded-xl bg-[#FACC15]/15 hover:bg-[#FACC15]/25 border border-[#FACC15]/45 text-xs font-semibold text-[#FACC15] cursor-pointer shrink-0"
                        >
                          تجربة الصوت
                        </button>
                      )}
                    </div>
                    {(settingsDraft.musicFileName || settingsDraft.hasCustomMusicFile) && (
                      <p className="text-xs text-emerald-300 font-medium">
                        الملف الحالي: {settingsDraft.musicFileName || 'ملف صوتي محفوظ'}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-400">
                      الحد الأقصى لحجم الملف الصوتي 4.2 ميجابايت (MP3 / M4A / WAV / OGG / AAC).
                    </p>
                  </div>
                )}

                {settingsDraft.musicMode === 'custom_url' && (
                  <div className="space-y-2">
                    <label className="block text-xs text-slate-400">
                      رابط الملف الصوتي المباشر (MP3/OGG)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="url"
                        dir="ltr"
                        value={settingsDraft.musicUrl}
                        onChange={(e) =>
                          setSettingsDraft((prev) => ({
                            ...prev,
                            musicUrl: e.target.value,
                          }))
                        }
                        placeholder="https://example.com/music.mp3"
                        className="flex-1 h-10 px-3 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void handlePreviewCurrentAudio();
                        }}
                        className="px-3.5 h-10 rounded-lg bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/40 border border-[#8B5CF6]/50 text-xs font-semibold text-white cursor-pointer shrink-0"
                      >
                        تجربة
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#07070D]/80 border border-white/10 p-4 sm:p-5 space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-semibold inline-flex items-center gap-1.5">
                      <Volume2 className="w-4 h-4 text-[#FACC15]" />
                      <span>مستوى صوت الموسيقى الافتراضي</span>
                    </span>
                    <span className="font-mono-tabular font-bold text-[#FACC15] text-sm">
                      {settingsDraft.musicVolume}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={settingsDraft.musicVolume}
                    onChange={(e) => {
                      const vol = Number(e.target.value);
                      setSettingsDraft((prev) => ({ ...prev, musicVolume: vol }));
                      ambientMusic.applySettings({
                        musicMode: settingsDraft.musicMode,
                        musicPreset: settingsDraft.musicPreset,
                        musicUrl: settingsDraft.musicUrl || null,
                        hasCustomMusicFile:
                          settingsDraft.hasCustomMusicFile || Boolean(pendingMusicFileData),
                        previewDataUrl: pendingMusicFileData,
                        musicVolume: vol,
                        updatedAt: overviewSettings?.updatedAt,
                      });
                    }}
                    className="w-full accent-[#FACC15] cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>صامت 0%</span>
                    <span>متوسط 50%</span>
                    <span>عالي 100%</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/10">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsDraft.fallingGemsEnabled}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          fallingGemsEnabled: e.target.checked,
                        }))
                      }
                      className="mt-1"
                    />
                    <span className="space-y-0.5">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        <Coins className="w-3.5 h-3.5 text-[#A78BFA]" />
                        <span>تفعيل تساقط الجواهر والكوينز في الخلفية</span>
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        حركة ناعمة وشفافة لجواهر وكوينز صغيرة من الأعلى للأسفل دون التأثير على وضوح النصوص.
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {musicNotice && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center justify-between gap-2 ${
                  musicNotice.type === 'error'
                    ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                    : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                }`}
              >
                <span>{musicNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setMusicNotice(null)}
                  className="p-1 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={savingSettings}
                className="shimmer-btn inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{savingSettings ? 'جاري الحفظ...' : 'حفظ إعدادات الموسيقى والصوت'}</span>
              </button>

              {settingsDraft.musicMode !== 'none' && (
                <button
                  type="button"
                  onClick={() => ambientMusic.pause()}
                  className="px-4 py-2.5 rounded-xl border border-white/15 hover:border-white/30 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  إيقاف المعاينة مؤقتاً
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      {/* TAB 4: USERS, PLATFORM IDS & BAN MANAGEMENT */}
      {activeTab === 'customers' && (
        <section className="space-y-6">
          {/* Security & Customer Password Recovery Notice */}
          <div className="rounded-2xl bg-purple-500/10 border border-purple-400/25 p-4 flex items-start gap-3 text-xs sm:text-sm text-purple-100">
            <ShieldCheck className="w-5 h-5 text-[#FACC15] shrink-0 mt-0.5" />
            <div className="space-y-1 leading-relaxed">
              <p className="font-bold text-white">
                استعادة دخول العملاء بأمان (بدون حفظ كلمات مرور نصية)
              </p>
              <p className="text-slate-300 text-xs">
                حمايةً لحسابات عملائك، لا تُحفظ كلمات المرور بصيغة نصية ظاهرة في النظام. إذا نسي أي عميل كلمة مروره وتواصل معك، اضغط زر <strong className="text-[#FACC15]">«كلمة مرور مؤقتة»</strong> بجانب اسمه لإصدار كلمة مرور مؤقتة جديدة فوراً وإرسالها له.
              </p>
            </div>
          </div>

          {/* Quick Ban by User Platform ID */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!banTargetIdInput.trim()) return;
              void handleApplyBan({
                platformCode: banTargetIdInput.trim(),
                duration: banDurationSelect,
                reason: banReasonInput.trim(),
              });
            }}
            className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-rose-500/30 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <Ban className="w-5 h-5 text-rose-400 shrink-0" />
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  حظر مستخدم عبر معرف المنصة (ID)
                </h2>
                <p className="text-xs text-slate-400">
                  أدخل رقم ID المستخدم (مثل FY-100001 أو الأرقام فقط) واختر مدة الحظر المطلوبة
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                dir="ltr"
                required
                value={banTargetIdInput}
                onChange={(e) => setBanTargetIdInput(e.target.value)}
                placeholder="مثال: FY-100002"
                className="h-11 px-3.5 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-sm"
              />
              <select
                value={banDurationSelect}
                onChange={(e) =>
                  setBanDurationSelect(
                    e.target.value as Exclude<BanDuration, 'unban'>
                  )
                }
                className="h-11 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
              >
                {BAN_DURATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={banReasonInput}
                onChange={(e) => setBanReasonInput(e.target.value)}
                placeholder="سبب الحظر (اختياري)"
                className="h-11 px-3.5 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
              />
              <button
                type="submit"
                disabled={banningBusy}
                className="h-11 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Ban className="w-4 h-4" />
                <span>{banningBusy ? 'جاري التنفيذ...' : 'تنفيذ الحظر'}</span>
              </button>
            </div>
          </form>

          {/* Search & Filter Users */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={userSearchQuery}
              onChange={(e) => setUserSearchQuery(e.target.value)}
              placeholder="بحث بـ ID المستخدم أو الاسم أو البريد الإلكتروني..."
              className="h-11 px-4 rounded-xl bg-[#12121F] border border-purple-400/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FACC15]/60 sm:w-80"
            />
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#12121F] border border-white/10 self-start">
              {(
                [
                  ['all', 'الكل'],
                  ['active', 'النشطون'],
                  ['banned', 'المحظورون'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setUserBanFilter(key)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    userBanFilter === key
                      ? 'bg-[#8B5CF6] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 overflow-hidden w-full min-w-0">
            {filteredCustomers.length === 0 ? (
              <div className="p-12 text-center space-y-2 text-slate-400 text-sm">
                <Users className="w-8 h-8 mx-auto text-purple-300/60" />
                <p>لا يوجد مستخدمون مطابقون للبحث الحالي.</p>
              </div>
            ) : (
              <div className="w-full max-w-full overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-[#07070D]/70 text-xs text-slate-400 border-b border-white/8">
                    <tr>
                      <th className="py-3.5 px-4 font-medium">ID المنصة</th>
                      <th className="py-3.5 px-4 font-medium">الاسم والبريد</th>
                      <th className="py-3.5 px-4 font-medium">رصيد المحفظة</th>
                      <th className="py-3.5 px-4 font-medium">الدور</th>
                      <th className="py-3.5 px-4 font-medium">حالة الحساب</th>
                      <th className="py-3.5 px-4 font-medium">الطلبات</th>
                      <th className="py-3.5 px-4 font-medium">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {filteredCustomers.map((c) => {
                      const canBanThisUser =
                        !c.isOwner &&
                        c.id !== profile?.id &&
                        (adminTeam?.currentUserIsOwner || c.role !== 'admin');

                      return (
                        <tr key={c.id} className="hover:bg-white/[0.02]">
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {c.platformCode ? (
                              <button
                                type="button"
                                onClick={() => handleCopyCode(c.platformCode!)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#07070D] border border-[#FACC15]/35 text-xs font-mono-tabular font-bold text-[#FACC15] cursor-pointer hover:border-[#FACC15]"
                              >
                                <span dir="ltr">{c.platformCode}</span>
                                {copiedUserCode === c.platformCode ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3 text-slate-400" />
                                )}
                              </button>
                            ) : (
                              <span className="text-xs text-slate-500">-</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="text-white font-medium">
                              {c.displayName || 'مستخدم'}
                            </div>
                            <div className="text-xs text-slate-400 font-mono-tabular">
                              {c.email}
                            </div>
                          </td>
                          <td
                            dir="ltr"
                            className="py-3.5 px-4 font-mono-tabular font-bold text-[#FACC15] whitespace-nowrap"
                          >
                            {formatPriceUsd(c.walletBalanceCents ?? 0)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={
                                c.isOwner
                                  ? 'text-[#FACC15] font-bold text-xs'
                                  : c.role === 'admin'
                                    ? 'text-[#A78BFA] font-semibold text-xs'
                                    : 'text-slate-300 text-xs'
                              }
                            >
                              {c.isOwner
                                ? 'مالك المنصة'
                                : c.role === 'admin'
                                  ? 'مدير'
                                  : 'عميل'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                            {c.isBanned ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>
                                    {c.bannedUntil
                                      ? `محظور حتى ${formatDateTimeAr(c.bannedUntil)}`
                                      : 'حظر دائم'}
                                  </span>
                                </span>
                                {c.banReason && (
                                  <p className="text-[11px] text-rose-200/70">
                                    {c.banReason}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-emerald-300 font-medium">نشط</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono-tabular text-white">
                            {formatNumber(c.ordersCount)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {!canBanThisUser ? (
                              <span className="text-xs text-slate-500">محمي</span>
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetPwModalUser(c);
                                    setResetPwCustomInput('');
                                    setIssuedTempPwResult(null);
                                    setCopiedTempPw(false);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8B5CF6]/18 hover:bg-[#8B5CF6]/30 border border-[#8B5CF6]/45 text-purple-200 text-xs font-semibold cursor-pointer"
                                >
                                  <KeyRound className="w-3.5 h-3.5 text-[#FACC15]" />
                                  <span>كلمة مرور مؤقتة</span>
                                </button>

                                {c.isBanned ? (
                                  <button
                                    type="button"
                                    disabled={banningBusy}
                                    onClick={() => {
                                      void handleApplyBan({
                                        targetUserId: c.id,
                                        duration: 'unban',
                                      });
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold cursor-pointer"
                                  >
                                    <Unlock className="w-3.5 h-3.5" />
                                    <span>فك الحظر</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBanModalUser(c);
                                      setModalBanDuration('1w');
                                      setModalBanReason('');
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-semibold cursor-pointer"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>حظر المستخدم</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB: CUSTOMER SUPPORT TICKETS & COMPLAINTS */}
      {activeTab === 'support' && (
        <section className="space-y-6">
          <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <MessageSquareText className="w-5 h-5 text-[#FACC15]" />
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  صندوق الشكاوى والرسائل الواردة
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-400">
                تصل هنا كل شكاوى واستفسارات العملاء مع رقم الطلب وبيانات التواصل، ويصل الرد للعميل عبر جرس الإشعارات فوراً.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#07070D] border border-white/10 self-start">
              {(
                [
                  ['all', `الكل (${supportTickets.length})`],
                  ['open', `مفتوحة (${supportTickets.filter((t) => t.status === 'open').length})`],
                  ['replied', `تم الرد (${supportTickets.filter((t) => t.status === 'replied').length})`],
                  ['closed', `مغلقة (${supportTickets.filter((t) => t.status === 'closed').length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTicketFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    ticketFilter === key
                      ? 'bg-[#8B5CF6] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredTickets.length === 0 ? (
            <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-10 text-center text-sm text-slate-400">
              لا توجد شكاوى أو رسائل مطابقة للتصفية الحالية.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredTickets.map((ticket) => {
                const statusBadge =
                  ticket.status === 'open'
                    ? 'bg-amber-500/20 text-[#FACC15] border-amber-400/40'
                    : ticket.status === 'replied'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                      : 'bg-slate-500/20 text-slate-300 border-white/15';
                const statusLabel =
                  ticket.status === 'open'
                    ? 'جديدة بانتظار الرد'
                    : ticket.status === 'replied'
                      ? 'تم الرد عليها'
                      : 'مغلقة';

                return (
                  <div
                    key={ticket.id}
                    className={`shimmer-surface rounded-2xl bg-[#12121F]/90 border p-5 space-y-4 ${
                      ticket.status === 'open'
                        ? 'border-amber-400/45'
                        : 'border-purple-400/20'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            dir="ltr"
                            className="font-mono-tabular text-xs font-bold px-2.5 py-0.5 rounded-md bg-white/8 text-[#FACC15]"
                          >
                            {ticket.ticketNumber}
                          </span>
                          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${statusBadge}`}>
                            {statusLabel}
                          </span>
                          <h3 className="font-display font-bold text-sm sm:text-base text-white">
                            {ticket.subject}
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                          <span>
                            المرسل: <strong className="text-slate-200">{ticket.senderName}</strong>
                          </span>
                          <span dir="ltr" className="font-mono-tabular text-slate-300">
                            {ticket.senderContact}
                          </span>
                          {ticket.userPlatformCode && (
                            <span dir="ltr" className="font-mono-tabular text-[#A78BFA]">
                              ID: {ticket.userPlatformCode}
                            </span>
                          )}
                          {ticket.orderNumber && (
                            <span dir="ltr" className="font-mono-tabular text-amber-300">
                              طلب: {ticket.orderNumber}
                            </span>
                          )}
                          <span>{formatDateTimeAr(ticket.createdAt)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#07070D]/90 border border-white/10 p-3.5 text-xs sm:text-sm text-slate-200 whitespace-pre-line leading-relaxed">
                      {ticket.message}
                    </div>

                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-semibold text-slate-300">
                          رد الإدارة (يصل فوراً في جرس إشعارات العميل وصفحة الدعم)
                        </label>
                        {ticket.repliedAt && (
                          <span className="text-[11px] text-emerald-300">
                            آخر رد: {formatDateTimeAr(ticket.repliedAt)}
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={ticketReplyDrafts[ticket.id] ?? ''}
                        onChange={(e) =>
                          setTicketReplyDrafts((prev) => ({
                            ...prev,
                            [ticket.id]: e.target.value,
                          }))
                        }
                        placeholder="اكتب ردك التفصيلي على شكوى أو استفسار العميل..."
                        className="w-full p-3 rounded-xl bg-[#07070D] border border-white/15 focus:border-[#FACC15]/70 focus:outline-none text-xs sm:text-sm text-white placeholder:text-slate-500 resize-y"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={replyingTicketId === ticket.id}
                          onClick={() => {
                            void handleReplySupportTicket(ticket.id, 'replied');
                          }}
                          className="shimmer-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {replyingTicketId === ticket.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>إرسال الرد للعميل</span>
                        </button>
                        {ticket.status !== 'closed' && (
                          <button
                            type="button"
                            disabled={replyingTicketId === ticket.id}
                            onClick={() => {
                              void handleReplySupportTicket(ticket.id, 'closed');
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/15 hover:bg-white/5 text-slate-300 text-xs font-medium cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>إغلاق الشكوى</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: ADMIN TEAM (UP TO 10 ADMINS BY PLATFORM ID) */}
      {activeTab === 'team' && (
        <section className="space-y-6">
          {/* Team Quota Header */}
          <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#FACC15]" />
                <h2 className="font-display text-xl font-bold text-white">
                  فريق الإدارة (بحد أقصى {adminTeam?.maxAdmins ?? 10} مدراء)
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-400">
                يمكن لمالك المنصة دعوة حتى 10 مستخدمين عبر معرفهم الخاص (ID) لتظهر لهم رسالة موافقة داخل حساباتهم.
              </p>
            </div>
            <div className="px-4 py-2.5 rounded-xl bg-[#07070D] border border-[#FACC15]/40 text-center shrink-0">
              <p className="text-[11px] text-slate-400">المقاعد المستخدمة</p>
              <p className="font-mono-tabular text-xl font-bold text-[#FACC15]">
                {adminTeam ? `${adminTeam.admins.length} / ${adminTeam.maxAdmins}` : '0 / 10'}
              </p>
            </div>
          </div>

          {/* Invite New Admin by Platform ID (Owner Only) */}
          {adminTeam?.currentUserIsOwner ? (
            <form
              onSubmit={handleSendAdminInvite}
              className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-[#FACC15]/40 p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#FACC15]" />
                <h3 className="font-display text-lg font-bold text-white">
                  إضافة مدير جديد عبر ID المنصة
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-4 space-y-1">
                  <label className="block text-xs text-slate-300">
                    معرف المستخدم بالمنصة (ID)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={invitePlatformCode}
                    onChange={(e) => setInvitePlatformCode(e.target.value)}
                    placeholder="مثال: FY-100002"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-sm"
                  />
                </div>
                <div className="md:col-span-8 space-y-1">
                  <label className="block text-xs text-slate-300">
                    رسالة الدعوة التي ستظهر في حساب المستخدم
                  </label>
                  <input
                    type="text"
                    required
                    value={inviteMessage}
                    onChange={(e) => setInviteMessage(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={
                    invitingBusy ||
                    (adminTeam ? adminTeam.admins.length >= adminTeam.maxAdmins : false)
                  }
                  className="shimmer-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{invitingBusy ? 'جاري الإرسال...' : 'إرسال دعوة الإدارة'}</span>
                </button>
                <span className="text-xs text-slate-400">
                  بمجرد قبول المستخدم للرسالة من حسابه، تنفتح له لوحة الإدارة فوراً.
                </span>
              </div>
            </form>
          ) : (
            <div className="rounded-2xl bg-[#12121F]/80 border border-white/10 p-5 text-sm text-slate-300">
              إرسال دعوات الإدارة أو سحب الصلاحيات متاح لمالك المنصة الرئيسي فقط.
            </div>
          )}

          {/* Active Invited Admins */}
          <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#A78BFA]" />
              <span>المدراء النشطون في الفريق ({adminTeam?.admins.length ?? 0} / 10)</span>
            </h3>

            {!adminTeam || adminTeam.admins.length === 0 ? (
              <p className="text-sm text-slate-400">
                لا يوجد مدراء مضافون حتى الآن. أرسل دعوة بالـ ID لإضافة أول مدير معك.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {adminTeam.admins.map((adm) => (
                  <div
                    key={adm.id}
                    className="rounded-xl bg-[#07070D] border border-white/10 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm truncate">
                          {adm.displayName || 'مدير'}
                        </span>
                        {adm.platformCode && (
                          <span
                            dir="ltr"
                            className="text-[11px] font-mono-tabular text-[#FACC15] bg-[#FACC15]/10 px-2 py-0.5 rounded-md"
                          >
                            {adm.platformCode}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 truncate font-mono-tabular">
                        {adm.email}
                      </p>
                    </div>

                    {adminTeam.currentUserIsOwner && (
                      <button
                        type="button"
                        disabled={teamActionBusyId === adm.id}
                        onClick={() => {
                          void handleRemoveAdminMember(adm.id);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/15 text-xs font-medium shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        سحب الإدارة
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sent Invitations History */}
          <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 overflow-hidden w-full min-w-0">
            <div className="px-5 py-4 border-b border-white/8">
              <h3 className="font-display text-base font-bold text-white">
                سجل الدعوات الإدارية المرسلة
              </h3>
            </div>
            {!adminTeam || adminTeam.invitations.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                لم يتم إرسال أي دعوات إدارية حتى الآن.
              </div>
            ) : (
              <div className="w-full max-w-full overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-[#07070D]/70 text-xs text-slate-400 border-b border-white/8">
                    <tr>
                      <th className="py-3 px-4 font-medium">ID المستخدم</th>
                      <th className="py-3 px-4 font-medium">المستخدم</th>
                      <th className="py-3 px-4 font-medium">الرسالة</th>
                      <th className="py-3 px-4 font-medium">الحالة</th>
                      <th className="py-3 px-4 font-medium">التاريخ</th>
                      <th className="py-3 px-4 font-medium">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {adminTeam.invitations.map((inv) => {
                      const statusMap = {
                        pending: { label: 'قيد الانتظار', cls: 'text-amber-300' },
                        accepted: { label: 'تم القبول', cls: 'text-emerald-300' },
                        declined: { label: 'مرفوضة', cls: 'text-rose-300' },
                        cancelled: { label: 'ملغاة', cls: 'text-slate-400' },
                      }[inv.status];

                      return (
                        <tr key={inv.id} className="hover:bg-white/[0.02]">
                          <td
                            dir="ltr"
                            className="py-3 px-4 font-mono-tabular text-xs font-bold text-[#FACC15] whitespace-nowrap"
                          >
                            {inv.targetPlatformCode || '-'}
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-white text-xs font-medium">
                              {inv.targetName || 'مستخدم'}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono-tabular">
                              {inv.targetEmail}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-300 max-w-xs truncate">
                            {inv.message}
                          </td>
                          <td className={`py-3 px-4 text-xs font-semibold ${statusMap.cls}`}>
                            {statusMap.label}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">
                            {formatDateTimeAr(inv.createdAt)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {inv.status === 'pending' && adminTeam.currentUserIsOwner && (
                              <button
                                type="button"
                                disabled={teamActionBusyId === inv.id}
                                onClick={() => {
                                  void handleCancelInvitation(inv.id);
                                }}
                                className="px-2.5 py-1 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/15 text-xs cursor-pointer"
                              >
                                إلغاء
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB: SUPPLIER / AUTHORIZED COINS DISTRIBUTOR API */}
      {activeTab === 'supplier' && (
        <AdminSupplierPanel
          providers={supplierProviders}
          apps={apps}
          getToken={getToken}
          onRefresh={fetchOverview}
          onNotify={notify}
          onError={setError}
        />
      )}

      {/* TAB: OWNER-ONLY PROFITS & TIERED PRICING */}
      {activeTab === 'profits' && profile?.isOwner && (
        <AdminProfitsPanel
          apps={apps}
          orders={orders}
          profitReport={profitReport}
          egpExchangeRate={
            Number(settingsDraft.egpExchangeRate) ||
            overviewSettings?.egpExchangeRate ||
            50
          }
          getToken={getToken}
          onRefreshOverview={fetchOverview}
          onCatalogUpdated={onCatalogUpdated}
          onNotify={notify}
        />
      )}

      {/* TAB: OWNER-ONLY VIP CUSTOMERS & FEATURED AGENCIES */}
      {activeTab === 'vip' && profile?.isOwner && (
        <AdminVipSpotlightPanel
          spotlights={vipSpotlights}
          candidates={vipCandidates}
          getToken={getToken}
          onRefresh={fetchOverview}
          onCatalogUpdated={onCatalogUpdated}
          onNotify={notify}
          onError={setError}
        />
      )}

      {/* TAB: OWNER-ONLY ADMIN AUDIT LOG */}
      {activeTab === 'audit' && profile?.isOwner && (
        <AdminAuditLogPanel logs={auditLogs} />
      )}

      {/* Temporary Password Recovery Modal */}
      {resetPwModalUser && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => {
            setResetPwModalUser(null);
            setIssuedTempPwResult(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#12121F] border border-[#8B5CF6]/45 rounded-2xl p-6 max-w-md w-full space-y-4 modal-pop"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-white font-bold text-base">
                <KeyRound className="w-5 h-5 text-[#FACC15]" />
                <span>إصدار كلمة مرور مؤقتة للعميل</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setResetPwModalUser(null);
                  setIssuedTempPwResult(null);
                }}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#07070D] border border-white/10 p-3 text-xs space-y-1">
              <p className="text-white font-semibold">
                {resetPwModalUser.displayName || 'مستخدم'}
              </p>
              {resetPwModalUser.platformCode && (
                <p className="text-[#FACC15] font-mono-tabular">
                  {resetPwModalUser.platformCode}
                </p>
              )}
              <p className="text-slate-400 font-mono-tabular">{resetPwModalUser.email}</p>
            </div>

            {issuedTempPwResult ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/40 p-4 space-y-2.5 text-xs">
                  <p className="font-bold text-emerald-200">
                    تم تعيين كلمة المرور المؤقتة بنجاح!
                  </p>
                  <div className="rounded-lg bg-[#07070D] border border-white/15 px-3 py-2.5 flex items-center justify-between gap-2">
                    <span
                      dir="ltr"
                      className="font-mono-tabular text-sm font-bold text-[#FACC15] select-all"
                    >
                      {issuedTempPwResult.temporaryPassword}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const textToCopy = `بيانات الدخول المؤقتة لمنصة FOR YOU STORE:\nالبريد: ${issuedTempPwResult.email}\nكلمة المرور المؤقتة: ${issuedTempPwResult.temporaryPassword}`;
                        void navigator.clipboard.writeText(textToCopy);
                        setCopiedTempPw(true);
                        setTimeout(() => setCopiedTempPw(false), 2500);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer shrink-0"
                    >
                      {copiedTempPw ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedTempPw ? 'تم النسخ' : 'نسخ للعميل'}</span>
                    </button>
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    انسخ البيانات وأرسلها للعميل الآن. لن تظهر كلمة المرور مجدداً بعد إغلاق هذه النافذة حفاظاً على أمان الحساب.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setResetPwModalUser(null);
                    setIssuedTempPwResult(null);
                  }}
                  className="w-full h-10 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            ) : (
              <form onSubmit={handleAdminResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1.5">
                    كلمة مرور مؤقتة مخصصة (اتركه فارغاً للتوليد التلقائي الآمن)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    minLength={6}
                    maxLength={128}
                    value={resetPwCustomInput}
                    onChange={(e) => setResetPwCustomInput(e.target.value)}
                    placeholder="اتركه فارغاً لتوليد رمز تلقائي قوي"
                    className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-sm"
                  />
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  عند التأكيد، تُلغى الجلسات السابقة لهذا العميل ويمكنه الدخول فوراً بالبريد وكلمة المرور المؤقتة ثم تغييرها من صفحة «حسابي».
                </p>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetPwModalUser(null);
                      setIssuedTempPwResult(null);
                    }}
                    className="px-4 py-2 rounded-xl border border-white/15 text-slate-300 text-xs cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={resetPwBusy}
                    className="px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-amber-300 text-[#07070D] font-bold text-xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {resetPwBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{resetPwBusy ? 'جاري الإصدار...' : 'إصدار كلمة المرور'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Ban User Modal */}
      {banModalUser && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setBanModalUser(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleApplyBan({
                targetUserId: banModalUser.id,
                duration: modalBanDuration,
                reason: modalBanReason.trim(),
              });
            }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#12121F] border border-rose-500/40 rounded-2xl p-6 max-w-md w-full space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-300 font-bold text-base">
                <Ban className="w-5 h-5" />
                <span>حظر المستخدم</span>
              </div>
              <button
                type="button"
                onClick={() => setBanModalUser(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#07070D] border border-white/10 p-3 text-xs space-y-1">
              <p className="text-white font-semibold">
                {banModalUser.displayName || 'مستخدم'}
              </p>
              <p className="text-[#FACC15] font-mono-tabular">
                {banModalUser.platformCode}
              </p>
              <p className="text-slate-400">{banModalUser.email}</p>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1.5">مدة الحظر</label>
              <select
                value={modalBanDuration}
                onChange={(e) =>
                  setModalBanDuration(
                    e.target.value as Exclude<BanDuration, 'unban'>
                  )
                }
                className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
              >
                {BAN_DURATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1.5">
                سبب الحظر (سيظهر للمستخدم)
              </label>
              <input
                type="text"
                value={modalBanReason}
                onChange={(e) => setModalBanReason(e.target.value)}
                placeholder="مثال: مخالفة سياسات الاستخدام أو إيصال غير صحيح"
                className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBanModalUser(null)}
                className="px-4 py-2 rounded-xl border border-white/15 text-slate-300 text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={banningBusy}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {banningBusy ? 'جاري التنفيذ...' : 'تأكيد الحظر'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Receipt Image Lightbox */}
      {receiptPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setReceiptPreview(null)}
        >
          <div
            className="bg-[#12121F] border border-white/15 rounded-2xl p-4 max-w-lg w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="font-semibold text-white text-sm">صورة إيصال التحويل</p>
              <button
                type="button"
                onClick={() => setReceiptPreview(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={receiptPreview}
              alt="صورة إيصال التحويل"
              className="w-full max-h-[70vh] object-contain rounded-xl bg-[#07070D]"
            />
          </div>
        </div>
      )}
    </main>
  );
}
