import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  StoreApp,
  SupplierAdapterType,
  SupplierAuthType,
  SupplierProviderRecord,
} from '../types/store';

interface AdminSupplierPanelProps {
  providers: SupplierProviderRecord[];
  apps: StoreApp[];
  getToken: () => Promise<string | null>;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export function AdminSupplierPanel({
  providers,
  apps,
  getToken,
  onRefresh,
  onNotify,
  onError,
}: AdminSupplierPanelProps) {
  const [selectedProviderId, setSelectedProviderId] = useState<number | 'new'>(
    providers[0]?.id ?? 'new'
  );
  const [name, setName] = useState('الموزع المعتمد الرئيسي');
  const [adapterType, setAdapterType] = useState<SupplierAdapterType>('generic_json');
  const [baseUrl, setBaseUrl] = useState('');
  const [authType, setAuthType] = useState<SupplierAuthType>('bearer');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [clearApiKey, setClearApiKey] = useState(false);
  const [apiSecretInput, setApiSecretInput] = useState('');
  const [clearApiSecret, setClearApiSecret] = useState(false);
  const [balanceEndpoint, setBalanceEndpoint] = useState('/balance');
  const [orderEndpoint, setOrderEndpoint] = useState('/orders');
  const [statusEndpoint, setStatusEndpoint] = useState('/orders/{externalOrderId}');
  const [extraHeadersJson, setExtraHeadersJson] = useState('');
  const [autoDispatchOnOrder, setAutoDispatchOnOrder] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const [savingProvider, setSavingProvider] = useState(false);
  const [testingProviderId, setTestingProviderId] = useState<number | null>(null);
  const [deletingProviderId, setDeletingProviderId] = useState<number | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Per-app distributor service mapping drafts
  const [appSearch, setAppSearch] = useState('');
  const [appMapDrafts, setAppMapDrafts] = useState<
    Record<
      number,
      { providerId: string; serviceId: string; autoEnabled: boolean }
    >
  >({});
  const [savingAppMapId, setSavingAppMapId] = useState<number | null>(null);

  const selectedProvider = useMemo(
    () =>
      selectedProviderId === 'new'
        ? null
        : providers.find((p) => p.id === selectedProviderId) ?? null,
    [providers, selectedProviderId]
  );

  useEffect(() => {
    if (selectedProviderId !== 'new' && !selectedProvider && providers.length > 0) {
      setSelectedProviderId(providers[0].id);
    }
  }, [providers, selectedProvider, selectedProviderId]);

  useEffect(() => {
    if (selectedProvider) {
      setName(selectedProvider.name);
      setAdapterType(
        (selectedProvider.adapterType as SupplierAdapterType) || 'generic_json'
      );
      setBaseUrl(selectedProvider.baseUrl);
      setAuthType((selectedProvider.authType as SupplierAuthType) || 'bearer');
      setApiKeyInput('');
      setClearApiKey(false);
      setApiSecretInput('');
      setClearApiSecret(false);
      setBalanceEndpoint(selectedProvider.balanceEndpoint || '/balance');
      setOrderEndpoint(selectedProvider.orderEndpoint || '/orders');
      setStatusEndpoint(
        selectedProvider.statusEndpoint || '/orders/{externalOrderId}'
      );
      setExtraHeadersJson(selectedProvider.extraHeadersJson ?? '');
      setAutoDispatchOnOrder(Boolean(selectedProvider.autoDispatchOnOrder));
      setIsActive(Boolean(selectedProvider.isActive));
    } else {
      setName('الموزع المعتمد الرئيسي');
      setAdapterType('generic_json');
      setBaseUrl('');
      setAuthType('bearer');
      setApiKeyInput('');
      setClearApiKey(false);
      setApiSecretInput('');
      setClearApiSecret(false);
      setBalanceEndpoint('/balance');
      setOrderEndpoint('/orders');
      setStatusEndpoint('/orders/{externalOrderId}');
      setExtraHeadersJson('');
      setAutoDispatchOnOrder(false);
      setIsActive(true);
    }
  }, [selectedProvider]);

  useEffect(() => {
    const next: Record<
      number,
      { providerId: string; serviceId: string; autoEnabled: boolean }
    > = {};
    for (const app of apps) {
      next[app.id] = {
        providerId: app.supplierProviderId ? String(app.supplierProviderId) : '',
        serviceId: app.supplierServiceId ?? '',
        autoEnabled:
          typeof app.supplierAutoEnabled === 'boolean'
            ? app.supplierAutoEnabled
            : true,
      };
    }
    setAppMapDrafts(next);
  }, [apps]);

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhooks/supplier`
      : '/api/webhooks/supplier';

  const handleAdapterChange = (nextAdapter: SupplierAdapterType) => {
    setAdapterType(nextAdapter);
    if (selectedProviderId === 'new') {
      if (nextAdapter === 'smm_v2') {
        setAuthType('body_key');
        setBalanceEndpoint('/');
        setOrderEndpoint('/');
        setStatusEndpoint('/');
      } else {
        setAuthType('bearer');
        setBalanceEndpoint('/balance');
        setOrderEndpoint('/orders');
        setStatusEndpoint('/orders/{externalOrderId}');
      }
    }
  };

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProvider(true);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const isNew = selectedProviderId === 'new';
      const url = isNew
        ? '/api/admin/suppliers'
        : `/api/admin/suppliers/${selectedProviderId}`;
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name,
          adapterType,
          baseUrl,
          authType,
          apiKey: apiKeyInput.trim() || undefined,
          clearApiKey,
          apiSecret: apiSecretInput.trim() || undefined,
          clearApiSecret,
          balanceEndpoint,
          orderEndpoint,
          statusEndpoint,
          extraHeadersJson: extraHeadersJson.trim() || null,
          autoDispatchOnOrder,
          isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر حفظ بيانات الموزع المعتمد.');
        return;
      }
      if (data.provider?.id) {
        setSelectedProviderId(data.provider.id);
      }
      setApiKeyInput('');
      setApiSecretInput('');
      setClearApiKey(false);
      setClearApiSecret(false);
      await onRefresh();
      onNotify('تم حفظ إعدادات الموزع المعتمد وتأمين المفاتيح على السيرفر.');
    } catch {
      onError('حدث خطأ أثناء الاتصال بالخادم.');
    } finally {
      setSavingProvider(false);
    }
  };

  const handleTestBalance = async (providerId: number) => {
    setTestingProviderId(providerId);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/suppliers/${providerId}/test`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        await onRefresh();
        onError(data.error || 'فشل اختبار الاتصال بالموزع.');
        return;
      }
      await onRefresh();
      onNotify(`تم الاتصال بالموزع بنجاح — الرصيد: ${data.balanceText}`);
    } catch {
      onError('تعذر الاتصال بخادم المنصة لاختبار الموزع.');
    } finally {
      setTestingProviderId(null);
    }
  };

  const handleDeleteProvider = async (providerId: number) => {
    setDeletingProviderId(providerId);
    onError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/admin/suppliers/${providerId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر حذف الموزع.');
        return;
      }
      setSelectedProviderId('new');
      await onRefresh();
      onNotify('تم حذف سجل الموزع المعتمد.');
    } catch {
      onError('حدث خطأ أثناء حذف الموزع.');
    } finally {
      setDeletingProviderId(null);
    }
  };

  const handleSaveAppMapping = async (appId: number) => {
    const draft = appMapDrafts[appId];
    if (!draft) return;
    setSavingAppMapId(appId);
    onError(null);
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
          supplierProviderId: draft.providerId ? Number(draft.providerId) : null,
          supplierServiceId: draft.serviceId.trim() || null,
          supplierAutoEnabled: draft.autoEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || 'تعذر حفظ ربط التطبيق بالموزع.');
        return;
      }
      await onRefresh();
      onNotify('تم حفظ ربط كود الخدمة لدى الموزع للتطبيق بنجاح.');
    } catch {
      onError('حدث خطأ أثناء حفظ ربط التطبيق.');
    } finally {
      setSavingAppMapId(null);
    }
  };

  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.nameAr.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q) ||
        (a.supplierServiceId || '').toLowerCase().includes(q)
    );
  }, [apps, appSearch]);

  return (
    <section className="space-y-6">
      {/* Intro & Security Assurance */}
      <div className="shimmer-surface rounded-2xl bg-gradient-to-l from-[#1E143B] via-[#131224] to-[#0B0B14] border border-[#FACC15]/30 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-[#FACC15] text-sm font-bold">
            <Server className="w-5 h-5" />
            <span>بوابة الربط مع الموزع المعتمد لتوريد الكوينز (API)</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
            اربط المنصة بموزّع الكوينز المعتمد عبر بروتوكول REST JSON أو لوحات SMM v2. تبقى جميع
            مفاتيح الـ API مشفرة ومحفوظة على السيرفر فقط، مع دعم فحص الرصيد، الإرسال التلقائي أو
            اليدوي للطلبات، ومزامنة الحالة والاسترداد الآمن عبر Webhook.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedProviderId('new')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة موزع جديد</span>
          </button>
        </div>
      </div>

      {/* Existing Providers Bar */}
      {providers.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {providers.map((p) => {
            const isSelected = selectedProviderId === p.id;
            return (
              <div
                key={p.id}
                onClick={() => setSelectedProviderId(p.id)}
                className={`rounded-2xl p-4 border transition-all cursor-pointer space-y-2.5 ${
                  isSelected
                    ? 'bg-[#1D153A] border-[#FACC15] shadow-[0_0_24px_-10px_rgba(250,204,21,0.5)]'
                    : 'bg-[#12121F]/90 border-white/10 hover:border-purple-400/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-white truncate">{p.name}</h4>
                    <p
                      dir="ltr"
                      className="text-[11px] text-slate-400 truncate font-mono-tabular"
                    >
                      {p.baseUrl}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                      p.isActive
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-slate-500/15 text-slate-400 border border-white/10'
                    }`}
                  >
                    {p.isActive ? 'مفعّل' : 'متوقف'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-white/5 text-slate-300">
                    {p.adapterType}
                  </span>
                  {p.autoDispatchOnOrder && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-[#FACC15]">
                      إرسال تلقائي
                    </span>
                  )}
                  {p.lastBalanceText && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 font-mono-tabular">
                      الرصيد: {p.lastBalanceText}
                    </span>
                  )}
                </div>

                {p.lastError && (
                  <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-2.5 py-1.5 line-clamp-2">
                    {p.lastError}
                  </p>
                )}

                <div
                  className="flex items-center justify-between gap-2 pt-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={testingProviderId === p.id}
                    onClick={() => void handleTestBalance(p.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {testingProviderId === p.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Activity className="w-3.5 h-3.5" />
                    )}
                    <span>اختبار الرصيد</span>
                  </button>
                  <button
                    type="button"
                    disabled={deletingProviderId === p.id}
                    onClick={() => void handleDeleteProvider(p.id)}
                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/15 cursor-pointer disabled:opacity-40"
                    title="حذف الموزع"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Provider Form */}
      <form
        onSubmit={handleSaveProvider}
        className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/25 p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-white font-bold text-sm sm:text-base">
            <KeyRound className="w-4 h-4 text-[#FACC15]" />
            <span>
              {selectedProviderId === 'new'
                ? 'إعداد موزع جديد'
                : `تعديل بيانات الموزع: ${name}`}
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>روابط HTTPS موثوقة ومفاتيح مخفية عن المتصفح</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1.5">اسم الموزع</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: الموزع المعتمد الرئيسي"
              className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              بروتوكول الموزع (Adapter)
            </label>
            <select
              value={adapterType}
              onChange={(e) => handleAdapterChange(e.target.value as SupplierAdapterType)}
              className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
            >
              <option value="generic_json">REST JSON API (حديث)</option>
              <option value="smm_v2">لوحة موزعين SMM / Top-Up v2 (action=add)</option>
              <option value="form_action">Form URL-Encoded POST</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              طريقة المصادقة (Auth)
            </label>
            <select
              value={authType}
              onChange={(e) => setAuthType(e.target.value as SupplierAuthType)}
              className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-sm"
            >
              <option value="bearer">Authorization: Bearer Token</option>
              <option value="x_api_key">Header: X-API-Key</option>
              <option value="body_key">مفتاح داخل الطلب (key / api_key)</option>
              <option value="basic">Basic Auth</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs text-slate-300 mb-1.5">
              الرابط الأساسي للموزع (Base URL - يجب أن يبدأ بـ https://)
            </label>
            <input
              type="url"
              dir="ltr"
              required
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.supplier-domain.com/v1"
              className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-xs sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              مفتاح API الموزع{' '}
              {selectedProvider?.hasApiKey && (
                <span className="text-emerald-300">(محفوظ على السيرفر ✓)</span>
              )}
            </label>
            <input
              type="password"
              dir="ltr"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                selectedProvider?.hasApiKey
                  ? 'اتركه فارغاً للإبقاء على المفتاح الحالي'
                  : 'أدخل API Key الخاص بالموزع'
              }
              className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-xs"
            />
            {selectedProvider?.hasApiKey && (
              <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-rose-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearApiKey}
                  onChange={(e) => setClearApiKey(e.target.checked)}
                />
                <span>مسح المفتاح المحفوظ</span>
              </label>
            )}
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              مسار فحص الرصيد (Balance Endpoint)
            </label>
            <input
              type="text"
              dir="ltr"
              value={balanceEndpoint}
              onChange={(e) => setBalanceEndpoint(e.target.value)}
              placeholder="/balance"
              className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-xs"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              مسار إرسال الطلب (Order Endpoint)
            </label>
            <input
              type="text"
              dir="ltr"
              value={orderEndpoint}
              onChange={(e) => setOrderEndpoint(e.target.value)}
              placeholder="/orders"
              className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-xs"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              مسار متابعة الحالة (Status Endpoint)
            </label>
            <input
              type="text"
              dir="ltr"
              value={statusEndpoint}
              onChange={(e) => setStatusEndpoint(e.target.value)}
              placeholder="/orders/{externalOrderId}"
              className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-xs"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs text-slate-300 mb-1.5">
              ترويسات HTTP إضافية اختيارية (JSON)
            </label>
            <input
              type="text"
              dir="ltr"
              value={extraHeadersJson}
              onChange={(e) => setExtraHeadersJson(e.target.value)}
              placeholder='{"X-Merchant-Id": "12345"}'
              className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-xs"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              مفتاح Webhook Secret{' '}
              {selectedProvider?.hasApiSecret && (
                <span className="text-emerald-300">(محفوظ ✓)</span>
              )}
            </label>
            <input
              type="password"
              dir="ltr"
              value={apiSecretInput}
              onChange={(e) => setApiSecretInput(e.target.value)}
              placeholder="لتوثيق تحديثات حالة الطلب التلقائية"
              className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white font-mono-tabular text-xs"
            />
            {selectedProvider?.hasApiSecret && (
              <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-rose-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearApiSecret}
                  onChange={(e) => setClearApiSecret(e.target.checked)}
                />
                <span>مسح مفتاح Webhook</span>
              </label>
            )}
          </div>
        </div>

        {/* Webhook URL Display */}
        <div className="rounded-xl bg-[#07070D]/90 border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold text-[#FACC15]">
              رابط Webhook لاستقبال تحديثات الموزع تلقائياً:
            </p>
            <p
              dir="ltr"
              className="text-xs text-slate-300 font-mono-tabular truncate"
            >
              {webhookUrl}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(webhookUrl);
              setCopiedWebhook(true);
              setTimeout(() => setCopiedWebhook(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-xs text-white shrink-0 cursor-pointer self-start sm:self-auto"
          >
            {copiedWebhook ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>تم النسخ</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#FACC15]" />
                <span>نسخ الرابط</span>
              </>
            )}
          </button>
        </div>

        {/* Switches & Submit */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autoDispatchOnOrder}
                onChange={(e) => setAutoDispatchOnOrder(e.target.checked)}
                className="w-4 h-4 accent-[#FACC15]"
              />
              <span className="inline-flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-[#FACC15]" />
                إرسال الطلبات تلقائياً للموزع فور دفع العميل
              </span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 accent-emerald-400"
              />
              <span>تفعيل هذا الموزع</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            {selectedProvider && (
              <button
                type="button"
                disabled={testingProviderId === selectedProvider.id}
                onClick={() => void handleTestBalance(selectedProvider.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {testingProviderId === selectedProvider.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>اختبار الاتصال والرصيد</span>
              </button>
            )}
            <button
              type="submit"
              disabled={savingProvider}
              className="shimmer-btn inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#FACC15] to-[#EAB308] text-[#07070D] text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50"
            >
              {savingProvider ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>حفظ إعدادات الموزع</span>
            </button>
          </div>
        </div>
      </form>

      {/* Per-App Service ID Mapping Table */}
      <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/25 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#FACC15]" />
              <span>ربط التطبيقات بأكواد الخدمة لدى الموزع</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              حدد رقم أو كود الخدمة (Service ID) المقابل لكل تطبيق عند الموزع المعتمد لتفعيل
              الشحن التلقائي أو بضغطة زر.
            </p>
          </div>

          <input
            type="text"
            value={appSearch}
            onChange={(e) => setAppSearch(e.target.value)}
            placeholder="بحث باسم التطبيق أو كود الخدمة..."
            className="h-10 px-3.5 rounded-xl bg-[#07070D] border border-white/15 text-xs sm:text-sm text-white w-full sm:w-64"
          />
        </div>

        <div className="w-full overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-right text-xs sm:text-sm">
            <thead className="bg-[#07070D]/80 text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-3 px-3 font-medium">#</th>
                <th className="py-3 px-3 font-medium">التطبيق</th>
                <th className="py-3 px-3 font-medium">الموزع المخصص</th>
                <th className="py-3 px-3 font-medium">كود الخدمة (Service ID)</th>
                <th className="py-3 px-3 font-medium">شحن تلقائي</th>
                <th className="py-3 px-3 font-medium">حفظ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {filteredApps.map((app) => {
                const draft = appMapDrafts[app.id] ?? {
                  providerId: '',
                  serviceId: '',
                  autoEnabled: true,
                };
                const isSaving = savingAppMapId === app.id;
                return (
                  <tr key={app.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3 font-mono-tabular text-slate-400">
                      {app.sortOrder}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-white">{app.name}</div>
                      <div className="text-[11px] text-slate-400">{app.nameAr}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={draft.providerId}
                        onChange={(e) =>
                          setAppMapDrafts((prev) => ({
                            ...prev,
                            [app.id]: { ...draft, providerId: e.target.value },
                          }))
                        }
                        className="h-9 px-2.5 rounded-lg bg-[#07070D] border border-white/15 text-xs text-white min-w-[150px]"
                      >
                        <option value="">الموزع الافتراضي</option>
                        {providers.map((p) => (
                          <option key={p.id} value={String(p.id)}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        dir="ltr"
                        value={draft.serviceId}
                        onChange={(e) =>
                          setAppMapDrafts((prev) => ({
                            ...prev,
                            [app.id]: { ...draft, serviceId: e.target.value },
                          }))
                        }
                        placeholder="مثال: 1042 أو tiktok_coins"
                        className="h-9 px-2.5 rounded-lg bg-[#07070D] border border-white/15 text-xs text-white font-mono-tabular w-44"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.autoEnabled}
                          onChange={(e) =>
                            setAppMapDrafts((prev) => ({
                              ...prev,
                              [app.id]: { ...draft, autoEnabled: e.target.checked },
                            }))
                          }
                          className="w-4 h-4 accent-[#FACC15]"
                        />
                        <span>مفعّل</span>
                      </label>
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveAppMapping(app.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/45 border border-[#8B5CF6]/50 text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                      >
                        {isSaving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5 text-[#FACC15]" />
                        )}
                        <span>حفظ</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
