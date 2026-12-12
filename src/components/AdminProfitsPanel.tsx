import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Calculator,
  Check,
  Coins,
  Layers,
  Loader2,
  Percent,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  AdminProfitReport,
  OrderRecord,
  ProfitTierRule,
  StoreApp,
} from '../types/store';
import { formatDateTimeAr, formatNumber, formatPriceUsd } from '../utils/format';
import {
  computeMarginBpsFromCostAndSell,
  computeSellRateFromCostAndMargin,
  formatMarginPercent,
  resolveTierSellRateCents,
} from '../utils/pricing';
import { AppArtwork } from './AppArtwork';

interface AdminProfitsPanelProps {
  apps: StoreApp[];
  orders: OrderRecord[];
  profitReport: AdminProfitReport | null;
  egpExchangeRate: number;
  getToken: () => Promise<string | null>;
  onRefreshOverview: () => Promise<void>;
  onCatalogUpdated: () => void;
  onNotify: (msg: string) => void;
}

interface AppProfitDraft {
  costDollars: string;
  marginPct: string;
  tieredPricingEnabled: boolean;
  tiers: Array<{
    minCoins: string;
    marginPct: string;
    label: string;
  }>;
  syncSellRate: boolean;
  syncPackages: boolean;
  backfillUncostedOrders: boolean;
}

function centsToDollarsInput(cents: number): string {
  if (!cents || cents <= 0) return '';
  return (cents / 100).toFixed(2);
}

function bpsToPctInput(bps: number): string {
  if (!Number.isFinite(bps) || bps === 0) return '0';
  const pct = bps / 100;
  return Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace(/\.?0+$/, '');
}

