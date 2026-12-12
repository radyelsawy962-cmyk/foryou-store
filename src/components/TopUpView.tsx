import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  HelpCircle,
  Loader2,
  LogIn,
  Plus,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { OrderRecord, StoreApp, StoreSettings, VerifyIdResponse } from '../types/store';
import { AppArtwork } from './AppArtwork';
import {
  ORDER_STATUS_META,
  formatNumber,
  formatPriceUsd,
} from '../utils/format';
import { resolvePriceForCoinsWithTiers } from '../utils/pricing';
import { useAuth } from '../context/AuthContext';

interface TopUpViewProps {
  app: StoreApp;
  settings?: StoreSettings | null;
  onBack: () => void;
  onTrackOrder: (orderNumber: string) => void;
  onNavigateWallet: () => void;
}

export function TopUpView({
  app,
  onBack,
  onTrackOrder,
  onNavigateWallet,
}: TopUpViewProps) {
  const { firebaseUser, profile, getToken, refreshProfile, openAuthModal } = useAuth();
  const [targetUserId, setTargetUserId] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [showIdHelp, setShowIdHelp] = useState(false);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const [verifyState, setVerifyState] = useState<{
    checked: boolean;
    valid: boolean;
    profileFound: boolean;
    message: string;
    normalizedId?: string;
    displayName?: string | null;
    avatarUrl?: string | null;
    source?: string;
  } | null>(null);
  const verifySeqRef = useRef(0);

  const [coinsInput, setCoinsInput] = useState('');
  const [armedConfirm, setArmedConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState(false);

  const safeRateCoins = Math.max(1, app.rateCoins || 1000);
  const safeRatePriceCents = Math.max(1, app.ratePriceCents || 100);
  const minCoins = Math.max(1, app.minCoins || 1);

  useEffect(() => {
    verifySeqRef.current += 1;
    setCoinsInput('');
    setVerifyState(null);
    setAvatarLoadFailed(false);
    setTargetUserId('');
    setCreatedOrder(null);
    setSubmitError(null);
    setArmedConfirm(false);
  }, [app.id]);

  // Auto-disarm after 5 seconds if user doesn't tap second confirmation
  useEffect(() => {
    if (!armedConfirm) return;
    const timer = window.setTimeout(() => {
      setArmedConfirm(false);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [armedConfirm]);

  // Close checkout sheet on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack]);

  const trimmedCoins = coinsInput.trim();
  const parsedCoins = trimmedCoins ? Number(trimmedCoins) : 0;
  const isValidCoinsInt =
    Number.isInteger(parsedCoins) && parsedCoins > 0 && parsedCoins <= 50_000_000;
  const isBelowMin = trimmedCoins !== '' && isValidCoinsInt && parsedCoins < minCoins;
  const isExceedsMax = trimmedCoins !== '' && (!isValidCoinsInt || parsedCoins > 50_000_000);
  const isOutOfStock = Boolean(
    isValidCoinsInt && app.trackStock && app.coinStock < parsedCoins
  );
  const appCompletelyOutOfStock = app.trackStock && app.coinStock <= 0;

  const isQuantityReady =
    isValidCoinsInt && !isBelowMin && !isExceedsMax && !isOutOfStock && !appCompletelyOutOfStock;

  const tierPriceResolution = isValidCoinsInt
    ? resolvePriceForCoinsWithTiers({
        coinsAmount: parsedCoins,
        rateCoins: safeRateCoins,
        ratePriceCents: safeRatePriceCents,
        tieredPricingEnabled: app.tieredPricingEnabled,
        sellTiers: app.sellTiers,
      })
    : {
        priceCents: 0,
        basePriceCents: 0,
        appliedSellRateCents: safeRatePriceCents,
        matchedTier: null,
      };
  const priceCents = tierPriceResolution.priceCents;
  const activeSellRateCents = tierPriceResolution.appliedSellRateCents;
  const matchedSellTier = tierPriceResolution.matchedTier;

  const walletBalanceCents = profile?.walletBalanceCents ?? 0;
  const balanceAfterCents = walletBalanceCents - priceCents;
  const isBalanceInsufficient = Boolean(firebaseUser) && priceCents > 0 && balanceAfterCents < 0;

  const handleCoinsChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^\d]/g, '');
    setCoinsInput(digitsOnly);
    setArmedConfirm(false);
    setSubmitError(null);
  };

  const performVerifyId = useCallback(
    async (rawInput: string, isAuto = false) => {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        if (!isAuto) {
          setVerifyState({
            checked: true,
            valid: false,
            profileFound: false,
            message: 'يرجى إدخال رقم المعرف (ID) أولاً.',
          });
        }
        return;
      }

      const seq = ++verifySeqRef.current;
      setAvatarLoadFailed(false);
      setVerifying(true);
      try {
        const res = await fetch('/api/verify-id', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ appSlug: app.slug, targetUserId: trimmed }),
        });
        if (seq !== verifySeqRef.current) return;
        const data = (await res.json()) as VerifyIdResponse;
        setVerifyState({
          checked: true,
          valid: Boolean(data.valid),
          profileFound: Boolean(data.valid && data.profileFound && data.displayName),
          message: data.valid
            ? data.accountHint || 'تم التحقق من المعرف بنجاح.'
            : data.message || 'معرف غير صالح.',
          normalizedId: data.normalizedId,
          displayName: data.displayName ?? null,
          avatarUrl: data.avatarUrl ?? null,
          source: data.source,
        });
        if (!isAuto && data.valid && data.normalizedId && data.normalizedId !== trimmed) {
          setTargetUserId(data.normalizedId);
        }
      } catch {
        if (seq !== verifySeqRef.current) return;
        setVerifyState({
          checked: true,
          valid: false,
          profileFound: false,
          message: 'تعذر التحقق حالياً. حاول مرة أخرى.',
        });
      } finally {
        if (seq === verifySeqRef.current) {
          setVerifying(false);
        }
      }
    },
    [app.slug]
  );

  // Automatic debounced ID lookup when user types an ID (>= 4 chars)
  useEffect(() => {
    const trimmed = targetUserId.trim();
    if (trimmed.length < 4) return;
    const timer = window.setTimeout(() => {
      void performVerifyId(trimmed, true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [targetUserId, performVerifyId]);

  const handleVerifyId = async () => {
    setSubmitError(null);
    await performVerifyId(targetUserId, false);
  };

  const validateInputs = (): boolean => {
    if (!targetUserId.trim() || targetUserId.trim().length < 4) {
      setSubmitError('يرجى إدخال رقم المعرف (ID) الصحيح أولاً.');
      return false;
    }
    if (!trimmedCoins || !isValidCoinsInt) {
      setSubmitError(`يرجى إدخال عدد الـ ${app.currencyUnit} المطلوب شحنه.`);
      return false;
    }
    if (parsedCoins < minCoins) {
      setSubmitError(
        `الحد الأدنى للشحن في ${app.name} هو ${formatNumber(minCoins)} ${app.currencyUnit}.`
      );
      return false;
    }
    if (app.trackStock && app.coinStock < parsedCoins) {
      setSubmitError(
        `عذراً، المخزون المتاح من ${app.currencyUnit} (${formatNumber(app.coinStock)}) لا يكفي لهذه الكمية حالياً.`
      );
      return false;
    }
    if (!firebaseUser) {
      setSubmitError('يرجى تسجيل الدخول أولاً للدفع من رصيد محفظتك بالمنصة.');
      return false;
    }
    if (walletBalanceCents < priceCents) {
      setSubmitError(
        'رصيد محفظتك الحالي غير كافٍ لإتمام هذه العملية. يرجى إيداع رصيد في المحفظة أولاً.'
      );
      return false;
    }
    return true;
  };

  const handleConfirmButtonClick = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!validateInputs()) {
      setArmedConfirm(false);
      return;
    }

    if (!armedConfirm) {
      setArmedConfirm(true);
      return;
    }

    setSubmitting(true);
    try {
      const token = await getToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          appId: app.id,
          coinsAmount: parsedCoins,
          targetUserId: targetUserId.trim(),
          targetAccountName:
            verifyState?.valid && verifyState.displayName ? verifyState.displayName : null,
          paymentMethod: 'wallet',
          receiptImageData: null,
          customerNote: null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'تعذر إتمام الطلب، يرجى المحاولة مرة أخرى.');
        setArmedConfirm(false);
        return;
      }

      setCreatedOrder(data.order);
      setArmedConfirm(false);
      await refreshProfile();
    } catch {
      setSubmitError('حدث خطأ في الاتصال بالخادم أثناء إرسال الطلب.');
      setArmedConfirm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const copyOrderNumber = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedOrderId(true);
      setTimeout(() => setCopiedOrderId(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`شحن ${app.name}`}
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-5 bg-[#04050B]/85 backdrop-blur-md overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onBack();
        }
      }}
    >
      <div className="relative w-full max-w-lg my-auto py-1">
        {/* Ambient Volumetric Backlight Orbs */}
        <div
          aria-hidden="true"
          className="topup-aura-orb pointer-events-none absolute -top-12 -right-10 w-44 h-44 rounded-full bg-purple-600/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="topup-aura-orb pointer-events-none absolute -bottom-12 -left-10 w-44 h-44 rounded-full bg-amber-500/20 blur-3xl"
        />

        {/* Outer Specular Luminous Frame */}
        <div className="relative rounded-[28px] p-[1px] bg-gradient-to-br from-[#FACC15]/55 via-purple-500/45 to-sky-400/50 shadow-[0_32px_90px_-18px_rgba(0,0,0,0.95),0_0_50px_-15px_rgba(124,58,237,0.45)]">
          <div className="relative overflow-hidden rounded-[27px] bg-gradient-to-b from-[#13172C]/98 via-[#0C0E1D]/98 to-[#070811]/98 p-4 sm:p-6 space-y-4">
            {/* Moving Top Specular Light Beam */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden"
            >
              <div className="topup-beam-line h-full w-1/2 bg-gradient-to-r from-transparent via-[#FACC15] to-transparent" />
            </div>

            {/* Close button */}
            <button
              type="button"
              onClick={onBack}
              aria-label="إغلاق"
              className="absolute top-3.5 left-3.5 z-10 w-9 h-9 rounded-full bg-white/8 hover:bg-white/16 border border-white/12 flex items-center justify-center text-slate-300 hover:text-white transition-all hover:scale-105 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {profile?.isBanned ? (
              <div className="py-8 text-center space-y-4">
                <AlertCircle className="w-11 h-11 text-rose-400 mx-auto" />
                <h2 className="font-display text-xl font-bold text-white">
                  لا يمكنك إتمام طلبات شحن حالياً
                </h2>
                <p className="text-sm text-rose-200">
                  حسابك مقيد مؤقتاً أو محظور من إدارة المنصة.
                </p>
                <button
                  type="button"
                  onClick={onBack}
                  className="w-full h-11 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-sm cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            ) : createdOrder ? (
              <div className="py-3 space-y-5">
                <div className="text-center space-y-2">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center mx-auto shadow-[0_0_26px_-6px_rgba(16,185,129,0.7)]">
                    <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                    تم إرسال طلبك بنجاح
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300">
                    احتفظ برقم الطلب لمتابعة حالة التنفيذ في أي وقت
                  </p>
                </div>

                <div className="rounded-2xl bg-[#070812]/90 border border-white/10 p-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                    <span className="text-slate-400 text-xs">رقم الطلب</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-base font-bold text-[#FACC15]">
                        {createdOrder.orderNumber}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyOrderNumber(createdOrder.orderNumber)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                        aria-label="نسخ رقم الطلب"
                      >
                        {copiedOrderId ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 text-xs">التطبيق</span>
                    <span className="font-semibold text-white">{createdOrder.appNameSnapshot}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 text-xs">الكمية المشحونة</span>
                    <span className="text-white font-semibold">
                      {createdOrder.packageTitleSnapshot}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 text-xs">المعرف المستلم</span>
                    <span dir="ltr" className="font-mono-tabular text-white">
                      {createdOrder.targetUserId}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 text-xs">الإجمالي المدفوع</span>
                    <span dir="ltr" className="font-mono-tabular font-bold text-[#FACC15]">
                      {formatPriceUsd(createdOrder.priceCentsSnapshot)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 text-xs">الحالة</span>
                    <span
                      className={`font-semibold text-xs ${
                        ORDER_STATUS_META[createdOrder.status]?.textClass ?? 'text-white'
                      }`}
                    >
                      {ORDER_STATUS_META[createdOrder.status]?.label ?? createdOrder.status}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => onTrackOrder(createdOrder.orderNumber)}
                    className="shimmer-btn w-full h-12 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-bold text-sm cursor-pointer"
                  >
                    تتبع الطلب الآن
                  </button>
                  <button
                    type="button"
                    onClick={onBack}
                    className="w-full h-11 rounded-xl bg-white/8 hover:bg-white/14 text-slate-200 font-semibold text-sm cursor-pointer"
                  >
                    العودة إلى التطبيقات
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmButtonClick} className="space-y-4">
                {/* Top Frosted Wallet Balance Bar */}
                <div className="rounded-2xl bg-[#090C19]/90 border border-white/12 p-3.5 space-y-2 ml-11 sm:ml-10">
                  {firebaseUser ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-xs text-slate-200 font-semibold">
                          <Wallet className="w-4 h-4 text-[#FACC15]" />
                          <span>رصيد محفظتك:</span>
                        </span>
                        <span
                          dir="ltr"
                          className="font-mono-tabular text-sm sm:text-base font-bold text-white"
                        >
                          {formatPriceUsd(walletBalanceCents)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            isBalanceInsufficient ? 'text-rose-400' : 'text-emerald-300'
                          }`}
                        >
                          المتبقي بعد الشحن:
                        </span>
                        <div className="flex items-center gap-2">
                          {isBalanceInsufficient && (
                            <button
                              type="button"
                              onClick={onNavigateWallet}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FACC15] text-[#07070D] text-[11px] font-bold cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>إيداع</span>
                            </button>
                          )}
                          <span
                            dir="ltr"
                            className={`font-mono-tabular text-sm sm:text-base font-bold ${
                              isBalanceInsufficient ? 'text-rose-400' : 'text-emerald-300'
                            }`}
                          >
                            {formatPriceUsd(balanceAfterCents)}
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-300">
                        سجّل الدخول لعرض رصيد محفظتك والشحن الفوري
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          openAuthModal();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-xs font-bold cursor-pointer shrink-0"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>دخول</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* App Showcase Header + Conversion Rate Banner */}
                <div className="relative rounded-2xl bg-gradient-to-l from-[#1C163B]/75 via-[#131730]/85 to-[#0D1124]/90 border border-purple-400/25 p-3.5 sm:p-4 flex items-center justify-between gap-3 overflow-hidden">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <div
                        aria-hidden="true"
                        className="absolute -inset-1 rounded-2xl bg-gradient-to-br from-[#FACC15]/45 to-purple-500/45 blur-md opacity-75"
                      />
                      <AppArtwork
                        imageUrl={app.imageUrl}
                        name={app.name}
                        variant="thumb"
                        className="relative w-14 h-14 border border-white/20"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <h1 className="font-display text-lg sm:text-xl font-extrabold text-white truncate">
                        {app.name}
                      </h1>
                      <p className="text-xs text-slate-300 truncate">
                        {app.nameAr}
                        {app.trackStock && (
                          <>
                            {' · '}
                            <span
                              className={
                                app.coinStock > 0 ? 'text-emerald-300' : 'text-rose-300'
                              }
                            >
                              {app.coinStock > 0
                                ? `متوفر ${formatNumber(app.coinStock)}`
                                : 'نفد المخزون'}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Rate Display */}
                  <div className="text-left shrink-0 rounded-xl bg-black/35 border border-[#FACC15]/25 px-3 py-2">
                    <span className="block text-[10px] text-slate-400">
                      {matchedSellTier ? 'سعر الشريحة المطبّقة' : 'سعر الصرف'}
                    </span>
                    <span
                      dir="ltr"
                      className="font-mono-tabular text-xs sm:text-sm font-bold text-[#FACC15] block"
                    >
                      {formatNumber(safeRateCoins)} = {formatPriceUsd(activeSellRateCents)}
                    </span>
                  </div>
                </div>

                {/* Step 1: Luminous ID Field */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <label
                      htmlFor="target-user-id"
                      className="text-xs font-bold text-slate-200 flex items-center gap-1.5"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-sky-400" />
                      <span>1. رقم المعرف المستلم (ID)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowIdHelp((prev) => !prev)}
                      className="text-[11px] text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>أين أجد الـ ID؟</span>
                    </button>
                  </div>

                  <div className="group relative flex items-center gap-2 rounded-2xl bg-[#080B16] border border-sky-400/35 p-1.5 transition-all duration-200 focus-within:border-sky-300 focus-within:shadow-[0_0_26px_-6px_rgba(56,189,248,0.6)]">
                    <input
                      id="target-user-id"
                      type="text"
                      value={targetUserId}
                      onChange={(e) => {
                        setTargetUserId(e.target.value);
                        setVerifyState(null);
                        setAvatarLoadFailed(false);
                        setArmedConfirm(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleVerifyId();
                        }
                      }}
                      placeholder={
                        app.slug === 'tiktok'
                          ? 'أدخل اسم مستخدم TikTok (مثال: @username)'
                          : 'أدخل رقم الاي دي (ID)'
                      }
                      aria-label="أدخل رقم الاي دي"
                      dir="ltr"
                      className="flex-1 h-11 px-3 bg-transparent text-white placeholder:text-slate-400 font-mono-tabular text-base font-bold focus:outline-none text-right"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void handleVerifyId();
                      }}
                      disabled={verifying}
                      className="h-9 px-3.5 rounded-xl bg-gradient-to-l from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 shadow-sm inline-flex items-center gap-1.5"
                    >
                      {verifying ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>جاري التحقق...</span>
                        </>
                      ) : (
                        'تحقق'
                      )}
                    </button>
                  </div>

                  {showIdHelp && (
                    <p className="text-xs text-slate-300 bg-[#080914] border border-sky-400/20 rounded-xl px-3.5 py-2.5 leading-relaxed">
                      {app.idHelperAr}
                    </p>
                  )}

                  {verifyState && verifyState.valid && verifyState.profileFound && verifyState.displayName && (
                    <div className="topup-price-pop rounded-2xl bg-gradient-to-l from-emerald-950/75 via-[#0E1B24]/95 to-[#090E1B] border border-emerald-400/50 p-3.5 shadow-[0_12px_32px_-12px_rgba(16,185,129,0.5)] space-y-2">
                      <div className="flex items-center gap-3.5">
                        <div className="relative shrink-0">
                          <div className="w-14 h-14 rounded-2xl overflow-hidden bg-gradient-to-br from-emerald-500/25 via-purple-500/25 to-sky-500/25 border-2 border-emerald-400/70 flex items-center justify-center shadow-[0_0_20px_-4px_rgba(16,185,129,0.65)]">
                            {verifyState.avatarUrl && !avatarLoadFailed ? (
                              <img
                                src={verifyState.avatarUrl}
                                alt={verifyState.displayName}
                                referrerPolicy="no-referrer"
                                onError={() => setAvatarLoadFailed(true)}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="font-display font-extrabold text-lg text-emerald-200 select-none">
                                {verifyState.displayName.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <span className="absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-[#090E1B] flex items-center justify-center">
                            <Check className="w-3 h-3 text-white stroke-[3]" />
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm sm:text-base font-extrabold text-white truncate">
                              {verifyState.displayName}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                              {verifyState.source === 'tiktok'
                                ? 'حساب TikTok موثق'
                                : verifyState.source === 'live_api'
                                  ? 'متصل مباشرة'
                                  : 'حساب موثق'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-slate-300">
                            <span className="text-slate-400">المعرف:</span>
                            <span
                              dir="ltr"
                              className="font-mono-tabular font-bold text-[#FACC15] bg-black/35 px-2 py-0.5 rounded-md border border-white/10"
                            >
                              {verifyState.normalizedId || targetUserId}
                            </span>
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] text-emerald-200/90 flex items-center gap-1.5 border-t border-white/10 pt-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>
                          تأكد من تطابق الصورة والاسم أعلاه مع الحساب المطلوب شحنه قبل تأكيد الطلب.
                        </span>
                      </p>
                    </div>
                  )}

                  {verifyState && verifyState.valid && !verifyState.profileFound && (
                    <div className="rounded-2xl bg-[#090E1C]/95 border border-sky-400/35 p-3.5 space-y-2">
                      <div className="flex items-center gap-3">
                        <AppArtwork
                          imageUrl={app.imageUrl}
                          name={app.name}
                          variant="thumb"
                          className="w-11 h-11 rounded-xl border border-sky-400/30 shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-sky-300 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
                              <span>معرف صالح — يرجى مطابقة الرقم</span>
                            </span>
                          </div>
                          <p
                            dir="ltr"
                            className="font-mono-tabular text-sm sm:text-base font-extrabold text-[#FACC15] tracking-wider"
                          >
                            {verifyState.normalizedId || targetUserId}
                          </p>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed border-t border-white/8 pt-2">
                        تأكد من مطابقة الأرقام أعلاه داخل حسابك في {app.name}. عرض الاسم والصورة التلقائي يعمل مباشرة على الحسابات المربوطة أو الموثقة في دليل المنصة.
                      </p>
                    </div>
                  )}

                  {verifyState && !verifyState.valid && (
                    <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-3 py-2.5 text-xs font-medium text-rose-200 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{verifyState.message}</span>
                    </div>
                  )}
                </div>

                {/* Step 2: Free Open Quantity Input + Live Price Calculator */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <label
                      htmlFor="custom-coins-input"
                      className="text-xs font-bold text-slate-200 flex items-center gap-1.5"
                    >
                      <Coins className="w-3.5 h-3.5 text-[#FACC15]" />
                      <span>2. أدخل عدد {app.currencyUnit} الذي تريده</span>
                    </label>
                    <span className="text-[11px] text-slate-400 font-mono-tabular">
                      الحد الأدنى: {formatNumber(minCoins)}
                    </span>
                  </div>

                  <div
                    className={`relative rounded-2xl p-[1px] transition-all duration-200 ${
                      isBelowMin || isExceedsMax || isOutOfStock
                        ? 'bg-gradient-to-l from-rose-500/70 to-amber-500/50'
                        : isQuantityReady
                          ? 'bg-gradient-to-l from-[#FACC15]/75 via-purple-400/60 to-sky-400/60 shadow-[0_0_28px_-8px_rgba(250,204,21,0.45)]'
                          : 'bg-white/15 focus-within:bg-gradient-to-l focus-within:from-[#FACC15]/75 focus-within:to-purple-500/60'
                    }`}
                  >
                    <div className="rounded-[15px] bg-[#080A14] px-3.5 py-2.5 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#FACC15]/12 border border-[#FACC15]/30 flex items-center justify-center shrink-0">
                        <Coins className="w-5 h-5 text-[#FACC15]" />
                      </div>
                      <input
                        id="custom-coins-input"
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={coinsInput}
                        onChange={(e) => handleCoinsChange(e.target.value)}
                        placeholder={`مثال: ${formatNumber(Math.max(minCoins, 10000))}`}
                        aria-label={`أدخل عدد ${app.currencyUnit}`}
                        className="flex-1 min-w-0 bg-transparent text-white placeholder:text-slate-500 font-mono-tabular text-xl sm:text-2xl font-extrabold focus:outline-none text-right"
                      />
                      <span className="text-xs sm:text-sm font-bold text-[#FACC15] shrink-0 px-2.5 py-1 rounded-lg bg-[#FACC15]/10 border border-[#FACC15]/20">
                        {app.currencyUnit}
                      </span>
                    </div>
                  </div>

                  {/* Inline Range Warnings */}
                  {isBelowMin && (
                    <p className="text-xs text-amber-300 px-1 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        أقل كمية يمكن طلبها هي {formatNumber(minCoins)} {app.currencyUnit}.
                      </span>
                    </p>
                  )}
                  {isOutOfStock && (
                    <p className="text-xs text-rose-300 px-1 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        الكمية المطلوبة تتجاوز المخزون المتاح ({formatNumber(app.coinStock)}{' '}
                        {app.currencyUnit}).
                      </span>
                    </p>
                  )}

                  {/* Public Quantity Tiers (Safe Customer View - No Cost/Margin Info) */}
                  {app.tieredPricingEnabled && app.sellTiers && app.sellTiers.length > 0 && (
                    <div className="rounded-2xl bg-[#090C19]/90 border border-purple-400/20 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-purple-200 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                          <span>أسعار الشرائح للكميات الكبيرة</span>
                        </span>
                        <span className="text-slate-400">تُطبَّق تلقائياً حسب الكمية</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {app.sellTiers.map((tier, idx) => {
                          const isCurrent =
                            matchedSellTier && matchedSellTier.minCoins === tier.minCoins;
                          return (
                            <button
                              key={`${tier.minCoins}-${idx}`}
                              type="button"
                              onClick={() => handleCoinsChange(String(tier.minCoins))}
                              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-[11px] transition-all cursor-pointer ${
                                isCurrent
                                  ? 'bg-[#FACC15]/15 border-[#FACC15]/60 text-white'
                                  : 'bg-[#07070D]/80 border-white/10 text-slate-300 hover:border-purple-400/40'
                              }`}
                            >
                              <span className="truncate">
                                من{' '}
                                <span dir="ltr" className="font-mono-tabular font-bold text-white">
                                  {formatNumber(tier.minCoins)}
                                </span>
                                {tier.label ? ` · ${tier.label}` : ''}
                              </span>
                              <span
                                dir="ltr"
                                className="font-mono-tabular font-bold text-[#FACC15] shrink-0"
                              >
                                {formatNumber(safeRateCoins)} = {formatPriceUsd(tier.sellRatePriceCents)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Live Luminous Price Calculation Card */}
                  <div className="shimmer-surface rounded-2xl bg-gradient-to-l from-[#1C153B]/90 via-[#12162F]/95 to-[#0D1022]/95 border border-[#FACC15]/30 p-3.5 sm:p-4 flex items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-200">
                        <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                        <span>
                          {matchedSellTier?.label
                            ? `التكلفة (${matchedSellTier.label})`
                            : 'التكلفة الإجمالية حسب الكمية'}
                        </span>
                      </span>
                      <p className="text-[11px] sm:text-xs text-slate-300 truncate">
                        {isValidCoinsInt ? (
                          <>
                            <span dir="ltr" className="font-mono-tabular text-white font-bold">
                              {formatNumber(parsedCoins)}
                            </span>{' '}
                            {app.currencyUnit} ={' '}
                            <span
                              dir="ltr"
                              className="font-mono-tabular text-[#FACC15] font-bold"
                            >
                              {formatPriceUsd(priceCents)}
                            </span>
                          </>
                        ) : (
                          `اكتب عدد الـ ${app.currencyUnit} بالأعلى وسيظهر المبلغ فوراً`
                        )}
                      </p>
                    </div>

                    <div
                      key={priceCents}
                      className="topup-price-pop shrink-0 text-left rounded-xl bg-[#070811]/85 border border-[#FACC15]/40 px-3.5 py-2 shadow-[0_0_20px_-6px_rgba(250,204,21,0.4)]"
                    >
                      <span
                        dir="ltr"
                        className="font-mono-tabular text-xl sm:text-2xl font-extrabold text-[#FACC15] block leading-none"
                      >
                        {formatPriceUsd(priceCents)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Assurance + Wallet Notice */}
                <div className="rounded-2xl bg-[#090B16]/85 border border-white/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-300">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>شحن فوري وآمن 24/7 من رصيد المحفظة</span>
                  </span>
                  {firebaseUser && (
                    <button
                      type="button"
                      onClick={onNavigateWallet}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FACC15] hover:text-amber-300 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>إيداع رصيد</span>
                    </button>
                  )}
                </div>

                {submitError && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 p-3 text-xs text-rose-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* Action Stack: Smart 2-Tap Guarded Confirm CTA + Cancel */}
                <div className="space-y-2.5 pt-0.5">
                  <button
                    type="submit"
                    disabled={submitting || !isQuantityReady}
                    className={`w-full h-12 sm:h-13 rounded-xl font-display font-bold text-sm sm:text-base transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      armedConfirm
                        ? 'bg-gradient-to-l from-emerald-500 to-teal-500 text-white shadow-[0_0_28px_-4px_rgba(16,185,129,0.75)] scale-[1.01]'
                        : 'shimmer-btn bg-gradient-to-l from-[#7C3AED] via-[#6D28D9] to-[#0284C7] text-white'
                    }`}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري تنفيذ الشحن...</span>
                      </>
                    ) : appCompletelyOutOfStock ? (
                      <span>نفد المخزون مؤقتاً</span>
                    ) : armedConfirm ? (
                      <>
                        <ShieldCheck className="w-5 h-5" />
                        <span>
                          اضغط مرة أخرى للتأكيد الفوري ({formatPriceUsd(priceCents)})
                        </span>
                      </>
                    ) : isQuantityReady ? (
                      <>
                        <Zap className="w-4 h-4 text-[#FACC15]" />
                        <span>
                          تأكيد وشحن {formatNumber(parsedCoins)} {app.currencyUnit} ·{' '}
                          {formatPriceUsd(priceCents)}
                        </span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4 text-[#FACC15]" />
                        <span>أدخل الكمية المطلوبة للشحن</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onBack}
                    className="w-full h-11 rounded-xl bg-rose-500/85 hover:bg-rose-500 text-white font-display font-bold text-sm transition-colors cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return modalContent;
  }

  return createPortal(modalContent, document.body);
}
