import { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  MailCheck,
  Plus,
  Shield,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthFormPanel } from './AuthFormPanel';
import { OrderRecord } from '../types/store';
import {
  ORDER_STATUS_META,
  formatDateTimeAr,
  formatPriceUsd,
} from '../utils/format';

interface AccountViewProps {
  onNavigateAdmin: () => void;
  onNavigateWallet: () => void;
  onTrackOrder: (orderNumber: string) => void;
}

export function AccountView({
  onNavigateAdmin,
  onNavigateWallet,
  onTrackOrder,
}: AccountViewProps) {
  const {
    firebaseUser,
    profile,
    loading,
    updatePassword,
    signOut,
    getToken,
    refreshProfile,
  } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [respondingId, setRespondingId] = useState<number | null>(null);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const fetchMyOrders = async () => {
      if (!firebaseUser) {
        setOrders([]);
        return;
      }
      setOrdersLoading(true);
      try {
        const token = await getToken();
        if (!token) return;
        const res = await fetch('/api/orders/my', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setOrders(data.orders ?? []);
        }
      } finally {
        setOrdersLoading(false);
      }
    };
    void fetchMyOrders();
  }, [firebaseUser]);

  const handleCopyPlatformCode = () => {
    if (!profile?.platformCode) return;
    void navigator.clipboard.writeText(profile.platformCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleRespondInvitation = async (
    invitationId: number,
    action: 'accept' | 'decline'
  ) => {
    setRespondingId(invitationId);
    setInviteError(null);
    setInviteFeedback(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/account/invitations/${invitationId}/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInviteError(data.error || 'تعذر معالجة الدعوة.');
        return;
      }
      await refreshProfile();
      setInviteFeedback(
        action === 'accept'
          ? 'تم قبول الدعوة بنجاح! أصبحت الآن مديراً في المنصة ويمكنك دخول لوحة الإدارة.'
          : 'تم رفض الدعوة الإدارية.'
      );
    } finally {
      setRespondingId(null);
    }
  };

  if (loading) {
    return (
      <main className="w-full min-w-0 max-w-4xl mx-auto px-4 sm:px-6 py-16 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#8B5CF6]" />
      </main>
    );
  }

  if (!firebaseUser) {
    return (
      <main className="w-full min-w-0 max-w-lg mx-auto px-4 sm:px-6 py-12 pb-24 md:pb-14">
        <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-6 sm:p-8">
          <AuthFormPanel />
        </div>
      </main>
    );
  }

  const pendingInvitations = profile?.pendingInvitations ?? [];

  return (
    <main className="w-full min-w-0 max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 pb-24 md:pb-12 space-y-7">
      {/* Ban Alert Card if Banned */}
      {profile?.isBanned && (
        <div className="rounded-2xl bg-rose-950/50 border border-rose-500/40 p-6 space-y-2">
          <div className="flex items-center gap-2.5 text-rose-300 font-bold text-base">
            <Ban className="w-5 h-5 shrink-0" />
            <span>
              {profile.bannedUntil
                ? 'حسابك محظور مؤقتاً عن الشحن'
                : 'حسابك محظور نهائياً من استخدام المنصة'}
            </span>
          </div>
          <p className="text-sm text-rose-100/90">
            {profile.bannedUntil
              ? `ينتهي الحظر تلقائياً بتاريخ: ${formatDateTimeAr(profile.bannedUntil)}`
              : 'هذا الحظر دائم من إدارة المنصة.'}
          </p>
          {profile.banReason && (
            <p className="text-xs text-rose-200/80">سبب الحظر: {profile.banReason}</p>
          )}
        </div>
      )}

      {/* Pending Admin Team Invitations */}
      {inviteFeedback && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 p-4 text-sm text-emerald-200 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{inviteFeedback}</span>
        </div>
      )}

      {inviteError && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 p-4 text-sm text-rose-200">
          {inviteError}
        </div>
      )}

      {pendingInvitations.length > 0 && !profile?.isBanned && (
        <section className="space-y-3">
          {pendingInvitations.map((inv) => {
            const busy = respondingId === inv.id;
            return (
              <div
                key={inv.id}
                className="shimmer-surface rounded-2xl bg-gradient-to-l from-[#2A1759]/90 via-[#1C123B]/95 to-[#12121F] border border-[#FACC15]/50 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-[#FACC15]">
                    <MailCheck className="w-4 h-4" />
                    <span>رسالة إدارية من مالك المنصة</span>
                  </div>
                  <p className="font-display text-base sm:text-lg font-bold text-white">
                    {inv.message}
                  </p>
                  <p className="text-xs text-slate-400">
                    تاريخ الإرسال: {formatDateTimeAr(inv.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      void handleRespondInvitation(inv.id, 'accept');
                    }}
                    className="shimmer-btn inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#FACC15] to-[#EAB308] text-[#07070D] font-bold text-sm cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    <span>قبول والانضمام للإدارة</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      void handleRespondInvitation(inv.id, 'decline');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/10 text-slate-200 text-sm cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                    <span>رفض</span>
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* User Profile Card + Unique Platform ID */}
      <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-white">
            {profile?.displayName || firebaseUser.displayName || 'حسابي'}
          </h1>
          <p className="text-sm text-slate-400 flex flex-wrap items-center gap-2">
            <span>{profile?.email || firebaseUser.email}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#FACC15] font-medium">
              {profile?.isOwner
                ? 'مالك المنصة'
                : profile?.role === 'admin'
                  ? 'مدير في المنصة'
                  : 'عميل مسجل'}
            </span>
          </p>

          {/* Unique Platform ID Box */}
          {profile?.platformCode && (
            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              <span className="text-xs text-slate-400">معرفك الخاص بالمنصة (ID):</span>
              <button
                type="button"
                onClick={handleCopyPlatformCode}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#07070D] border border-[#FACC15]/40 hover:border-[#FACC15] text-sm font-mono-tabular font-bold text-[#FACC15] cursor-pointer transition-colors"
              >
                <span dir="ltr">{profile.platformCode}</span>
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-300" />
                )}
              </button>
              {copiedCode && (
                <span className="text-xs text-emerald-300">تم نسخ الـ ID!</span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {profile?.role === 'admin' && !profile?.isBanned && (
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="shimmer-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-[#0B0B11] font-bold text-sm transition-colors cursor-pointer"
            >
              <Shield className="w-4 h-4" />
              <span>لوحة تحكم الإدارة</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void signOut();
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/12 text-sm text-slate-200 hover:bg-white/5 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </div>

      {/* Customer Wallet Balance Card */}
      <div className="shimmer-surface rounded-2xl bg-gradient-to-l from-[#1C123B]/95 via-[#141126] to-[#12121F] border border-[#FACC15]/30 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#FACC15]/15 border border-[#FACC15]/35 flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6 text-[#FACC15]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-400">رصيد محفظتك الحالي بالمنصة</p>
            <p
              dir="ltr"
              className="font-mono-tabular text-2xl sm:text-3xl font-bold text-[#FACC15] mt-0.5"
            >
              {formatPriceUsd(profile?.walletBalanceCents ?? 0)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onNavigateWallet}
          className="shimmer-btn inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-semibold text-sm cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>المحفظة وإيداع الرصيد</span>
        </button>
      </div>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-white">سجل طلباتي</h2>
        <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 overflow-hidden w-full min-w-0">
          {ordersLoading ? (
            <div className="p-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#8B5CF6]" />
            </div>
          ) : orders.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              لا توجد طلبات مسجلة باسم هذا الحساب حتى الآن.
            </div>
          ) : (
            <div className="w-full max-w-full overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-[#0B0B11]/60 text-xs text-slate-400 border-b border-white/8">
                  <tr>
                    <th className="py-3.5 px-4 font-medium">رقم الطلب</th>
                    <th className="py-3.5 px-4 font-medium">التطبيق</th>
                    <th className="py-3.5 px-4 font-medium">معرف الحساب</th>
                    <th className="py-3.5 px-4 font-medium">الباقة</th>
                    <th className="py-3.5 px-4 font-medium">السعر</th>
                    <th className="py-3.5 px-4 font-medium">الحالة</th>
                    <th className="py-3.5 px-4 font-medium">التاريخ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {orders.map((ord) => {
                    const meta = ORDER_STATUS_META[ord.status];
                    return (
                      <tr key={ord.id} className="hover:bg-white/[0.02]">
                        <td className="py-3.5 px-4 font-mono-tabular">
                          <button
                            type="button"
                            onClick={() => onTrackOrder(ord.orderNumber)}
                            className="text-[#FACC15] hover:underline cursor-pointer"
                          >
                            {ord.orderNumber}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-white font-medium">
                          {ord.appNameSnapshot}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-slate-300">
                          {ord.targetUserId}
                        </td>
                        <td className="py-3.5 px-4 text-slate-300">
                          {ord.packageTitleSnapshot}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-white">
                          {formatPriceUsd(ord.priceCentsSnapshot)}
                        </td>
                        <td className={`py-3.5 px-4 font-medium ${meta.textClass}`}>
                          {meta.label}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-400 whitespace-nowrap">
                          {formatDateTimeAr(ord.createdAt)}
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
      {/* Account Password Card (allows Google users to set/reset a password for any browser) */}
      {(() => {
        const isGoogleSession = Boolean(firebaseUser && 'getIdToken' in firebaseUser);
        const needsCurrentPassword = Boolean(profile?.hasPassword && !isGoogleSession);
        return (
          <section className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#FACC15]" />
              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                {profile?.hasPassword
                  ? isGoogleSession
                    ? 'تعيين أو تغيير كلمة مرور الحساب'
                    : 'تغيير كلمة مرور الحساب'
                  : 'تعيين كلمة مرور للدخول من أي متصفح'}
              </h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {profile?.hasPassword
                ? isGoogleSession
                  ? 'بما أنك مسجّل عبر Google، يمكنك تعيين كلمة مرور جديدة مباشرةً حتى لو نسيت كلمة المرور القديمة.'
                  : 'يمكنك تحديث كلمة المرور الخاصة بتسجيل الدخول عبر البريد الإلكتروني.'
                : 'أضف كلمة مرور لحسابك لتتمكن من الدخول بالبريد الإلكتروني من أي متصفح (حتى من داخل Messenger أو بدون نوافذ Google).'}
            </p>

            {pwFeedback && (
              <div
                className={`rounded-xl px-3 py-2 text-xs border ${
                  pwFeedback.ok
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                }`}
              >
                {pwFeedback.text}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPwFeedback(null);
                setPwBusy(true);
                const result = await updatePassword({
                  currentPassword: needsCurrentPassword ? currentPw : undefined,
                  newPassword: newPw,
                });
                setPwBusy(false);
                if (!result.ok) {
                  setPwFeedback({ ok: false, text: result.error || 'تعذر حفظ كلمة المرور.' });
                  return;
                }
                setCurrentPw('');
                setNewPw('');
                setPwFeedback({ ok: true, text: 'تم حفظ كلمة المرور بنجاح.' });
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end"
            >
              {needsCurrentPassword && (
                <div className="space-y-1">
                  <label className="block text-[11px] text-slate-300">كلمة المرور الحالية</label>
                  <input
                    type="password"
                    required
                    dir="ltr"
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-10 px-3 rounded-xl bg-[#080912] border border-white/15 text-white text-xs text-right"
                  />
                </div>
              )}
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-300">كلمة المرور الجديدة (6+ أحرف)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  dir="ltr"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-10 px-3 rounded-xl bg-[#080912] border border-white/15 text-white text-xs text-right"
                />
              </div>
              <button
                type="submit"
                disabled={pwBusy}
                className="h-10 px-4 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {pwBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                <span>{profile?.hasPassword ? 'تحديث كلمة المرور' : 'حفظ كلمة المرور'}</span>
              </button>
            </form>
          </section>
        );
      })()}
    </main>
  );
}
