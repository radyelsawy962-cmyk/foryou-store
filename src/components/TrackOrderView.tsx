import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  XCircle,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { OrderRecord } from '../types/store';
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  formatDateTimeAr,
  formatNumber,
  formatPriceUsd,
} from '../utils/format';

interface TrackOrderViewProps {
  initialOrderNumber?: string;
}

export function TrackOrderView({ initialOrderNumber = '' }: TrackOrderViewProps) {
  const { firebaseUser, getToken } = useAuth();
  const [query, setQuery] = useState(initialOrderNumber);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [recentOrderNumbers, setRecentOrderNumbers] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    if (!firebaseUser) {
      setRecentOrderNumbers([]);
      return;
    }
    void (async () => {
      try {
        const token = await getToken();
        if (!token || !active) return;
        const res = await fetch('/api/orders/my', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        const nums = Array.isArray(data.orders)
          ? data.orders
              .slice(0, 3)
              .map((o: OrderRecord) => o.orderNumber)
              .filter(Boolean)
          : [];
        if (active) setRecentOrderNumbers(nums);
      } catch {
        // Ignore silent recent-orders fetch failure
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser, getToken]);

  const performLookup = useCallback(
    async (orderNum: string) => {
      const clean = orderNum.trim().toUpperCase();
      if (!clean) {
        setError('يرجى إدخال رقم الطلب للبحث.');
        return;
      }

      setLoading(true);
      setError(null);
      setOrder(null);

      try {
        const token = await getToken();
        const res = await fetch(`/api/orders/track/${encodeURIComponent(clean)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'لم يتم العثور على هذا الطلب.');
          return;
        }
        setOrder(data.order);
      } catch {
        setError('تعذر الاتصال بالخادم لتتبع الطلب.');
      } finally {
        setLoading(false);
      }
    },
    [getToken]
  );

  useEffect(() => {
    if (initialOrderNumber) {
      setQuery(initialOrderNumber);
      void performLookup(initialOrderNumber);
    }
  }, [initialOrderNumber, performLookup]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLookup(query);
  };

  const renderTimeline = (status: OrderRecord['status']) => {
    if (status === 'rejected') {
      return (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 flex items-center gap-3 text-rose-300 text-sm">
          <XCircle className="w-5 h-5 shrink-0" />
          <span>تم رفض الطلب. راجع ملاحظة الإدارة أو تواصل مع فريق الدعم.</span>
        </div>
      );
    }

    const stepIndex = status === 'pending' ? 1 : status === 'processing' ? 2 : 3;
    const steps = [
      { id: 1, title: 'تم استلام الطلب (قيد المراجعة)', icon: Clock },
      { id: 2, title: 'جاري شحن الرصيد إلى الحساب', icon: Zap },
      { id: 3, title: 'مكتمل — تم تسليم الشحنة', icon: CheckCircle2 },
    ];

    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {steps.map((s) => {
          const reached = stepIndex >= s.id;
          const Icon = s.icon;
          return (
            <div
              key={s.id}
              className={`rounded-xl p-4 border flex items-center gap-3 text-sm ${
                reached
                  ? 'bg-[#1B1730] border-[#8B5CF6]/50 text-white'
                  : 'bg-[#0B0B11] border-white/8 text-slate-500'
              }`}
            >
              <Icon
                className={`w-5 h-5 shrink-0 ${
                  reached
                    ? s.id === 3
                      ? 'text-emerald-400'
                      : 'text-[#FACC15]'
                    : 'text-slate-600'
                }`}
              />
              <span className="font-medium">{s.title}</span>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <main className="w-full min-w-0 max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 pb-24 md:pb-12 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          تتبع حالة الطلب
        </h1>
        <p className="text-sm text-slate-400">
          أدخل رقم الطلب الفريد (مثال: FY-104821) لمعرفة حالة الشحن الحالية لحظياً
        </p>
      </div>

      <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-6 space-y-4">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              dir="ltr"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="FY-104821"
              aria-label="رقم الطلب"
              className="w-full h-12 pr-11 pl-4 rounded-xl bg-[#0B0B11] border border-white/12 text-white font-mono-tabular text-right placeholder:text-slate-600 focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="shimmer-btn h-12 px-7 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] hover:from-[#6D28D9] hover:to-[#7E22CE] text-white font-semibold text-sm transition-all whitespace-nowrap flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>بحث عن الطلب</span>
          </button>
        </form>

        {recentOrderNumbers.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>طلباتك الأخيرة:</span>
            {recentOrderNumbers.map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => {
                  setQuery(num);
                  void performLookup(num);
                }}
                className="font-mono-tabular px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 text-slate-200 transition-colors cursor-pointer"
              >
                {num}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            يمكنك نسخ رقم الطلب من صفحة «حسابي» أو من إشعار تأكيد الطلب للتحقق من حالته هنا.
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-6 text-sm text-rose-300">
          {error}
        </div>
      )}

      {order && (
        <section className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/8">
            <div>
              <p className="text-xs text-slate-400">رقم الطلب</p>
              <p className="font-mono-tabular text-2xl font-bold text-[#FACC15] mt-0.5">
                {order.orderNumber}
              </p>
            </div>
            <div
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-semibold self-start ${
                ORDER_STATUS_META[order.status].surfaceClass
              } ${ORDER_STATUS_META[order.status].textClass}`}
            >
              <span>الحالة: {ORDER_STATUS_META[order.status].label}</span>
            </div>
          </div>

          {renderTimeline(order.status)}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-5 pt-2 text-sm">
            <div>
              <p className="text-xs text-slate-400">التطبيق</p>
              <p className="font-semibold text-white mt-1">{order.appNameSnapshot}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">الباقة</p>
              <p className="font-semibold text-white mt-1">
                {order.packageTitleSnapshot}
                {order.bonusCoinsSnapshot > 0 && (
                  <span className="text-[#FACC15] text-xs mr-1.5">
                    (+{formatNumber(order.bonusCoinsSnapshot)} مجاناً)
                  </span>
                )}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">معرف المستلم (User ID)</p>
              <p className="font-mono-tabular font-semibold text-white mt-1">
                {order.targetUserId}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">السعر</p>
              <p className="font-mono-tabular font-semibold text-white mt-1">
                {formatPriceUsd(order.priceCentsSnapshot)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">وسيلة الدفع</p>
              <p className="text-slate-200 mt-1">
                {PAYMENT_METHOD_LABELS[order.paymentMethod]}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">تاريخ الإنشاء</p>
              <p className="text-slate-200 mt-1">{formatDateTimeAr(order.createdAt)}</p>
            </div>
          </div>

          {order.adminNote && (
            <div className="rounded-xl bg-[#0B0B11] border border-white/8 p-4 text-sm text-slate-300">
              <span className="text-slate-400">ملاحظة الإدارة: </span>
              <span>{order.adminNote}</span>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
