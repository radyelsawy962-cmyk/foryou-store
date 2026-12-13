import React, { useMemo, useState } from 'react';
import {
  Building2,
  Clock,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ImperialFrameStyle,
  VipCandidateCustomer,
  VipSpotlightItem,
  VipSpotlightKind,
} from '../types/store';
import { formatNumber, formatPriceUsd } from '../utils/format';
import { readAndOptimizeImageFile } from '../utils/imageUpload';
import { IMPERIAL_FRAME_STYLES, ImperialCircularAvatar } from './ImperialCircularAvatar';

interface AdminVipSpotlightPanelProps {
  spotlights: VipSpotlightItem[];
  candidates: VipCandidateCustomer[];
  getToken: () => Promise<string | null>;
  onRefresh: () => Promise<void>;
  onCatalogUpdated: () => void;
  onNotify: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const DURATION_PRESETS: { label: string; days: number | null }[] = [
  { label: 'يوم واحد', days: 1 },
  { label: 'يومان', days: 2 },
  { label: '3 أيام', days: 3 },
  { label: '4 أيام', days: 4 },
  { label: 'أسبوع (7 أيام)', days: 7 },
  { label: 'شهر (30 يوماً)', days: 30 },
  { label: 'دائم', days: null },
];

function formatRemainingTimeAr(expiresAt: string | null | undefined): {
  text: string;
  expired: boolean;
} {
  if (!expiresAt) {
    return { text: 'عرض دائم بلا انتهاء', expired: false };
  }
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) {
    return { text: 'انتهت مدة العرض', expired: true };
  }
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) {
    return {
      text: `متبقي ${days} ${days === 1 ? 'يوم' : days === 2 ? 'يومان' : 'أيام'}${hours > 0 ? ` و ${hours} س` : ''}`,
      expired: false,
    };
  }
  const mins = Math.max(1, Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60)));
  return {
    text: totalHours > 0 ? `متبقي ${totalHours} ساعة` : `متبقي ${mins} دقيقة`,
    expired: false,
  };
}

