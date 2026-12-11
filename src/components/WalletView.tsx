import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  Coins,
  Copy,
  CreditCard,
  History,
  Loader2,
  LogIn,
  Smartphone,
  Trash2,
  Upload,
  Wallet,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  DepositMethodItem,
  StoreSettings,
  WalletDepositRecord,
  WalletTransactionRecord,
} from '../types/store';
import {
  DEPOSIT_METHOD_LABELS,
  DEPOSIT_STATUS_META,
  formatDateTimeAr,
  formatPriceUsd,
} from '../utils/format';
import { readAndOptimizeImageFile } from '../utils/imageUpload';

interface WalletViewProps {
  settings: StoreSettings | null;
  depositMethods: DepositMethodItem[];
  selectedMethodSlug: string | null;
  onSelectMethod: (slug: string | null) => void;
  onNavigateApps: () => void;
}

function DepositMethodArtwork({
  imageUrl,
  nameAr,
  compact = false,
}: {
  imageUrl: string;
  nameAr: string;
  compact?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const isPresetIcon =
    !imageUrl ||
    imageUrl === 'icon:zap' ||
    imageUrl === 'icon:credit' ||
    imageUrl === 'icon:smartphone' ||
    imageUrl === 'icon:wallet' ||
    imageUrl === 'icon:bank';

  const renderPresetIcon = () => {
    const boxSize = compact ? 'w-14 h-14 sm:w-16 sm:h-16' : 'w-16 h-16 sm:w-20 sm:h-20';
    const iconSize = compact ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-9 h-9 sm:w-11 sm:h-11';

    if (imageUrl === 'icon:zap') {
      return (
        <div
          className={`${boxSize} rounded-2xl bg-fuchsia-500/18 border border-fuchsia-400/35 flex items-center justify-center shadow-[0_8px_24px_-8px_rgba(217,70,239,0.5)]`}
        >
          <Zap className={`${iconSize} text-fuchsia-300`} />
        </div>
      );
    }
    if (imageUrl === 'icon:credit') {
      return (
        <div
          className={`${boxSize} rounded-2xl bg-amber-500/18 border border-amber-400/35 flex items-center justify-center shadow-[0_8px_24px_-8px_rgba(250,204,21,0.45)]`}
        >
          <CreditCard className={`${iconSize} text-amber-300`} />
        </div>
      );
    }
    return (
      <div
        className={`${boxSize} rounded-2xl bg-emerald-500/18 border border-emerald-400/35 flex items-center justify-center shadow-[0_8px_24px_-8px_rgba(16,185,129,0.45)]`}
      >
        <Smartphone className={`${iconSize} text-emerald-300`} />
      </div>
    );
  };

  if (compact) {
    if (isPresetIcon || imgFailed) {
      return (
        <div className="white-sheen-card w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#111221] border border-white/15 flex items-center justify-center shrink-0">
          {renderPresetIcon()}
        </div>
      );
    }
    return (
      <div className="white-sheen-card w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#0A0B14] border border-white/15 overflow-hidden flex items-center justify-center p-1.5 shrink-0">
        <img
          src={imageUrl}
          alt={nameAr}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain rounded-xl"
        />
      </div>
    );
  }

  if (isPresetIcon || imgFailed) {
    return (
      <div className="w-full h-28 sm:h-36 rounded-2xl bg-[radial-gradient(circle_at_center,rgba(139,92,246,0.2),rgba(7,7,13,0.96))] border border-white/10 flex items-center justify-center overflow-hidden">
        {renderPresetIcon()}
      </div>
    );
  }

  return (
    <div className="w-full h-28 sm:h-36 rounded-2xl bg-[radial-gradient(circle_at_center,rgba(139,92,246,0.16),rgba(7,7,13,0.98))] border border-white/12 overflow-hidden flex items-center justify-center p-2">
      <img
        src={imageUrl}
        alt={nameAr}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-contain rounded-xl transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
}

export function WalletView({
  settings,
  depositMethods,
  selectedMethodSlug,
  onSelectMethod,
  onNavigateApps,
}: WalletViewProps) {
  const {
    firebaseUser,
    profile,
    loading: authLoading,
    openAuthModal,
    getToken,
    refreshProfile,
  } = useAuth();

  const visibleDepositMethods = useMemo(
    () =>
      depositMethods.filter(
        (m) =>
          m.slug !== 'bank_transfer' &&
          m.imageUrl !== 'icon:bank' &&
          !m.nameAr.includes('بنك') &&
          !m.accountLabelAr.includes('بنك')
      ),
    [depositMethods]
  );

  const activeMethodObj = useMemo(() => {
    if (!selectedMethodSlug) return null;
    return visibleDepositMethods.find((m) => m.slug === selectedMethodSlug) ?? null;
  }, [visibleDepositMethods, selectedMethodSlug]);

  const [walletBalanceCents, setWalletBalanceCents] = useState<number>(
    profile?.walletBalanceCents ?? 0
  );
  const [deposits, setDeposits] = useState<WalletDepositRecord[]>([]);
  const [transactions, setTransactions] = useState<WalletTransactionRecord[]>([]);
  const [loadingWallet, setLoadingWallet] = useState(false);

  const [currencyInputMode, setCurrencyInputMode] = useState<'egp' | 'usd'>('egp');
  const [amountInput, setAmountInput] = useState('');
  const [senderReference, setSenderReference] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [receiptImageData, setReceiptImageData] = useState<string | null>(null);
  const [receiptFileName, setReceiptFileName] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [copiedDest, setCopiedDest] = useState(false);

  const exchangeRate =
    settings?.egpExchangeRate && settings.egpExchangeRate > 0 ? settings.egpExchangeRate : 50;

  // Reset form alerts & inputs when switching to another deposit method subpage
  useEffect(() => {
    setSubmitError(null);
    setSubmitSuccess(null);
    setCopiedDest(false);
  }, [selectedMethodSlug]);

  const fetchWalletOverview = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingWallet(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/wallet/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setWalletBalanceCents(data.walletBalanceCents ?? 0);
        setDeposits(data.deposits ?? []);
        setTransactions(data.transactions ?? []);
      }
    } finally {
      setLoadingWallet(false);
    }
  }, [firebaseUser, getToken]);

  useEffect(() => {
    if (profile) {
      setWalletBalanceCents(profile.walletBalanceCents ?? 0);
    }
  }, [profile]);

  useEffect(() => {
    if (firebaseUser) {
      void fetchWalletOverview();
    }
  }, [firebaseUser, fetchWalletOverview]);

  const destInfo = activeMethodObj
    ? {
        label: activeMethodObj.accountLabelAr,
        value: activeMethodObj.accountValue,
        extra:
          activeMethodObj.instructionsAr ||
          'حوّل المبلغ إلى الحساب الموضح ثم ارفع صورة إيصال التحويل.',
      }
    : {
        label: 'بيانات التحويل',
        value: 'لا توجد طريقة متاحة حالياً',
        extra: 'يرجى التواصل مع الإدارة.',
      };

  const numericAmount = Number(amountInput);
  const computedUsdCents =
    Number.isFinite(numericAmount) && numericAmount > 0
      ? currencyInputMode === 'egp'
        ? Math.round((numericAmount / exchangeRate) * 100)
        : Math.round(numericAmount * 100)
      : 0;

  const computedEgp =
    Number.isFinite(numericAmount) && numericAmount > 0
      ? currencyInputMode === 'egp'
        ? Math.round(numericAmount)
        : Math.round(numericAmount * exchangeRate)
      : 0;

  const handleCopyDestination = () => {
    void navigator.clipboard.writeText(destInfo.value);
    setCopiedDest(true);
    setTimeout(() => setCopiedDest(false), 2000);
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setSubmitError(null);
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      const optimized = await readAndOptimizeImageFile(file, 'receipt');
      setReceiptImageData(optimized);
      setReceiptFileName(file.name);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'تعذر قراءة صورة الإيصال.');
    } finally {
      inputEl.value = '';
    }
  };

  const handleSubmitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMethodObj) return;
    setSubmitError(null);
    setSubmitSuccess(null);

    if (computedUsdCents < 50) {
      setSubmitError('الحد الأدنى للإيداع هو ما يعادل $0.50 دولار.');
      return;
    }
    if (senderReference.trim().length < 3) {
      setSubmitError('يرجى إدخال رقم الهاتف المحوّل منه أو معرف الحساب.');
      return;
    }
    if (!receiptImageData) {
      setSubmitError('يرجى رفع صورة إيصال أو سكرين شوت التحويل أولاً.');
      return;
    }

    setSubmitting(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/wallet/deposits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          method: activeMethodObj.slug,
          amountCents: computedUsdCents,
          localAmountText: computedEgp > 0 ? `${computedEgp} ج.م` : null,
          senderReference: senderReference.trim(),
          receiptImageData,
          customerNote: customerNote.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'تعذر إرسال طلب الإيداع.');
        return;
      }

      setAmountInput('');
      setSenderReference('');
      setCustomerNote('');
      setReceiptImageData(null);
      setReceiptFileName('');
      setSubmitSuccess(
        `تم إرسال طلب الإيداع (${data.deposit.depositNumber}) بنجاح! سيتم إضافة الرصيد لمحفظتك فور مراجعة الإيصال.`
      );
      await fetchWalletOverview();
      await refreshProfile();
    } catch {
      setSubmitError('تعذر الاتصال بالخادم أثناء إرسال الطلب.');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <main className="w-full min-w-0 max-w-4xl mx-auto px-4 sm:px-6 py-16 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#8B5CF6]" />
      </main>
    );
  }

  if (!firebaseUser) {
    return (
      <main className="w-full min-w-0 max-w-lg mx-auto px-4 sm:px-6 py-14 pb-24 md:pb-12">
        <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-7 sm:p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[#FACC15]/15 border border-[#FACC15]/35 flex items-center justify-center mx-auto">
            <Wallet className="w-7 h-7 text-[#FACC15]" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">محفظة FOR YOU STORE</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            سجّل دخولك لتفعيل محفظتك الخاصة في المنصة، إيداع الأموال عبر طرق الدفع
            المتاحة، والشحن الفوري لأي تطبيق من رصيدك.
          </p>
          <button
            type="button"
            onClick={() => {
              openAuthModal();
            }}
            className="shimmer-btn w-full h-12 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>تسجيل الدخول لفتح المحفظة</span>
          </button>
        </div>
      </main>
    );
  }

  const approxWalletEgp = Math.round((walletBalanceCents / 100) * exchangeRate);

  // Dedicated Deposit Method Subpage (/wallet/deposit/:slug)
  if (selectedMethodSlug !== null) {
    if (!activeMethodObj) {
      return (
        <main className="w-full min-w-0 max-w-3xl mx-auto px-4 sm:px-6 py-12 pb-24 md:pb-12">
          <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-7 text-center space-y-4">
            <h1 className="font-display text-xl font-bold text-white">
              طريقة الإيداع غير متوفرة حالياً
            </h1>
            <p className="text-sm text-slate-400">
              قد تكون هذه الطريقة متوقفة مؤقتاً من الإدارة أو تم تعديل رابطها.
            </p>
            <button
              type="button"
              onClick={() => onSelectMethod(null)}
              className="shimmer-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-sm font-semibold cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>العودة لقائمة طرق الإيداع</span>
            </button>
          </div>
        </main>
      );
    }

    return (
      <main className="w-full min-w-0 max-w-4xl mx-auto px-3.5 sm:px-6 py-6 sm:py-9 pb-24 md:pb-12 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelectMethod(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-xs sm:text-sm font-semibold text-white cursor-pointer"
          >
            <ArrowRight className="w-4 h-4 text-[#FACC15]" />
            <span>العودة لطرق الإيداع</span>
          </button>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#12121F] border border-[#FACC15]/30 text-xs">
            <Wallet className="w-3.5 h-3.5 text-[#FACC15]" />
            <span className="text-slate-300">رصيدك:</span>
            <span dir="ltr" className="font-mono-tabular font-bold text-white">
              {formatPriceUsd(walletBalanceCents)}
            </span>
          </div>
        </div>

        <section className="shimmer-surface rounded-2xl sm:rounded-3xl bg-[#12121F]/95 border border-purple-400/25 p-5 sm:p-7 space-y-6">
          {/* Subpage Header */}
          <div className="flex items-center gap-4 pb-4 border-b border-white/10">
            <DepositMethodArtwork
              imageUrl={activeMethodObj.imageUrl}
              nameAr={activeMethodObj.nameAr}
              compact
            />
            <div className="min-w-0 space-y-1">
              <span className="inline-block text-[11px] font-bold text-[#FACC15]">
                صفحة الإيداع المخصصة
              </span>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                إيداع عبر {activeMethodObj.nameAr}
              </h1>
              <p className="text-xs sm:text-sm text-slate-400">
                حوّل المبلغ إلى الحساب أدناه ثم ارفع صورة إيصال التحويل لإضافة الرصيد لمحفظتك.
              </p>
            </div>
          </div>

          {/* Store Destination Account Card */}
          <div className="rounded-2xl bg-[#07070D] border border-[#FACC15]/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-[#FACC15]">{destInfo.label}</p>
              <p
                dir="ltr"
                className="font-mono-tabular text-lg sm:text-2xl font-bold text-white select-all break-all"
              >
                {destInfo.value}
              </p>
              <p className="text-[11px] sm:text-xs text-slate-400">{destInfo.extra}</p>
            </div>
            <button
              type="button"
              onClick={handleCopyDestination}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white shrink-0 cursor-pointer self-start sm:self-auto"
            >
              {copiedDest ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-300">تم النسخ</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#FACC15]" />
                  <span>نسخ الرقم / الحساب</span>
                </>
              )}
            </button>
          </div>

          {submitError && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-3.5 text-xs sm:text-sm text-rose-300">
              {submitError}
            </div>
          )}

          {submitSuccess && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 p-4 text-xs sm:text-sm text-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{submitSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => onSelectMethod(null)}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-500 text-[#07070D] font-bold text-xs cursor-pointer shrink-0 self-start sm:self-auto"
              >
                عرض سجل الطلبات
              </button>
            </div>
          )}

          <form onSubmit={handleSubmitDeposit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Amount + EGP/USD toggle */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">مبلغ التحويل</label>
                  <div className="inline-flex rounded-lg bg-[#07070D] border border-white/10 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setCurrencyInputMode('egp')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer ${
                        currencyInputMode === 'egp'
                          ? 'bg-[#8B5CF6] text-white font-semibold'
                          : 'text-slate-400'
                      }`}
                    >
                      بالجنيه (ج.م)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrencyInputMode('usd')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer ${
                        currencyInputMode === 'usd'
                          ? 'bg-[#8B5CF6] text-white font-semibold'
                          : 'text-slate-400'
                      }`}
                    >
                      بالدولار ($)
                    </button>
                  </div>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  dir="ltr"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder={currencyInputMode === 'egp' ? 'مثال: 500' : 'مثال: 10'}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-sm focus:outline-none focus:border-[#FACC15]"
                />
                <p className="text-[11px] text-slate-400">
                  سعر الصرف بالمنصة: $1 = {exchangeRate} ج.م · الرصيد المضاف لمحفظتك:{' '}
                  <span className="font-mono-tabular font-bold text-[#FACC15]">
                    {formatPriceUsd(computedUsdCents)}
                  </span>
                </p>
              </div>

              {/* Sender Phone / Handle */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">
                  {activeMethodObj.slug === 'instapay'
                    ? 'حساب إنستا باي أو رقم المرسل'
                    : 'رقم الهاتف أو الحساب المحوّل منه'}
                </label>
                <input
                  type="text"
                  required
                  value={senderReference}
                  onChange={(e) => setSenderReference(e.target.value)}
                  placeholder={
                    activeMethodObj.slug === 'instapay'
                      ? 'مثال: ahmed@instapay أو 010...'
                      : 'مثال: 01012345678'
                  }
                  className="w-full h-11 px-3.5 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm focus:outline-none focus:border-[#FACC15]"
                />
                <input
                  type="text"
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="ملاحظة إضافية للإدارة (اختياري)"
                  className="w-full h-10 px-3.5 rounded-xl bg-[#07070D] border border-white/10 text-white text-xs focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </div>

            {/* Receipt Upload */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">
                صورة إيصال أو سكرين شوت التحويل (مطلوب)
              </label>
              {receiptImageData ? (
                <div className="rounded-xl bg-[#07070D] border border-white/12 p-3 flex flex-col sm:flex-row items-center gap-4">
                  <img
                    src={receiptImageData}
                    alt="معاينة إيصال الإيداع"
                    className="h-32 w-auto rounded-lg object-contain bg-[#12121F]"
                  />
                  <div className="flex-1 flex items-center justify-between w-full text-xs text-slate-300">
                    <span className="truncate max-w-[200px]">{receiptFileName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptImageData(null);
                        setReceiptFileName('');
                      }}
                      className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>تغيير الصورة</span>
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-purple-400/35 hover:border-[#FACC15] bg-[#07070D]/60 p-6 cursor-pointer transition-colors text-center">
                  <Upload className="w-6 h-6 text-[#FACC15]" />
                  <span className="text-sm font-medium text-white">
                    اضغط لرفع صورة إيصال التحويل
                  </span>
                  <span className="text-[11px] text-slate-400">
                    جميع صيغ الصور (PNG, JPG, WEBP, GIF, AVIF, HEIC) — تُضغط تلقائياً
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptUpload}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="shimmer-btn w-full sm:w-auto px-7 h-12 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? 'جاري الإرسال...' : 'تأكيد وإرسال طلب الإيداع'}</span>
            </button>
          </form>
        </section>
      </main>
    );
  }

  // Main Wallet Overview (/wallet): Balance + Deposit Methods Grid + History ONLY (no bottom form)
  return (
    <main className="w-full min-w-0 max-w-5xl mx-auto px-3.5 sm:px-6 py-6 sm:py-9 pb-24 md:pb-12 space-y-6">
      {/* 1. Wallet Hero Balance Card */}
      <section className="shimmer-surface rounded-2xl sm:rounded-3xl bg-gradient-to-l from-[#2A1759] via-[#1C123B] to-[#110D22] border border-[#FACC15]/35 p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-[0_18px_45px_-16px_rgba(139,92,246,0.55)]">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#FACC15]">
            <Wallet className="w-4 h-4" />
            <span>رصيد محفظتك الحالي بالمنصة</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="font-mono-tabular text-3xl sm:text-5xl font-extrabold text-white">
              {formatPriceUsd(walletBalanceCents)}
            </span>
            <span className="text-xs sm:text-sm text-purple-200/80 font-medium">
              (يعادل تقريباً {approxWalletEgp.toLocaleString('en-US')} ج.م)
            </span>
          </div>
          {profile?.platformCode && (
            <p className="text-xs text-slate-300">
              معرف حسابك:{' '}
              <span dir="ltr" className="font-mono-tabular font-bold text-[#FACC15]">
                {profile.platformCode}
              </span>
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onNavigateApps}
          className="shimmer-btn inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-l from-[#FACC15] to-[#EAB308] text-[#07070D] font-display font-bold text-sm cursor-pointer self-start md:self-auto"
        >
          <Coins className="w-4 h-4" />
          <span>شحن التطبيقات من رصيدك</span>
        </button>
      </section>

      {/* 2. Deposit Methods Grid (opens dedicated subpage on click) */}
      <section className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <ArrowDownLeft className="w-5 h-5 text-emerald-400" />
            <span>إيداع أموال في المحفظة</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            اختر طريقة الإيداع لفتح صفحة التحويل وإدخال البيانات الخاصة بها بشكل منفصل.
          </p>
        </div>

        {visibleDepositMethods.length === 0 ? (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 text-xs sm:text-sm text-amber-200">
            لا توجد طرق إيداع مفعلة حالياً من الإدارة. يرجى المحاولة لاحقاً أو التواصل معنا.
          </div>
        ) : (
          <div className="white-sheen-grid grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-4">
            {visibleDepositMethods.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectMethod(card.slug)}
                className="white-sheen-card group relative p-3 sm:p-4 rounded-2xl border bg-[#07070D]/85 border-white/15 hover:border-[#FACC15]/70 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-14px_rgba(250,204,21,0.3)] text-right transition-all cursor-pointer flex flex-col gap-3"
              >
                <div className="relative w-full">
                  <DepositMethodArtwork imageUrl={card.imageUrl} nameAr={card.nameAr} />
                </div>
                <div className="flex items-end justify-between gap-2 px-0.5">
                  <div className="min-w-0 space-y-1">
                    <span className="block font-display font-bold text-sm sm:text-base text-white leading-snug">
                      {card.nameAr}
                    </span>
                    <span className="block text-[11px] sm:text-xs text-slate-400 leading-tight line-clamp-1">
                      {card.accountLabelAr}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#FACC15] shrink-0 group-hover:-translate-x-0.5 transition-transform">
                    <span>إيداع</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 3. Customer Deposit Requests & Wallet Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 overflow-hidden w-full min-w-0">
          <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
            <h2 className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <ArrowDownLeft className="w-4 h-4 text-[#FACC15]" />
              <span>طلبات الإيداع الخاصة بك</span>
            </h2>
            {loadingWallet && <Loader2 className="w-4 h-4 animate-spin text-[#8B5CF6]" />}
          </div>
          {deposits.length === 0 ? (
            <div className="p-8 text-center text-xs sm:text-sm text-slate-400">
              لم ترسل أي طلبات إيداع بعد.
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {deposits.map((dep) => {
                const meta = DEPOSIT_STATUS_META[dep.status];
                return (
                  <div key={dep.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-xs font-bold text-[#FACC15]">
                        {dep.depositNumber}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold ${meta.surfaceClass} ${meta.textClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span className="text-white font-medium">
                        {dep.methodNameSnapshot || DEPOSIT_METHOD_LABELS[dep.method] || dep.method}
                      </span>
                      <span className="font-mono-tabular font-bold text-emerald-300">
                        +{formatPriceUsd(dep.amountCents)}
                        {dep.localAmountText ? ` (${dep.localAmountText})` : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>المرسل: {dep.senderReference}</span>
                      <span>{formatDateTimeAr(dep.createdAt)}</span>
                    </div>
                    {dep.adminNote && (
                      <p className="text-[11px] text-amber-200 bg-amber-500/10 rounded-lg px-2.5 py-1.5">
                        ملاحظة الإدارة: {dep.adminNote}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 overflow-hidden w-full min-w-0">
          <div className="px-5 py-4 border-b border-white/8">
            <h2 className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-[#A78BFA]" />
              <span>سجل حركات المحفظة</span>
            </h2>
          </div>
          {transactions.length === 0 ? (
            <div className="p-8 text-center text-xs sm:text-sm text-slate-400">
              لا توجد حركات مسجلة في المحفظة حتى الآن.
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {transactions.map((tx) => {
                const isPositive = tx.amountCents >= 0;
                return (
                  <div key={tx.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          isPositive
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {isPositive ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-medium text-white">
                          {tx.descriptionAr}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {formatDateTimeAr(tx.createdAt)}
                          {tx.referenceCode ? ` · ${tx.referenceCode}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="text-left shrink-0">
                      <p
                        dir="ltr"
                        className={`font-mono-tabular text-xs sm:text-sm font-bold ${
                          isPositive ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {isPositive ? '+' : ''}
                        {formatPriceUsd(tx.amountCents)}
                      </p>
                      <p className="text-[10px] text-slate-500 font-mono-tabular">
                        الرصيد: {formatPriceUsd(tx.balanceAfterCents)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