function pctInputToBps(raw: string): number {
  const num = parseFloat(raw);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function dollarsInputToCents(raw: string): number {
  const num = parseFloat(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

function formatPriceEgp(cents: number, rate: number): string {
  const egp = (cents / 100) * Math.max(1, rate);
  return `${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: Math.abs(egp) >= 100 ? 0 : 1,
  }).format(egp)} ج.م`;
}

export function AdminProfitsPanel({
  apps,
  orders,
  profitReport,
  egpExchangeRate,
  getToken,
  onRefreshOverview,
  onCatalogUpdated,
  onNotify,
}: AdminProfitsPanelProps) {
  const [appDrafts, setAppDrafts] = useState<Record<number, AppProfitDraft>>({});
  const [expandedAppId, setExpandedAppId] = useState<number | null>(null);
  const [savingAppId, setSavingAppId] = useState<number | null>(null);
  const [appSearch, setAppSearch] = useState('');
  const [appFilter, setAppFilter] = useState<'all' | 'configured' | 'unconfigured' | 'tiered'>(
    'all'
  );

  // Bulk apply state
  const [bulkMarginPct, setBulkMarginPct] = useState('10');
  const [bulkApplyTiers, setBulkApplyTiers] = useState(false);
  const [bulkTieredEnabled, setBulkTieredEnabled] = useState(true);
  const [bulkTiers, setBulkTiers] = useState<
    Array<{ minCoins: string; marginPct: string; label: string }>
  >([
    { minCoins: '100', marginPct: '15', label: 'شريحة صغيرة' },
    { minCoins: '10000', marginPct: '10', label: 'شريحة متوسطة' },
    { minCoins: '50000', marginPct: '6', label: 'شريحة الجملة' },
  ]);
  const [bulkSyncSellRate, setBulkSyncSellRate] = useState(true);
  const [bulkSyncPackages, setBulkSyncPackages] = useState(true);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Backfill & order-level cost adjustment
  const [backfillBusy, setBackfillBusy] = useState(false);
  const [reportTab, setReportTab] = useState<'by_app' | 'orders_ledger'>('by_app');
  const [orderCostDrafts, setOrderCostDrafts] = useState<Record<number, string>>({});
  const [savingOrderCostId, setSavingOrderCostId] = useState<number | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  useEffect(() => {
    const nextDrafts: Record<number, AppProfitDraft> = {};
    for (const app of apps) {
      const costCents = app.costRatePriceCents ?? 0;
      const effectiveMarginBps =
        app.profitMarginBps && app.profitMarginBps !== 0
          ? app.profitMarginBps
          : costCents > 0
            ? computeMarginBpsFromCostAndSell(costCents, app.ratePriceCents)
            : 0;

      nextDrafts[app.id] = {
        costDollars: centsToDollarsInput(costCents),
        marginPct: bpsToPctInput(effectiveMarginBps),
        tieredPricingEnabled: Boolean(app.tieredPricingEnabled),
        tiers: (app.profitTiers ?? []).map((t) => ({
          minCoins: String(t.minCoins),
          marginPct: bpsToPctInput(t.marginBps),
          label: t.label ?? '',
        })),
        syncSellRate: costCents > 0,
        syncPackages: false,
        backfillUncostedOrders: false,
      };
    }
    setAppDrafts(nextDrafts);
  }, [apps]);

  useEffect(() => {
    const drafts: Record<number, string> = {};
    for (const ord of orders.slice(0, 80)) {
      drafts[ord.id] =
        ord.costCentsSnapshot !== null && ord.costCentsSnapshot !== undefined
          ? (ord.costCentsSnapshot / 100).toFixed(2)
          : '';
    }
    setOrderCostDrafts(drafts);
  }, [orders]);

  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return apps.filter((app) => {
      if (appFilter === 'configured' && !(app.costRatePriceCents && app.costRatePriceCents > 0)) {
        return false;
      }
      if (appFilter === 'unconfigured' && app.costRatePriceCents && app.costRatePriceCents > 0) {
        return false;
      }
      if (appFilter === 'tiered' && !app.tieredPricingEnabled) {
        return false;
      }
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.nameAr.toLowerCase().includes(q) ||
        app.slug.toLowerCase().includes(q)
      );
    });
  }, [apps, appFilter, appSearch]);

  const recentCompletedOrActiveOrders = useMemo(
    () => orders.filter((o) => o.status !== 'rejected').slice(0, 60),
    [orders]
  );

  const updateDraft = (appId: number, updater: (prev: AppProfitDraft) => AppProfitDraft) => {
    setAppDrafts((prev) => {
      const current = prev[appId];
      if (!current) return prev;
      return { ...prev, [appId]: updater(current) };
    });
  };

  const handleSaveAppProfit = async (app: StoreApp) => {
    const draft = appDrafts[app.id];
    if (!draft) return;
    setPanelError(null);
    setSavingAppId(app.id);

    try {
      const token = await getToken();
      if (!token) return;

      const costRatePriceCents = dollarsInputToCents(draft.costDollars);
      const profitMarginBps = pctInputToBps(draft.marginPct);
      const profitTiers: ProfitTierRule[] = draft.tiers
        .filter((t) => t.minCoins.trim() !== '')
        .map((t) => ({
          minCoins: Math.max(1, Math.round(Number(t.minCoins) || 0)),
          marginBps: pctInputToBps(t.marginPct),
          label: t.label.trim() || undefined,
        }));

      const res = await fetch(`/api/admin/profits/app/${app.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          costRatePriceCents,
          profitMarginBps,
          tieredPricingEnabled: draft.tieredPricingEnabled,
          profitTiers,
          syncSellRate: draft.syncSellRate && costRatePriceCents > 0,
          syncPackages: draft.syncPackages,
          backfillUncostedOrders: draft.backfillUncostedOrders && costRatePriceCents > 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPanelError(data.error || 'تعذر حفظ تسعير وأرباح التطبيق.');
        return;
      }

      onNotify(`تم حفظ تكلفة ونسبة ربح ${app.name} بنجاح.`);
      await onRefreshOverview();
      onCatalogUpdated();
    } catch {
      setPanelError('حدث خطأ في الاتصال أثناء حفظ إعدادات الربح.');
    } finally {
      setSavingAppId(null);
    }
  };

  const handleBulkApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setPanelError(null);
    setBulkBusy(true);
    try {
      const token = await getToken();
      if (!token) return;

      const profitMarginBps = pctInputToBps(bulkMarginPct);
      const profitTiers: ProfitTierRule[] = bulkApplyTiers
        ? bulkTiers
            .filter((t) => t.minCoins.trim() !== '')
            .map((t) => ({
              minCoins: Math.max(1, Math.round(Number(t.minCoins) || 0)),
              marginBps: pctInputToBps(t.marginPct),
              label: t.label.trim() || undefined,
            }))
        : [];

      const res = await fetch('/api/admin/profits/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          profitMarginBps,
          applyTiersToo: bulkApplyTiers,
          tieredPricingEnabled: bulkApplyTiers ? bulkTieredEnabled : undefined,
          profitTiers: bulkApplyTiers ? profitTiers : undefined,
          syncSellRate: bulkSyncSellRate,
          syncPackages: bulkSyncPackages,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPanelError(data.error || 'تعذر تطبيق الإعدادات الجماعية.');
        return;
      }

      onNotify(`تم تطبيق قاعدة الأرباح على ${data.updatedCount ?? apps.length} تطبيقات.`);
      await onRefreshOverview();
      onCatalogUpdated();
    } catch {
      setPanelError('حدث خطأ أثناء تطبيق قاعدة الأرباح الجماعية.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBackfillAll = async () => {
    setPanelError(null);
    setBackfillBusy(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/profits/backfill', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setPanelError(data.error || 'تعذر احتساب تكلفة الطلبات السابقة.');
        return;
      }
      onNotify(`تم احتساب تكلفة وأرباح ${data.updatedCount ?? 0} طلبات سابقة.`);
      await onRefreshOverview();
    } catch {
      setPanelError('حدث خطأ أثناء احتساب تكلفة الطلبات السابقة.');
    } finally {
      setBackfillBusy(false);
    }
  };

  const handleSaveOrderCost = async (order: OrderRecord) => {
    const raw = (orderCostDrafts[order.id] ?? '').trim();
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setPanelError('يرجى إدخال قيمة تكلفة صحيحة بالدولار ($).');
      return;
    }
    setPanelError(null);
    setSavingOrderCostId(order.id);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/profits/orders/${order.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ costCents: Math.round(parsed * 100) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPanelError(data.error || 'تعذر حفظ تكلفة الطلب.');
        return;
      }
      onNotify(`تم تحديث التكلفة وصافي الربح للطلب ${order.orderNumber}.`);
      await onRefreshOverview();
    } catch {
      setPanelError('تعذر الاتصال بالخادم لتحديث تكلفة الطلب.');
    } finally {
      setSavingOrderCostId(null);
    }
  };

  const maxDailyRevenue = useMemo(() => {
    if (!profitReport?.dailySeries.length) return 1;
    return Math.max(1, ...profitReport.dailySeries.map((d) => d.revenueCents));
  }, [profitReport]);

  return (
    <section className="space-y-6 w-full min-w-0">
      {panelError && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-xs sm:text-sm text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{panelError}</span>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#FACC15]" />
              <span>مركز الأرباح والتسعير الذكي (خاص بالمالك فقط)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {profitReport?.timezoneLabel || 'توقيت القاهرة (مصر)'} · سعر الصرف المعتمد:{' '}
              <span className="font-mono-tabular text-slate-200">
                1$ = {formatNumber(egpExchangeRate)} ج.م
              </span>{' '}
              · هذه الأرقام مخفية تماماً عن العملاء والمديرين الفرعيين.
            </p>
          </div>

          {profitReport && profitReport.uncostedCompletedCount > 0 && (
            <button
              type="button"
              disabled={backfillBusy}
              onClick={() => {
                void handleBackfillAll();
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {backfillBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>
                احتساب تكلفة {profitReport.uncostedCompletedCount} طلبات مكتملة غير مسجلة
              </span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              key: 'today',
              title: 'أرباح اليوم',
              summary: profitReport?.today,
              accent: 'text-emerald-300',
              border: 'border-emerald-400/30',
              emptyHint: 'لا توجد طلبات مكتملة اليوم',
            },
            {
              key: 'month',
              title: 'أرباح هذا الشهر',
              summary: profitReport?.month,
              accent: 'text-[#FACC15]',
              border: 'border-[#FACC15]/35',
              emptyHint: 'لا توجد طلبات مكتملة هذا الشهر',
            },
            {
              key: 'allTime',
              title: 'إجمالي أرباح المنصة',
              summary: profitReport?.allTime,
              accent: 'text-purple-200',
              border: 'border-purple-400/30',
              emptyHint: 'الإجمالي منذ بداية التشغيل',
            },
            {
              key: 'pending',
              title: 'أرباح طلبات قيد التنفيذ',
              summary: profitReport?.pendingPipeline,
              accent: 'text-sky-300',
              border: 'border-sky-400/30',
              emptyHint: 'طلبات جارية أو قيد المراجعة',
            },
          ].map((card) => {
            const sum = card.summary;
            return (
              <div
                key={card.key}
                className={`rounded-2xl bg-[#12121F]/95 border ${card.border} p-4 space-y-2`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300">{card.title}</span>
                  <span className="text-[11px] font-mono-tabular text-slate-400">
                    {sum ? `${formatNumber(sum.ordersCount)} طلب` : '0 طلب'}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <span
                    dir="ltr"
                    className={`font-mono-tabular text-xl sm:text-2xl font-extrabold ${card.accent}`}
                  >
                    {formatPriceUsd(sum?.profitCents ?? 0)}
                  </span>
                  <span className="font-mono-tabular text-xs font-bold text-slate-300">
                    {formatPriceEgp(sum?.profitCents ?? 0, egpExchangeRate)}
                  </span>
                </div>

                <div className="pt-2 border-t border-white/8 flex items-center justify-between text-[11px] text-slate-400 font-mono-tabular">
                  <span>مبيعات: {formatPriceUsd(sum?.revenueCents ?? 0)}</span>
                  <span>تكلفة: {formatPriceUsd(sum?.costCents ?? 0)}</span>
                  <span className="text-slate-200 font-bold">
                    {sum && sum.costedOrdersCount > 0
                      ? `هامش ${formatMarginPercent(sum.marginBps)}`
                      : 'هامش —'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 14-Day Daily Breakdown */}
      {profitReport && profitReport.dailySeries.length > 0 && (
        <div className="rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#FACC15]" />
              <h3 className="font-display text-base font-bold text-white">
                حركة الأرباح والمبيعات اليومية (آخر 14 يوماً)
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">
              المبيعات المكتملة مقابل صافي الربح اليومي
            </span>
          </div>

          <div className="grid grid-cols-7 sm:grid-cols-[repeat(14,minmax(0,1fr))] gap-2 items-end pt-2">
            {profitReport.dailySeries.map((day) => {
              const revPct = Math.max(
                day.revenueCents > 0 ? 8 : 3,
                Math.round((day.revenueCents / maxDailyRevenue) * 100)
              );
              const profPct =
                day.revenueCents > 0 && day.profitCents > 0
                  ? Math.min(100, Math.max(6, Math.round((day.profitCents / day.revenueCents) * 100)))
                  : 0;
              return (
                <div
                  key={day.dateKey}
                  title={`${day.labelAr}: مبيعات ${formatPriceUsd(day.revenueCents)} | صافي ربح ${formatPriceUsd(day.profitCents)} (${day.ordersCount} طلب)`}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <span
                    dir="ltr"
                    className="text-[10px] font-mono-tabular text-emerald-300 opacity-85 group-hover:opacity-100 truncate max-w-full"
                  >
                    {day.profitCents > 0 ? `$${(day.profitCents / 100).toFixed(0)}` : '·'}
                  </span>
                  <div className="w-full h-24 rounded-lg bg-[#07070D] border border-white/8 flex items-end overflow-hidden p-0.5">
                    <div
                      className="w-full rounded-md bg-purple-500/35 relative overflow-hidden transition-all"
                      style={{ height: `${revPct}%` }}
                    >
                      {profPct > 0 && (
                        <div
                          className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-emerald-500 to-emerald-400/80"
                          style={{ height: `${profPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-400 whitespace-nowrap">
                    {day.labelAr}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bulk Profit & Tiers Rule */}
      <form
        onSubmit={handleBulkApply}
        className="rounded-2xl bg-[#12121F]/90 border border-[#FACC15]/30 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Percent className="w-4 h-4 text-[#FACC15]" />
              <span>قاعدة الربح والشرائح السريعة (تطبيق على كل التطبيقات دفعة واحدة)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              حدد نسبة ربح عامة أو قالب شرائح للكميات وطبّقها فوراً على كل التطبيقات المسجّل تكلفتها.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-xs text-slate-300 mb-1">
              نسبة الربح الافتراضية (%)
            </label>
            <input
              type="number"
              dir="ltr"
              step="0.1"
              min="-50"
              max="500"
              value={bulkMarginPct}
              onChange={(e) => setBulkMarginPct(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-[#FACC15] font-mono-tabular font-bold text-sm"
            />
          </div>

          <div className="md:col-span-6 flex flex-wrap items-center gap-4 pb-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={bulkSyncSellRate}
                onChange={(e) => setBulkSyncSellRate(e.target.checked)}
              />
              <span>تحديث سعر البيع الأساسي تلقائياً</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={bulkSyncPackages}
                onChange={(e) => setBulkSyncPackages(e.target.checked)}
              />
              <span>تحديث أسعار الباقات تلقائياً</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={bulkApplyTiers}
                onChange={(e) => setBulkApplyTiers(e.target.checked)}
              />
              <span>تطبيق قالب الشرائح أيضاً</span>
            </label>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={bulkBusy}
              className="shimmer-btn w-full h-10 px-4 rounded-xl bg-[#FACC15] hover:bg-amber-300 text-[#07070D] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {bulkBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>تطبيق على جميع التطبيقات</span>
            </button>
          </div>
        </div>

        {bulkApplyTiers && (
          <div className="rounded-xl bg-[#07070D]/90 border border-white/10 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkTieredEnabled}
                  onChange={(e) => setBulkTieredEnabled(e.target.checked)}
                />
                <span>تفعيل التسعير بالشرائح في جميع التطبيقات</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  setBulkTiers((prev) => [
                    ...prev,
                    { minCoins: '100000', marginPct: '5', label: 'شريحة VIP' },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/35 text-xs text-purple-200 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة شريحة</span>
              </button>
            </div>
            <div className="space-y-2">
              {bulkTiers.map((tier, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-4">
                    <input
                      type="number"
                      min={1}
                      dir="ltr"
                      value={tier.minCoins}
                      onChange={(e) =>
                        setBulkTiers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, minCoins: e.target.value } : row
                          )
                        )
                      }
                      placeholder="من كمية (مثال: 10000)"
                      className="w-full h-8 px-2.5 rounded-lg bg-[#12121F] border border-white/15 text-white font-mono-tabular text-xs"
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="number"
                      step="0.1"
                      dir="ltr"
                      value={tier.marginPct}
                      onChange={(e) =>
                        setBulkTiers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, marginPct: e.target.value } : row
                          )
                        )
                      }
                      placeholder="نسبة الربح %"
                      className="w-full h-8 px-2.5 rounded-lg bg-[#12121F] border border-white/15 text-[#FACC15] font-mono-tabular text-xs font-bold"
                    />
                  </div>
                  <div className="col-span-4">
                    <input
                      type="text"
                      value={tier.label}
                      onChange={(e) =>
                        setBulkTiers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, label: e.target.value } : row
                          )
                        )
                      }
                      placeholder="وصف الشريحة"
                      className="w-full h-8 px-2.5 rounded-lg bg-[#12121F] border border-white/15 text-white text-xs"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setBulkTiers((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 rounded-lg text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Per-App Wholesale Cost, Margin % & Tiered Pricing */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-purple-300" />
              <span>التكلفة ونسبة الربح وشرائح كل تطبيق ({apps.length})</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              أدخل تكلفة الشراء عليك لكل تطبيق، ونسبة ربحك أو شرائح الكميات، وسيتم حساب أرباح كل طلب وسعر البيع تلقائياً.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder="ابحث عن تطبيق..."
                className="h-9 pr-9 pl-3 rounded-xl bg-[#12121F] border border-white/15 text-xs text-white placeholder:text-slate-500 w-48"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#12121F] border border-white/10">
              {(
                [
                  ['all', 'الكل'],
                  ['configured', 'مضبوط التكلفة'],
                  ['unconfigured', 'بدون تكلفة'],
                  ['tiered', 'بشرائح'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAppFilter(key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    appFilter === key
                      ? 'bg-[#8B5CF6] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {filteredApps.length === 0 ? (
            <div className="rounded-2xl bg-[#12121F]/90 border border-white/10 p-8 text-center text-sm text-slate-400">
              لا توجد تطبيقات مطابقة للتصفية الحالية.
            </div>
          ) : (
            filteredApps.map((app) => {
              const draft = appDrafts[app.id];
              if (!draft) return null;

              const costCents = dollarsInputToCents(draft.costDollars);
              const marginBps = pctInputToBps(draft.marginPct);
              const previewSellCents =
                costCents > 0
                  ? draft.syncSellRate
                    ? computeSellRateFromCostAndMargin(costCents, marginBps)
                    : app.ratePriceCents
                  : app.ratePriceCents;
              const previewUnitProfitCents =
                costCents > 0 ? previewSellCents - costCents : 0;
              const isExpanded = expandedAppId === app.id;
              const isBusy = savingAppId === app.id;
              const hasSavedCost = Boolean(app.costRatePriceCents && app.costRatePriceCents > 0);

              return (
                <div
                  key={`profit-app-${app.id}`}
                  className="rounded-2xl bg-[#12121F]/95 border border-purple-400/20 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <AppArtwork imageUrl={app.imageUrl} name={app.name} className="w-11 h-11 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-display font-bold text-base text-white truncate">
                            {app.name}
                          </h4>
                          <span className="text-xs text-slate-400">· {app.nameAr}</span>
                          {hasSavedCost ? (
                            <span className="text-[11px] font-semibold text-emerald-300">
                              · التكلفة مضبوطة
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-amber-300">
                              · أدخل سعر التكلفة
                            </span>
                          )}
                          {draft.tieredPricingEnabled && (
                            <span className="text-[11px] font-semibold text-purple-300">
                              · شرائح مفعّلة ({draft.tiers.length})
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
                          الوحدة: {formatNumber(app.rateCoins)} {app.currencyUnit} · سعر البيع الحالي للعميل:{' '}
                          <span className="text-white font-bold">
                            {formatPriceUsd(app.ratePriceCents)}
                          </span>{' '}
                          ({formatPriceEgp(app.ratePriceCents, egpExchangeRate)})
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedAppId(isExpanded ? null : app.id)
                        }
                        className="px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        {isExpanded
                          ? 'إخفاء شرائح الكمية'
                          : `إدارة شرائح الكمية (${draft.tiers.length})`}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          void handleSaveAppProfit(app);
                        }}
                        className="shimmer-btn px-4 py-1.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>حفظ التسعير</span>
                      </button>
                    </div>
                  </div>

                  {/* Base Cost & Margin Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-white/8">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        سعر التكلفة عليك (لكل {formatNumber(app.rateCoins)} {app.currencyUnit}) بالدولار
                      </label>
                      <input
                        type="number"
                        dir="ltr"
                        step="0.01"
                        min="0"
                        value={draft.costDollars}
                        onChange={(e) =>
                          updateDraft(app.id, (prev) => ({
                            ...prev,
                            costDollars: e.target.value,
                          }))
                        }
                        placeholder="مثال: 9.00"
                        className="w-full h-9 px-3 rounded-lg bg-[#07070D] border border-white/15 text-white font-mono-tabular font-bold text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        نسبة الربح الافتراضية (%)
                      </label>
                      <input
                        type="number"
                        dir="ltr"
                        step="0.1"
                        min="-50"
                        max="500"
                        value={draft.marginPct}
                        onChange={(e) =>
                          updateDraft(app.id, (prev) => ({
                            ...prev,
                            marginPct: e.target.value,
                          }))
                        }
                        placeholder="مثال: 10"
                        className="w-full h-9 px-3 rounded-lg bg-[#07070D] border border-white/15 text-[#FACC15] font-mono-tabular font-bold text-xs"
                      />
                    </div>

                    <div className="rounded-lg bg-[#07070D]/80 border border-white/10 px-3 py-1.5 flex flex-col justify-center">
                      <span className="text-[11px] text-slate-400">
                        سعر البيع المتوقع للوحدة
                      </span>
                      <div className="flex items-baseline gap-2 font-mono-tabular">
                        <span className="text-sm font-bold text-white">
                          {formatPriceUsd(previewSellCents)}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          ({formatPriceEgp(previewSellCents, egpExchangeRate)})
                        </span>
                      </div>
                    </div>

                    <div className="rounded-lg bg-[#07070D]/80 border border-white/10 px-3 py-1.5 flex flex-col justify-center">
                      <span className="text-[11px] text-slate-400">
                        صافي ربحك لكل {formatNumber(app.rateCoins)} {app.currencyUnit}
                      </span>
                      <div className="flex items-baseline gap-2 font-mono-tabular">
                        <span
                          className={`text-sm font-bold ${
                            previewUnitProfitCents >= 0 ? 'text-emerald-300' : 'text-rose-400'
                          }`}
                        >
                          {costCents > 0 ? formatPriceUsd(previewUnitProfitCents) : '—'}
                        </span>
                        {costCents > 0 && (
                          <span className="text-[11px] text-slate-400">
                            ({formatPriceEgp(previewUnitProfitCents, egpExchangeRate)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick options row */}
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.syncSellRate}
                        onChange={(e) =>
                          updateDraft(app.id, (prev) => ({
                            ...prev,
                            syncSellRate: e.target.checked,
                          }))
                        }
                      />
                      <span>تطبيق على سعر البيع للعميل تلقائياً</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.syncPackages}
                        onChange={(e) =>
                          updateDraft(app.id, (prev) => ({
                            ...prev,
                            syncPackages: e.target.checked,
                          }))
                        }
                      />
                      <span>تحديث أسعار الباقات ({app.packages.length})</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.backfillUncostedOrders}
                        onChange={(e) =>
                          updateDraft(app.id, (prev) => ({
                            ...prev,
                            backfillUncostedOrders: e.target.checked,
                          }))
                        }
                      />
                      <span>تطبيق على الطلبات السابقة غير المحسوبة</span>
                    </label>
                  </div>

                  {/* Tiered Pricing Brackets Editor */}
                  {isExpanded && (
                    <div className="rounded-xl bg-[#07070D]/90 border border-purple-400/25 p-4 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-white cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.tieredPricingEnabled}
                            onChange={(e) =>
                              updateDraft(app.id, (prev) => ({
                                ...prev,
                                tieredPricingEnabled: e.target.checked,
                              }))
                            }
                          />
                          <span>تفعيل شرائح الربح حسب الكمية لهذا التطبيق</span>
                        </label>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(app.id, (prev) => ({
                                ...prev,
                                tieredPricingEnabled: true,
                                tiers: [
                                  {
                                    minCoins: String(Math.max(1, app.minCoins)),
                                    marginPct: '15',
                                    label: 'كميات صغيرة',
                                  },
                                  {
                                    minCoins: String(Math.max(5000, app.rateCoins)),
                                    marginPct: '10',
                                    label: 'كميات متوسطة',
                                  },
                                  {
                                    minCoins: String(Math.max(25000, app.rateCoins * 5)),
                                    marginPct: '6',
                                    label: 'أسعار الجملة',
                                  },
                                ],
                              }))
                            }
                            className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-[11px] font-bold text-amber-200 cursor-pointer"
                          >
                            قالب شرائح جاهز (15% / 10% / 6%)
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(app.id, (prev) => {
                                const lastMin =
                                  prev.tiers.length > 0
                                    ? Number(prev.tiers[prev.tiers.length - 1].minCoins) || 10000
                                    : 0;
                                return {
                                  ...prev,
                                  tieredPricingEnabled: true,
                                  tiers: [
                                    ...prev.tiers,
                                    {
                                      minCoins: String(lastMin > 0 ? lastMin * 2 : app.minCoins),
                                      marginPct: prev.marginPct || '10',
                                      label: '',
                                    },
                                  ],
                                };
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/35 text-xs font-bold text-purple-200 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة شريحة</span>
                          </button>
                        </div>
                      </div>

                      {draft.tiers.length === 0 ? (
                        <p className="text-xs text-slate-400 py-2">
                          لا توجد شرائح كمية مضافة بعد. أضف شريحة لتحديد نسبة ربح مخصصة عند تجاوز كمية معينة من الـ {app.currencyUnit}.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-[11px] text-slate-400 px-1">
                            <span className="col-span-3">من كمية ({app.currencyUnit})</span>
                            <span className="col-span-2">نسبة الربح (%)</span>
                            <span className="col-span-3">مسمى الشريحة</span>
                            <span className="col-span-3">سعر البيع / صافي ربحك للوحدة</span>
                            <span className="col-span-1 text-left">حذف</span>
                          </div>

                          {draft.tiers.map((tier, idx) => {
                            const tMarginBps = pctInputToBps(tier.marginPct);
                            const tSellCents = resolveTierSellRateCents(
                              {
                                minCoins: Math.max(1, Number(tier.minCoins) || 1),
                                marginBps: tMarginBps,
                              },
                              costCents,
                              previewSellCents
                            );
                            const tProfitCents =
                              costCents > 0 ? tSellCents - costCents : 0;

                            return (
                              <div
                                key={idx}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg bg-[#12121F]/90 border border-white/8 p-2"
                              >
                                <div className="sm:col-span-3">
                                  <input
                                    type="number"
                                    min={1}
                                    dir="ltr"
                                    value={tier.minCoins}
                                    onChange={(e) =>
                                      updateDraft(app.id, (prev) => ({
                                        ...prev,
                                        tiers: prev.tiers.map((row, i) =>
                                          i === idx ? { ...row, minCoins: e.target.value } : row
                                        ),
                                      }))
                                    }
                                    placeholder="من كمية..."
                                    className="w-full h-8 px-2.5 rounded-lg bg-[#07070D] border border-white/15 text-white font-mono-tabular text-xs"
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <input
                                    type="number"
                                    step="0.1"
                                    dir="ltr"
                                    value={tier.marginPct}
                                    onChange={(e) =>
                                      updateDraft(app.id, (prev) => ({
                                        ...prev,
                                        tiers: prev.tiers.map((row, i) =>
                                          i === idx ? { ...row, marginPct: e.target.value } : row
                                        ),
                                      }))
                                    }
                                    placeholder="%"
                                    className="w-full h-8 px-2.5 rounded-lg bg-[#07070D] border border-white/15 text-[#FACC15] font-mono-tabular text-xs font-bold"
                                  />
                                </div>
                                <div className="sm:col-span-3">
                                  <input
                                    type="text"
                                    value={tier.label}
                                    onChange={(e) =>
                                      updateDraft(app.id, (prev) => ({
                                        ...prev,
                                        tiers: prev.tiers.map((row, i) =>
                                          i === idx ? { ...row, label: e.target.value } : row
                                        ),
                                      }))
                                    }
                                    placeholder="مثال: سعر الجملة"
                                    className="w-full h-8 px-2.5 rounded-lg bg-[#07070D] border border-white/15 text-white text-xs"
                                  />
                                </div>
                                <div className="sm:col-span-3 font-mono-tabular text-xs flex items-center gap-2">
                                  <span className="text-white font-bold">
                                    {formatPriceUsd(tSellCents)}
                                  </span>
                                  {costCents > 0 && (
                                    <span
                                      className={
                                        tProfitCents >= 0 ? 'text-emerald-300' : 'text-rose-400'
                                      }
                                    >
                                      (ربح {formatPriceUsd(tProfitCents)})
                                    </span>
                                  )}
                                </div>
                                <div className="sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateDraft(app.id, (prev) => ({
                                        ...prev,
                                        tiers: prev.tiers.filter((_, i) => i !== idx),
                                      }))
                                    }
                                    aria-label="حذف الشريحة"
                                    className="p-1.5 rounded-lg text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Profit Breakdown Tables: Per App & Orders Cost Ledger */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Calculator className="w-5 h-5 text-emerald-400" />
            <span>تقارير الأرباح التفصيلية</span>
          </h3>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#12121F] border border-white/10">
            <button
              type="button"
              onClick={() => setReportTab('by_app')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                reportTab === 'by_app'
                  ? 'bg-[#8B5CF6] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              أرباح كل تطبيق ({profitReport?.byApp.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setReportTab('orders_ledger')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                reportTab === 'orders_ledger'
                  ? 'bg-[#8B5CF6] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              دفتر أرباح الطلبات ({recentCompletedOrActiveOrders.length})
            </button>
          </div>
        </div>

        {reportTab === 'by_app' ? (
          <div className="rounded-2xl bg-[#12121F]/90 border border-purple-400/20 overflow-hidden">
            {!profitReport || profitReport.byApp.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                ستظهر تقارير أرباح التطبيقات فور اكتمال أول طلب شحن.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-[#07070D]/75 text-xs text-slate-400 border-b border-white/8">
                    <tr>
                      <th className="py-3 px-4 font-medium">التطبيق</th>
                      <th className="py-3 px-4 font-medium">الطلبات المكتملة</th>
                      <th className="py-3 px-4 font-medium">الكمية المباعة</th>
                      <th className="py-3 px-4 font-medium">إجمالي المبيعات</th>
                      <th className="py-3 px-4 font-medium">إجمالي التكلفة</th>
                      <th className="py-3 px-4 font-medium">صافي الربح ($)</th>
                      <th className="py-3 px-4 font-medium">صافي الربح (ج.م)</th>
                      <th className="py-3 px-4 font-medium">نسبة الهامش</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6 font-mono-tabular">
                    {profitReport.byApp.map((row) => (
                      <tr key={row.appId} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-4 font-sans">
                          <div className="flex items-center gap-2.5">
                            <AppArtwork imageUrl={row.imageUrl} name={row.appName} className="w-8 h-8" />
                            <div>
                              <p className="text-white font-semibold text-xs">{row.appName}</p>
                              <p className="text-[11px] text-slate-400">{row.appNameAr}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-200 whitespace-nowrap">
                          {formatNumber(row.completedOrdersCount)}
                        </td>
                        <td className="py-3 px-4 text-slate-200 whitespace-nowrap">
                          {formatNumber(row.coinsSold)} {row.currencyUnit}
                        </td>
                        <td className="py-3 px-4 text-white whitespace-nowrap">
                          {formatPriceUsd(row.revenueCents)}
                        </td>
                        <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                          {row.costedOrdersCount > 0 ? formatPriceUsd(row.costCents) : '—'}
                        </td>
                        <td
                          dir="ltr"
                          className={`py-3 px-4 font-bold whitespace-nowrap ${
                            row.profitCents >= 0 ? 'text-emerald-300' : 'text-rose-400'
                          }`}
                        >
                          {row.costedOrdersCount > 0 ? formatPriceUsd(row.profitCents) : '—'}
                        </td>
                        <td className="py-3 px-4 text-[#FACC15] font-bold whitespace-nowrap">
                          {row.costedOrdersCount > 0
                            ? formatPriceEgp(row.profitCents, egpExchangeRate)
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-200 whitespace-nowrap">
                          {row.costedOrdersCount > 0 ? formatMarginPercent(row.marginBps) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#12121F]/90 border border-purple-400/20 overflow-hidden">
            {recentCompletedOrActiveOrders.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                لا توجد طلبات مسجلة في الدفتر بعد.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-[#07070D]/75 text-xs text-slate-400 border-b border-white/8">
                    <tr>
                      <th className="py-3 px-4 font-medium">رقم الطلب</th>
                      <th className="py-3 px-4 font-medium">التطبيق / الكمية</th>
                      <th className="py-3 px-4 font-medium">سعر البيع</th>
                      <th className="py-3 px-4 font-medium">التكلفة الفعلية ($)</th>
                      <th className="py-3 px-4 font-medium">صافي الربح</th>
                      <th className="py-3 px-4 font-medium">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6 font-mono-tabular">
                    {recentCompletedOrActiveOrders.map((ord) => {
                      const draftCost = orderCostDrafts[ord.id] ?? '';
                      const parsedDraftCents = Math.round((parseFloat(draftCost) || 0) * 100);
                      const hasSavedCost =
                        ord.costCentsSnapshot !== null && ord.costCentsSnapshot !== undefined;
                      const previewProfit =
                        draftCost.trim() !== '' && Number.isFinite(parseFloat(draftCost))
                          ? ord.priceCentsSnapshot - parsedDraftCents
                          : hasSavedCost
                            ? ord.profitCentsSnapshot ??
                              ord.priceCentsSnapshot - (ord.costCentsSnapshot ?? 0)
                            : null;
                      const busy = savingOrderCostId === ord.id;

                      return (
                        <tr key={ord.id} className="hover:bg-white/[0.02]">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="text-[#FACC15] font-bold text-xs">
                              {ord.orderNumber}
                            </div>
                            <div className="text-[11px] font-sans text-slate-500">
                              {formatDateTimeAr(ord.createdAt)}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-sans whitespace-nowrap">
                            <div className="text-white text-xs font-semibold">
                              {ord.appNameSnapshot}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {ord.packageTitleSnapshot}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-white font-bold whitespace-nowrap">
                            {formatPriceUsd(ord.priceCentsSnapshot)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                dir="ltr"
                                step="0.01"
                                min="0"
                                value={draftCost}
                                onChange={(e) =>
                                  setOrderCostDrafts((prev) => ({
                                    ...prev,
                                    [ord.id]: e.target.value,
                                  }))
                                }
                                placeholder="0.00"
                                className="w-24 h-8 px-2 rounded-lg bg-[#07070D] border border-white/15 text-white text-xs"
                              />
                              <button
                                type="button"
                                disabled={busy || draftCost.trim() === ''}
                                onClick={() => {
                                  void handleSaveOrderCost(ord);
                                }}
                                aria-label="حفظ تكلفة الطلب"
                                className="h-8 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/35 text-emerald-200 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                              >
                                {busy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {previewProfit !== null ? (
                              <div>
                                <span
                                  dir="ltr"
                                  className={`font-bold ${
                                    previewProfit >= 0 ? 'text-emerald-300' : 'text-rose-400'
                                  }`}
                                >
                                  {formatPriceUsd(previewProfit)}
                                </span>
                                <span className="block text-[10px] text-slate-400">
                                  {formatPriceEgp(previewProfit, egpExchangeRate)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">غير محسوبة</span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-sans text-xs whitespace-nowrap">
                            <span
                              className={
                                ord.status === 'completed'
                                  ? 'text-emerald-300 font-semibold'
                                  : 'text-violet-300'
                              }
                            >
                              {ord.status === 'completed' ? 'مكتمل' : 'قيد التنفيذ'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