export function AdminVipSpotlightPanel({
  spotlights,
  candidates,
  getToken,
  onRefresh,
  onCatalogUpdated,
  onNotify,
  onError,
}: AdminVipSpotlightPanelProps) {
  const [thresholdDollars, setThresholdDollars] = useState('1000');

  // Form state (used for both Create and Edit)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [kind, setKind] = useState<VipSpotlightKind>('vip_customer');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeText, setBadgeText] = useState('VIP الإمبراطور');
  const [locationText, setLocationText] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [frameStyle, setFrameStyle] = useState<ImperialFrameStyle>('imperial_gold');
  const [linkedUserId, setLinkedUserId] = useState<number | null>(null);
  const [totalSpentDollars, setTotalSpentDollars] = useState('0');
  const [showAmount, setShowAmount] = useState(false);
  const [durationMode, setDurationMode] = useState<'preset' | 'custom'>('preset');
  const [displayDays, setDisplayDays] = useState<number | null>(7);
  const [customDaysInput, setCustomDaysInput] = useState('5');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const thresholdCents = Math.max(0, Math.round((Number(thresholdDollars) || 0) * 100));

  const qualifiedCandidates = useMemo(
    () => candidates.filter((c) => c.completedSpentCents >= thresholdCents),
    [candidates, thresholdCents]
  );

  const resetForm = (nextKind: VipSpotlightKind = 'vip_customer') => {
    setEditingId(null);
    setKind(nextKind);
    setTitle('');
    setSubtitle('');
    setBadgeText(nextKind === 'featured_agency' ? 'وكالة معتمدة' : 'VIP الإمبراطور');
    setLocationText('');
    setAvatarUrl('');
    setFrameStyle(nextKind === 'featured_agency' ? 'royal_amethyst' : 'imperial_gold');
    setLinkedUserId(null);
    setTotalSpentDollars('0');
    setShowAmount(false);
    setDurationMode('preset');
    setDisplayDays(7);
    setCustomDaysInput('5');
  };

  const handleLoadCandidate = (c: VipCandidateCustomer) => {
    setEditingId(null);
    setKind('vip_customer');
    setTitle(c.displayName || c.platformCode || c.email.split('@')[0] || 'عميل مميز');
    setSubtitle('من كبار الداعمين والشاحنين بالمنصة');
    setBadgeText('VIP الإمبراطور');
    setLocationText('');
    setLinkedUserId(c.userId);
    setTotalSpentDollars((c.completedSpentCents / 100).toFixed(2));
    setShowAmount(true);
    setFrameStyle('imperial_gold');
    setDurationMode('preset');
    setDisplayDays(7);
    window.scrollTo({ top: 260, behavior: 'smooth' });
  };

  const handleStartEdit = (item: VipSpotlightItem) => {
    setEditingId(item.id);
    setKind(item.kind === 'featured_agency' ? 'featured_agency' : 'vip_customer');
    setTitle(item.title);
    setSubtitle(item.subtitle || '');
    setBadgeText(item.badgeText || '');
    setLocationText(item.locationText || '');
    setAvatarUrl(item.avatarUrl || '');
    setFrameStyle(
      (Object.prototype.hasOwnProperty.call(IMPERIAL_FRAME_STYLES, item.frameStyle)
        ? item.frameStyle
        : 'imperial_gold') as ImperialFrameStyle
    );
    setLinkedUserId(item.linkedUserId ?? null);
    setTotalSpentDollars(((item.totalSpentCents || 0) / 100).toFixed(2));
    setShowAmount(Boolean(item.showAmount));
    if (
      item.displayDays === null ||
      DURATION_PRESETS.some((p) => p.days === item.displayDays)
    ) {
      setDurationMode('preset');
      setDisplayDays(item.displayDays);
    } else {
      setDurationMode('custom');
      setCustomDaysInput(String(item.displayDays));
    }
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingAvatar(true);
    onError(null);
    try {
      const dataUrl = await readAndOptimizeImageFile(file, 'icon');
      setAvatarUrl(dataUrl);
      onNotify('تم تجهيز الصورة بنجاح.');
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'تعذر قراءة الصورة.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) return;

      const resolvedDays =
        durationMode === 'custom'
          ? Math.max(1, Math.round(Number(customDaysInput) || 1))
          : displayDays;

      const payload = {
        kind,
        title: title.trim(),
        subtitle: subtitle.trim(),
        badgeText: badgeText.trim(),
        locationText: locationText.trim(),
        avatarUrl: avatarUrl.trim(),
        frameStyle,
        linkedUserId,
        totalSpentCents: Math.max(0, Math.round((Number(totalSpentDollars) || 0) * 100)),
        showAmount,
        displayDays: resolvedDays,
        resetTimer: editingId !== null,
      };

      const url =
        editingId !== null
          ? `/api/admin/vip-spotlights/${editingId}`
          : '/api/admin/vip-spotlights';
      const res = await fetch(url, {
        method: editingId !== null ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر حفظ البيانات.');
        return;
      }

      onNotify(
        editingId !== null
          ? 'تم تحديث البطاقة بالواجهة بنجاح.'
          : 'تمت الإضافة إلى واجهة VIP والوكالات بنجاح!'
      );
      resetForm(kind);
      await onRefresh();
      onCatalogUpdated();
    } catch {
      onError('حدث خطأ أثناء الحفظ.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPatch = async (
    id: number,
    patch: Record<string, unknown>,
    successMsg: string
  ) => {
    onError(null);
    setBusyId(id);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/vip-spotlights/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر التحديث.');
        return;
      }
      onNotify(successMsg);
      await onRefresh();
      onCatalogUpdated();
    } catch {
      onError('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: VipSpotlightItem) => {
    onError(null);
    setBusyId(item.id);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/vip-spotlights/${item.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر الحذف.');
        return;
      }
      if (editingId === item.id) {
        resetForm();
      }
      onNotify(`تمت إزالة "${item.title}" من الواجهة.`);
      await onRefresh();
      onCatalogUpdated();
    } catch {
      onError('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const activeVipCount = spotlights.filter(
    (s) =>
      s.kind === 'vip_customer' &&
      s.isActive &&
      (!s.expiresAt || new Date(s.expiresAt).getTime() > Date.now())
  ).length;
  const activeAgencyCount = spotlights.filter(
    (s) =>
      s.kind === 'featured_agency' &&
      s.isActive &&
      (!s.expiresAt || new Date(s.expiresAt).getTime() > Date.now())
  ).length;

  return (
    <section className="space-y-5">
      {/* Header Banner */}
      <div className="shimmer-surface rounded-2xl bg-gradient-to-l from-[#2A174B]/90 via-[#12121F]/95 to-[#251A09]/90 border border-[#FACC15]/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FACC15]/15 border border-[#FACC15]/45 flex items-center justify-center shrink-0">
            <Crown className="w-6 h-6 text-[#FACC15]" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-white">
              إدارة كبار العملاء (VIP) والوكالات المميزة بالإطارات الإمبراطورية
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
              تحكم كامل بالأسماء، الصور الشخصية أو شعارات الوكالات، نمط الإطار الإمبراطوري الدائري، ومدة العرض (يوم، يومين، 3 أيام، 4 أيام، أسبوع، أو دائم).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 text-xs font-mono-tabular">
          <span className="px-3 py-1.5 rounded-xl bg-[#07070D]/80 border border-[#FACC15]/30 text-[#FACC15]">
            VIP نشط: <strong>{activeVipCount}</strong>
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-[#07070D]/80 border border-purple-400/30 text-purple-200">
            وكالات نشطة: <strong>{activeAgencyCount}</strong>
          </span>
        </div>
      </div>

      {/* Auto-Detected High-Spending Customers */}
      <div className="rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FACC15]" />
              <span>مرشحو الشحن العالي التلقائي (من الطلبات المكتملة)</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              يعرض تلقائياً العملاء الذين تخطى إجمالي شحناتهم المبلغ الذي تحدده لإضافتهم بضغطة واحدة.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-300">الحد الأدنى ($):</span>
            <input
              type="number"
              dir="ltr"
              min="0"
              step="100"
              value={thresholdDollars}
              onChange={(e) => setThresholdDollars(e.target.value)}
              className="w-24 h-9 px-2.5 rounded-lg bg-[#07070D] border border-white/15 text-[#FACC15] font-mono-tabular font-bold text-xs text-center"
            />
            {[500, 1000, 2000].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setThresholdDollars(String(v))}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono-tabular cursor-pointer border ${
                  Number(thresholdDollars) === v
                    ? 'bg-[#FACC15] text-[#07070D] border-[#FACC15] font-bold'
                    : 'bg-[#07070D] text-slate-300 border-white/12 hover:border-[#FACC15]/40'
                }`}
              >
                ${formatNumber(v)}+
              </button>
            ))}
          </div>
        </div>

        {qualifiedCandidates.length === 0 ? (
          <p className="text-xs text-slate-400 bg-[#07070D]/60 border border-white/8 rounded-xl px-4 py-3">
            لا يوجد عملاء تخطت طلباتهم المكتملة ${formatNumber(Number(thresholdDollars) || 0)} حتى الآن — يمكنك إضافة أي عميل أو وكالة يدوياً من النموذج بالأسفل.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {qualifiedCandidates.map((c) => (
              <div
                key={c.userId}
                className="rounded-xl bg-[#07070D]/80 border border-white/12 p-3 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-xs sm:text-sm text-white truncate">
                      {c.displayName || c.email.split('@')[0]}
                    </span>
                    {c.platformCode && (
                      <span className="text-[10px] font-mono-tabular text-[#FACC15] bg-white/5 px-1.5 py-0.5 rounded">
                        {c.platformCode}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-emerald-300 font-mono-tabular">
                    شحنات مكتملة: {formatPriceUsd(c.completedSpentCents)} ({c.completedOrdersCount} طلب)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleLoadCandidate(c)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer ${
                    c.alreadyFeatured
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                      : 'bg-[#FACC15] hover:bg-amber-300 text-[#07070D]'
                  }`}
                >
                  {c.alreadyFeatured ? 'معروض (إضافة/تحديث)' : 'ترشيح للواجهة'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Form with Live Imperial Circular Preview */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-[#12121F]/95 border border-[#FACC15]/30 p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
            {editingId !== null ? (
              <>
                <Edit3 className="w-4 h-4 text-[#FACC15]" />
                <span>تعديل البطاقة المميزة</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 text-[#FACC15]" />
                <span>إضافة عميل VIP أو وكالة بارزة للواجهة الأمامية</span>
              </>
            )}
          </h3>
          {editingId !== null && (
            <button
              type="button"
              onClick={() => resetForm()}
              className="px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-slate-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إلغاء التعديل</span>
            </button>
          )}
        </div>

        {/* Kind Tabs */}
        <div className="grid grid-cols-2 gap-2.5 max-w-md">
          <button
            type="button"
            onClick={() => {
              setKind('vip_customer');
              if (!editingId) {
                setBadgeText('VIP الإمبراطور');
                setFrameStyle('imperial_gold');
              }
            }}
            className={`h-11 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
              kind === 'vip_customer'
                ? 'bg-[#FACC15] text-[#07070D] border-[#FACC15]'
                : 'bg-[#07070D] text-slate-300 border-white/15 hover:border-[#FACC15]/40'
            }`}
          >
            <Crown className="w-4 h-4" />
            <span>عميل مميز (VIP)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setKind('featured_agency');
              if (!editingId) {
                setBadgeText('وكالة معتمدة');
                setFrameStyle('royal_amethyst');
              }
            }}
            className={`h-11 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
              kind === 'featured_agency'
                ? 'bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white border-purple-400'
                : 'bg-[#07070D] text-slate-300 border-white/15 hover:border-purple-400/40'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>وكالة بارزة</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Fields */}
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {kind === 'featured_agency' ? 'اسم الوكالة *' : 'اسم العميل *'}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={kind === 'featured_agency' ? 'مثال: وكالة الصقر الذهبي' : 'مثال: الأمير محمد'}
                className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">الشارة الملكية (Badge)</label>
              <input
                type="text"
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder={kind === 'featured_agency' ? 'وكالة معتمدة' : 'VIP الإمبراطور'}
                className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-[#FACC15] text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {kind === 'featured_agency' ? 'وصف الوكالة أو التخصص' : 'الوصف المختصر للعميل'}
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder={
                  kind === 'featured_agency'
                    ? 'مثال: أسرع وكالة شحن ودعم في الخليج ومصر'
                    : 'مثال: تخطى $1,000 في شحنات المتجر'
                }
                className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {kind === 'featured_agency' ? 'الموقع / المدينة / الدولة' : 'البلد أو لقب إضافي (اختياري)'}
              </label>
              <input
                type="text"
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                placeholder={kind === 'featured_agency' ? 'مثال: القاهرة — مصر' : 'مثال: الرياض'}
                className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
              />
            </div>

            {/* Avatar Upload + URL */}
            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs text-slate-300">
                {kind === 'featured_agency' ? 'شعار أو صورة الوكالة' : 'الصورة الشخصية للعميل'}
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-2 px-3.5 h-10 rounded-xl bg-purple-600/25 hover:bg-purple-600/35 border border-purple-400/40 text-xs font-bold text-purple-100 cursor-pointer shrink-0">
                  {uploadingAvatar ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4 text-[#FACC15]" />
                  )}
                  <span>رفع صورة من الجهاز</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleAvatarUpload(f);
                    }}
                  />
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="أو الصق رابط https:// للصورة..."
                  className="flex-1 min-w-[200px] h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-xs"
                />
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    className="h-10 px-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs cursor-pointer"
                  >
                    مسح الصورة
                  </button>
                )}
              </div>
            </div>

            {/* Total Spent & Public Visibility */}
            <div>
              <label className="block text-xs text-slate-300 mb-1">إجمالي الشحنات ($ اختياري)</label>
              <input
                type="number"
                dir="ltr"
                step="0.01"
                min="0"
                value={totalSpentDollars}
                onChange={(e) => setTotalSpentDollars(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-[#FACC15] font-mono-tabular font-bold text-sm"
              />
            </div>

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none h-10 px-3 rounded-xl bg-[#07070D] border border-white/12 w-full">
                <input
                  type="checkbox"
                  checked={showAmount}
                  onChange={(e) => setShowAmount(e.target.checked)}
                  className="accent-[#FACC15]"
                />
                <span>إظهار قيمة الشحنات للزوار في الواجهة</span>
              </label>
            </div>

            {/* Imperial Frame Style Selector */}
            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs text-slate-300">شكل الإطار الإمبراطوري الدائري</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(Object.keys(IMPERIAL_FRAME_STYLES) as ImperialFrameStyle[]).map((styleKey) => {
                  const meta = IMPERIAL_FRAME_STYLES[styleKey];
                  const selected = frameStyle === styleKey;
                  return (
                    <button
                      key={styleKey}
                      type="button"
                      onClick={() => setFrameStyle(styleKey)}
                      className={`p-2 rounded-xl border text-xs font-semibold flex flex-col items-center gap-2 cursor-pointer transition-all ${
                        selected
                          ? 'bg-[#1B1633] border-[#FACC15] text-white'
                          : 'bg-[#07070D] border-white/10 text-slate-400 hover:border-white/30'
                      }`}
                    >
                      <ImperialCircularAvatar
                        imageUrl={avatarUrl}
                        name={title || 'VIP'}
                        frameStyle={styleKey}
                        size="sm"
                      />
                      <span className="truncate max-w-full text-[11px]">{meta.labelAr}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Display Duration Selector */}
            <div className="sm:col-span-2 space-y-2 pt-1">
              <label className="block text-xs text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#FACC15]" />
                <span>مدة العرض في الواجهة الأمامية (تُخفى تلقائياً عند الانتهاء)</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {DURATION_PRESETS.map((preset) => {
                  const active = durationMode === 'preset' && displayDays === preset.days;
                  return (
                    <button
                      key={String(preset.days)}
                      type="button"
                      onClick={() => {
                        setDurationMode('preset');
                        setDisplayDays(preset.days);
                      }}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                        active
                          ? 'bg-[#FACC15] text-[#07070D] border-[#FACC15]'
                          : 'bg-[#07070D] text-slate-300 border-white/15 hover:border-[#FACC15]/45'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setDurationMode('custom')}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                    durationMode === 'custom'
                      ? 'bg-[#FACC15] text-[#07070D] border-[#FACC15]'
                      : 'bg-[#07070D] text-slate-300 border-white/15 hover:border-[#FACC15]/45'
                  }`}
                >
                  مدة مخصصة بالأيام
                </button>

                {durationMode === 'custom' && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      dir="ltr"
                      min="1"
                      max="3650"
                      value={customDaysInput}
                      onChange={(e) => setCustomDaysInput(e.target.value)}
                      className="w-20 h-9 px-2.5 rounded-lg bg-[#07070D] border border-[#FACC15]/50 text-[#FACC15] font-mono-tabular font-bold text-xs text-center"
                    />
                    <span className="text-xs text-slate-300">يوم</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live Card Preview */}
          <div className="lg:col-span-4 rounded-2xl bg-gradient-to-b from-[#17122E] via-[#100D1E] to-[#07070D] border border-[#FACC15]/35 p-5 flex flex-col items-center text-center space-y-3">
            <span className="text-[11px] font-bold text-slate-400">معاينة مباشرة كما يراها الزائر</span>
            <ImperialCircularAvatar
              imageUrl={avatarUrl}
              name={title || (kind === 'featured_agency' ? 'وكالة' : 'VIP')}
              frameStyle={frameStyle}
              size="lg"
            />
            <span
              className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-extrabold ${
                IMPERIAL_FRAME_STYLES[frameStyle].badgeClasses
              }`}
            >
              {badgeText || (kind === 'featured_agency' ? 'وكالة معتمدة' : 'VIP الإمبراطور')}
            </span>
            <div className="space-y-1 max-w-full">
              <h4 className="font-display font-extrabold text-base text-white truncate">
                {title || (kind === 'featured_agency' ? 'اسم الوكالة المميزة' : 'اسم العميل المميز')}
              </h4>
              {subtitle && <p className="text-xs text-slate-300 line-clamp-2">{subtitle}</p>}
              {locationText && (
                <p className="text-[11px] text-slate-400 inline-flex items-center justify-center gap-1">
                  <MapPin className="w-3 h-3 text-[#FACC15]" />
                  <span>{locationText}</span>
                </p>
              )}
              {showAmount && Number(totalSpentDollars) > 0 && (
                <p className="text-xs font-mono-tabular font-bold text-emerald-300 pt-1">
                  إجمالي الشحنات: {formatPriceUsd(Math.round(Number(totalSpentDollars) * 100))}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-white/10">
          <button
            type="submit"
            disabled={saving}
            className="shimmer-btn h-11 px-6 rounded-xl bg-gradient-to-l from-[#FACC15] to-[#EAB308] text-[#07070D] font-display font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{editingId !== null ? 'حفظ التعديلات وتحديث المدة' : 'نشر في الواجهة الأمامية الآن'}</span>
          </button>
        </div>
      </form>

      {/* Current List of VIP Customers & Agencies */}
      <div className="rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm sm:text-base font-bold text-white">
            القائمة الحالية في الواجهة الأمامية ({spotlights.length})
          </h3>
        </div>

        {spotlights.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-slate-400 bg-[#07070D]/50 rounded-xl border border-white/8">
            لم تتم إضافة أي عملاء VIP أو وكالات مميزة بعد. استخدم النموذج أعلاه لإضافة أول عميل أو وكالة!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {spotlights.map((item) => {
              const rem = formatRemainingTimeAr(item.expiresAt);
              const busy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                    !item.isActive || rem.expired
                      ? 'bg-[#0A0A14]/80 border-white/10 opacity-75'
                      : 'bg-[#0B0B17]/95 border-[#FACC15]/30'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <ImperialCircularAvatar
                      imageUrl={item.avatarUrl}
                      name={item.title}
                      frameStyle={item.frameStyle}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display font-extrabold text-sm text-white truncate">
                          {item.title}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                            item.kind === 'featured_agency'
                              ? 'bg-purple-500/20 text-purple-200 border border-purple-400/35'
                              : 'bg-amber-500/20 text-[#FACC15] border border-[#FACC15]/35'
                          }`}
                        >
                          {item.kind === 'featured_agency' ? 'وكالة بارزة' : 'عميل VIP'}
                        </span>
                        {!item.isActive && (
                          <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-500/20 text-slate-300">
                            متوقف مؤقتاً
                          </span>
                        )}
                      </div>

                      {item.subtitle && (
                        <p className="text-xs text-slate-300 truncate">{item.subtitle}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            rem.expired ? 'text-rose-300' : 'text-emerald-300'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          <span>{rem.text}</span>
                        </span>
                        {item.showAmount && item.totalSpentCents > 0 && (
                          <span className="font-mono-tabular text-[#FACC15]">
                            · {formatPriceUsd(item.totalSpentCents)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick Duration Extend & Management Controls */}
                  <div className="pt-2.5 border-t border-white/8 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleQuickPatch(item.id, { extendDays: 1 }, 'تم تمديد العرض يوماً واحداً.')
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                    >
                      +يوم
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleQuickPatch(item.id, { extendDays: 7 }, 'تم تمديد العرض أسبوعاً كاملاً.')
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                    >
                      +أسبوع
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleQuickPatch(
                          item.id,
                          { resetTimer: true, isActive: true },
                          'تم تجديد مدة العرض من جديد.'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-slate-200 text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>تجديد</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleQuickPatch(
                          item.id,
                          { isActive: !item.isActive },
                          item.isActive ? 'تم إخفاء البطاقة مؤقتاً.' : 'تم إظهار البطاقة في الواجهة.'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-slate-200 text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      {item.isActive ? (
                        <>
                          <EyeOff className="w-3 h-3" />
                          <span>إخفاء</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3 h-3" />
                          <span>إظهار</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStartEdit(item)}
                      className="px-2.5 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/35 text-purple-200 text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>تعديل</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(item)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 mr-auto"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
