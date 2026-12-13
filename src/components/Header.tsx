import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Loader2,
  LogIn,
  Menu,
  MessageSquarePlus,
  Plus,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NotificationRecord, SupportTicketRecord } from '../types/store';
import { ambientMusic } from '../utils/backgroundMusic';
import { formatDateTimeAr, formatPriceUsd } from '../utils/format';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onQuickSearchClick: () => void;
}

export function Header({
  currentPath,
  onNavigate,
  onQuickSearchClick,
}: HeaderProps) {
  const { firebaseUser, profile, openAuthModal, getToken } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<'inbox' | 'complaint'>('inbox');
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [myTickets, setMyTickets] = useState<SupportTicketRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Quick Complaint form inside notifications panel
  const [quickSubject, setQuickSubject] = useState('شكوى أو تأخير في طلب شحن');
  const [quickOrderNum, setQuickOrderNum] = useState('');
  const [quickMessage, setQuickMessage] = useState('');
  const [quickContact, setQuickContact] = useState('');
  const [quickName, setQuickName] = useState('');
  const [sendingTicket, setSendingTicket] = useState(false);
  const [ticketFeedback, setTicketFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const [musicState, setMusicState] = useState<{
    isPlaying: boolean;
    isMuted: boolean;
    isEnabled: boolean;
  }>({
    isPlaying: false,
    isMuted: false,
    isEnabled: true,
  });

  useEffect(() => {
    ambientMusic.initAutoPlay();
    return ambientMusic.subscribe(setMusicState);
  }, []);

  useEffect(() => {
    if (profile) {
      setQuickName((prev) => prev || profile.displayName || 'عميل FOR YOU');
      setQuickContact((prev) => prev || profile.email || '');
    }
  }, [profile]);

  const fetchNotifications = useCallback(async () => {
    if (!firebaseUser) {
      setNotifications([]);
      setMyTickets([]);
      setUnreadCount(0);
      return;
    }
    try {
      const token = await getToken();
      if (!token) return;
      const [notifRes, ticketsRes] = await Promise.all([
        fetch('/api/notifications', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/support/my', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (notifRes.ok) {
        const data = await notifRes.json();
        setNotifications(data.notifications ?? []);
        setUnreadCount(Number(data.unreadCount ?? 0));
      }
      if (ticketsRes.ok) {
        const tData = await ticketsRes.json();
        setMyTickets(tData.tickets ?? []);
      }
    } catch {
      // Ignore background notification polling failures
    }
  }, [firebaseUser, getToken]);

  useEffect(() => {
    void fetchNotifications();
    if (!firebaseUser) return;
    const timer = window.setInterval(() => {
      void fetchNotifications();
    }, 20000);
    const onFocus = () => {
      void fetchNotifications();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [firebaseUser, currentPath, fetchNotifications]);

  useEffect(() => {
    if (!notifOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notifOpen]);

  const handleMarkRead = async (notificationId?: number) => {
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/notifications/read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(notificationId ? { id: notificationId } : { all: true }),
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications ?? []);
        setUnreadCount(Number(data.unreadCount ?? 0));
      }
    } catch {
      // Ignore read failure
    }
  };

  const handleNotificationClick = (item: NotificationRecord) => {
    setNotifOpen(false);
    if (!item.isRead) {
      void handleMarkRead(item.id);
    }
    if (item.linkPath) {
      onNavigate(item.linkPath);
    }
  };

  const handleQuickTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTicketFeedback(null);
    if (!quickMessage.trim()) return;

    setSendingTicket(true);
    try {
      const token = firebaseUser ? await getToken() : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          senderName: quickName.trim() || profile?.displayName || 'زائر المنصة',
          senderContact: quickContact.trim() || profile?.email || 'غير محدد',
          subject: quickSubject,
          orderNumber: quickOrderNum.trim() || null,
          message: quickMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTicketFeedback({
          ok: false,
          text: data.error || 'تعذر إرسال الشكوى حالياً.',
        });
        return;
      }

      setQuickMessage('');
      setQuickOrderNum('');
      setTicketFeedback({
        ok: true,
        text: `تم إرسال شكواك بنجاح برقم ${data.ticket?.ticketNumber || ''} وسيصلك الرد في الإشعارات فور المراجعة.`,
      });
      if (firebaseUser) {
        await fetchNotifications();
      }
    } catch {
      setTicketFeedback({
        ok: false,
        text: 'حدث خطأ في الاتصال بالخادم أثناء الإرسال.',
      });
    } finally {
      setSendingTicket(false);
    }
  };

  const handleLink = (path: string) => {
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  const firstName =
    profile?.displayName?.split(' ')[0] ||
    firebaseUser?.displayName?.split(' ')[0] ||
    null;

  const isActiveAdmin = profile?.role === 'admin' && !profile?.isBanned;

  return (
    <header className="sticky top-0 z-40 w-full">
      <div className="shimmer-surface bg-gradient-to-l from-[#1C123B]/95 via-[#2A1759]/95 to-[#150F2B]/95 backdrop-blur-xl border-b border-purple-300/20 rounded-b-2xl sm:rounded-b-3xl shadow-[0_10px_35px_-12px_rgba(139,92,246,0.45)] pt-[env(safe-area-inset-top)]">
        <div className="max-w-6xl mx-auto px-2.5 sm:px-6 h-16 sm:h-[74px] flex items-center justify-between gap-2 sm:gap-5 overflow-hidden">
          {/* Zone 1: Custom Logo + Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleLink('/')}
            className="flex items-center gap-2 sm:gap-3.5 min-w-0 flex-1 md:flex-initial overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] rounded-xl py-1"
          >
            <BrandLogo sizeClass="w-10 h-10 min-[360px]:w-11 min-[360px]:h-11 sm:w-14 sm:h-14 shrink-0" />
            <div className="text-right leading-tight min-w-0 overflow-hidden">
              <div className="font-display text-[12px] min-[360px]:text-[13px] min-[420px]:text-base sm:text-xl font-extrabold tracking-tight text-white truncate">
                FOR <span className="text-[#C4B5FD]">YOU</span>{' '}
                <span className="text-[#FACC15]">STORE</span>
              </div>
              <p className="text-[11px] text-purple-200/85 hidden sm:block truncate">
                {firstName ? `مرحباً، ${firstName}` : 'متجر الشحن الفوري'}
              </p>
            </div>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium text-purple-100/85"
          >
            <button
              type="button"
              onClick={() => handleLink('/')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                currentPath === '/'
                  ? 'text-white border-[#FACC15]'
                  : 'border-transparent hover:text-white hover:border-purple-300/40'
              }`}
            >
              الرئيسية
            </button>
            <button
              type="button"
              onClick={() => handleLink('/wallet')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                currentPath === '/wallet'
                  ? 'text-white border-[#FACC15]'
                  : 'border-transparent hover:text-white hover:border-purple-300/40'
              }`}
            >
              المحفظة والإيداع
            </button>
            <button
              type="button"
              onClick={() => handleLink('/track')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                currentPath === '/track'
                  ? 'text-white border-[#FACC15]'
                  : 'border-transparent hover:text-white hover:border-purple-300/40'
              }`}
            >
              تتبع الطلب
            </button>
            <button
              type="button"
              onClick={() => handleLink('/faq')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                currentPath === '/faq'
                  ? 'text-white border-[#FACC15]'
                  : 'border-transparent hover:text-white hover:border-purple-300/40'
              }`}
            >
              الأسئلة الشائعة
            </button>
            <button
              type="button"
              onClick={() => handleLink('/contact')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                currentPath === '/contact'
                  ? 'text-white border-[#FACC15]'
                  : 'border-transparent hover:text-white hover:border-purple-300/40'
              }`}
            >
              تواصل معنا
            </button>
          </nav>

          {/* Zone 3: Install + Music + Search + Notifications + Wallet + Account + Menu */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div className="hidden md:block">
              <PWAInstallButton compact alwaysShowWhenNotInstalled />
            </div>

            {musicState.isEnabled && (
              <button
                type="button"
                onClick={() => ambientMusic.toggle()}
                aria-label={
                  musicState.isPlaying && !musicState.isMuted
                    ? 'إيقاف موسيقى الخلفية'
                    : 'تشغيل موسيقى الخلفية'
                }
                title={
                  musicState.isPlaying && !musicState.isMuted
                    ? 'إيقاف الموسيقى'
                    : 'تشغيل الموسيقى'
                }
                className={`flex w-7 h-7 min-[390px]:w-8 min-[390px]:h-8 sm:w-10 sm:h-10 rounded-xl border items-center justify-center transition-all cursor-pointer shrink-0 ${
                  musicState.isPlaying && !musicState.isMuted
                    ? 'bg-[#FACC15]/20 border-[#FACC15]/60 text-[#FACC15] shadow-[0_0_12px_rgba(250,204,21,0.3)]'
                    : 'bg-white/10 hover:bg-white/18 border-white/20 text-purple-100'
                }`}
              >
                {musicState.isPlaying && !musicState.isMuted ? (
                  <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onQuickSearchClick}
              aria-label="بحث سريع عن التطبيقات"
              className="hidden sm:flex w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 items-center justify-center text-white transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setTicketFeedback(null);
                setNotifOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    setNotifTab('inbox');
                    if (firebaseUser) void fetchNotifications();
                  }
                  return next;
                });
              }}
              aria-label="الإشعارات والشكاوى"
              aria-expanded={notifOpen}
              className={`relative w-7 h-7 min-[390px]:w-8 min-[390px]:h-8 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                notifOpen
                  ? 'bg-[#FACC15]/25 border-[#FACC15] text-[#FACC15] shadow-[0_0_14px_rgba(250,204,21,0.35)]'
                  : 'bg-white/10 hover:bg-white/18 border-white/15 text-[#FACC15]'
              }`}
            >
              <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -left-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white font-mono-tabular text-[10px] font-bold flex items-center justify-center shadow-[0_0_8px_rgba(244,63,94,0.6)]">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Wallet Balance Pill when Signed In */}
            {firebaseUser && (
              <button
                type="button"
                onClick={() => handleLink('/wallet')}
                aria-label="رصيد المحفظة وإيداع الأموال"
                className={`shimmer-surface inline-flex items-center gap-1 sm:gap-1.5 px-1.5 min-[390px]:px-2 sm:px-3 h-7 min-[390px]:h-8 sm:h-10 rounded-xl border font-mono-tabular text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  currentPath === '/wallet'
                    ? 'bg-emerald-500/25 border-emerald-400 text-white'
                    : 'bg-white/10 hover:bg-white/18 border-emerald-400/40 text-white'
                }`}
              >
                <Plus className="hidden min-[390px]:block w-3 h-3 text-emerald-300 shrink-0" />
                <span dir="ltr" className="text-[#FACC15]">
                  {formatPriceUsd(profile?.walletBalanceCents ?? 0)}
                </span>
                <Wallet className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              </button>
            )}

            {firebaseUser ? (
              <button
                type="button"
                onClick={() => handleLink('/account')}
                aria-label={isActiveAdmin ? 'الإدارة' : 'حسابي'}
                className="shimmer-surface relative inline-flex items-center justify-center gap-1 sm:gap-2 w-7 min-[390px]:w-8 sm:w-auto sm:px-3.5 h-7 min-[390px]:h-8 sm:h-10 rounded-xl bg-[#0D0B18]/80 border border-[#FACC15]/40 text-[11px] sm:text-sm font-medium text-white hover:border-[#FACC15] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FACC15]" />
                <span className="hidden sm:inline">
                  {isActiveAdmin ? 'الإدارة' : 'حسابي'}
                </span>
                {(profile?.pendingInvitations?.length ?? 0) > 0 && (
                  <span
                    aria-label="دعوة إدارية جديدة"
                    className="absolute -top-0.5 -left-0.5 sm:static w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#FACC15] shadow-[0_0_8px_#FACC15]"
                  />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  openAuthModal();
                }}
                className="shimmer-btn inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 h-7 min-[390px]:h-8 sm:h-10 rounded-xl bg-gradient-to-l from-[#FACC15] to-[#EAB308] text-[#0B0B14] text-[11px] sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>دخول</span>
              </button>
            )}

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden inline-flex items-center justify-center w-7 h-7 min-[390px]:w-8 min-[390px]:h-8 rounded-xl bg-white/10 border border-white/15 text-white cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Portal-rendered Notifications & Complaints Center (avoids header overflow clipping!) */}
      {notifOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="مركز الإشعارات والشكاوى"
            className="fixed inset-0 z-50 flex items-start justify-center sm:justify-end p-3 pt-16 sm:p-5 sm:pt-20 bg-black/55 backdrop-blur-sm"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setNotifOpen(false);
              }
            }}
          >
            <div className="w-full max-w-md rounded-2xl bg-[#111221]/98 border border-purple-400/35 shadow-[0_24px_70px_-15px_rgba(0,0,0,0.95),0_0_40px_-15px_rgba(139,92,246,0.4)] overflow-hidden flex flex-col max-h-[82dvh]">
              {/* Panel Header */}
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#090A14]">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#FACC15]" />
                  <span className="font-display font-bold text-sm text-white">
                    الرسائل والإشعارات
                  </span>
                  {unreadCount > 0 && (
                    <span className="text-[11px] font-mono-tabular text-[#FACC15]">
                      ({unreadCount} جديد)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {firebaseUser && unreadCount > 0 && notifTab === 'inbox' && (
                    <button
                      type="button"
                      onClick={() => {
                        void handleMarkRead();
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:text-emerald-200 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>قراءة الكل</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    aria-label="إغلاق الإشعارات"
                    className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Switcher Tabs inside Bell Panel */}
              <div className="p-2 bg-[#0B0C17] border-b border-white/8 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setNotifTab('inbox')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    notifTab === 'inbox'
                      ? 'bg-[#7C3AED] text-white'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>الإشعارات والردود</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isActiveAdmin) {
                      setNotifOpen(false);
                      onNavigate('/admin?tab=support');
                    } else {
                      setNotifTab('complaint');
                    }
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    notifTab === 'complaint'
                      ? 'bg-[#FACC15] text-[#07070D]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>{isActiveAdmin ? 'صندوق شكاوى العملاء' : 'إرسال شكوى أو رسالة'}</span>
                </button>
              </div>

              {/* Body */}
              {notifTab === 'inbox' ? (
                <div className="overflow-y-auto divide-y divide-white/6 flex-1">
                  {!firebaseUser ? (
                    <div className="p-6 text-center space-y-4">
                      <ShieldAlert className="w-10 h-10 text-[#FACC15] mx-auto opacity-85" />
                      <div className="space-y-1">
                        <p className="font-display font-bold text-sm text-white">
                          سجّل الدخول لعرض إشعاراتك وردود الإدارة
                        </p>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          ستظهر لك هنا إشعارات طلبات الشحن، إيداعات المحفظة، وردود الدعم الفني على شكاويك.
                        </p>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2 justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            openAuthModal();
                          }}
                          className="shimmer-btn px-4 py-2 rounded-xl bg-gradient-to-l from-[#FACC15] to-[#EAB308] text-[#07070D] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>تسجيل الدخول الآن</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotifTab('complaint')}
                          className="px-4 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-white text-xs font-semibold cursor-pointer"
                        >
                          إرسال شكوى سريعة
                        </button>
                      </div>
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="p-8 text-center space-y-3">
                      <p className="text-xs text-slate-400 leading-relaxed">
                        لا توجد رسائل أو إشعارات جديدة حتى الآن. ستصلك هنا تحديثات طلباتك، إيداعات المحفظة، وردود الإدارة على الشكاوى فوراً.
                      </p>
                      {!isActiveAdmin && (
                        <button
                          type="button"
                          onClick={() => setNotifTab('complaint')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#7C3AED]/25 hover:bg-[#7C3AED]/40 border border-purple-400/35 text-xs font-semibold text-white cursor-pointer"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5 text-[#FACC15]" />
                          <span>هل لديك شكوى أو استفسار؟ أرسله الآن</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    notifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNotificationClick(item)}
                        className={`w-full text-right px-4 py-3.5 hover:bg-white/[0.04] transition-colors flex items-start gap-2.5 cursor-pointer ${
                          item.isRead ? 'opacity-75' : 'bg-[#8B5CF6]/12'
                        }`}
                      >
                        <span
                          className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                            item.isRead
                              ? 'bg-slate-600'
                              : 'bg-[#FACC15] shadow-[0_0_8px_#FACC15]'
                          }`}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-bold text-white leading-snug">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-300 leading-relaxed whitespace-pre-line">
                            {item.body}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {formatDateTimeAr(item.createdAt)}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                  <div className="p-3 bg-[#090A14] border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate('/contact');
                      }}
                      className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-l from-[#7C3AED]/30 to-[#FACC15]/15 hover:from-[#7C3AED]/45 hover:to-[#FACC15]/25 border border-purple-400/35 text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer transition"
                    >
                      <MessageSquarePlus className="w-4 h-4 text-[#FACC15]" />
                      <span>فتح صفحة الشكاوى والاستفسارات والأسئلة الشائعة</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="overflow-y-auto p-4 space-y-4 flex-1">
                  <form onSubmit={handleQuickTicketSubmit} className="space-y-3">
                    {!firebaseUser && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          required
                          value={quickName}
                          onChange={(e) => setQuickName(e.target.value)}
                          placeholder="اسمك الكامل"
                          className="h-9 px-3 rounded-xl bg-[#070811] border border-white/15 text-white text-xs"
                        />
                        <input
                          type="text"
                          required
                          value={quickContact}
                          onChange={(e) => setQuickContact(e.target.value)}
                          placeholder="بريدك أو رقم الواتساب"
                          className="h-9 px-3 rounded-xl bg-[#070811] border border-white/15 text-white text-xs"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <select
                        value={quickSubject}
                        onChange={(e) => setQuickSubject(e.target.value)}
                        className="h-9 px-3 rounded-xl bg-[#070811] border border-white/15 text-white text-xs"
                      >
                        <option value="شكوى أو تأخير في طلب شحن">شكوى أو تأخير في طلب شحن</option>
                        <option value="مشكلة في إيداع المحفظة">مشكلة في إيداع المحفظة</option>
                        <option value="خطأ في رقم المعرف (ID)">خطأ في رقم المعرف (ID)</option>
                        <option value="استفسار عام أو اقتراح">استفسار عام أو اقتراح</option>
                      </select>
                      <input
                        type="text"
                        dir="ltr"
                        value={quickOrderNum}
                        onChange={(e) => setQuickOrderNum(e.target.value)}
                        placeholder="رقم الطلب (اختياري) FY-..."
                        className="h-9 px-3 rounded-xl bg-[#070811] border border-white/15 text-white font-mono-tabular text-xs text-right"
                      />
                    </div>

                    <textarea
                      required
                      rows={3}
                      value={quickMessage}
                      onChange={(e) => setQuickMessage(e.target.value)}
                      placeholder="اكتب شكواك أو رسالتك بالتفصيل ليتم إرسالها مباشرة للإدارة..."
                      className="w-full p-3 rounded-xl bg-[#070811] border border-white/15 text-white text-xs focus:outline-none focus:border-[#FACC15]/70"
                    />

                    {ticketFeedback && (
                      <div
                        className={`rounded-xl p-2.5 text-xs flex items-start gap-2 border ${
                          ticketFeedback.ok
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                            : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                        }`}
                      >
                        {ticketFeedback.ok ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <span>{ticketFeedback.text}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="submit"
                        disabled={sendingTicket}
                        className="shimmer-btn flex-1 h-10 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {sendingTicket ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>{sendingTicket ? 'جاري الإرسال...' : 'إرسال الشكوى للإدارة'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onNavigate('/contact');
                        }}
                        className="h-10 px-3 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs text-slate-200 cursor-pointer shrink-0"
                      >
                        صفحة الدعم
                      </button>
                    </div>
                  </form>

                  {/* Recent tickets preview */}
                  {firebaseUser && myTickets.length > 0 && (
                    <div className="pt-3 border-t border-white/10 space-y-2">
                      <p className="text-[11px] font-bold text-slate-300">
                        شكاويك الأخيرة ({myTickets.length})
                      </p>
                      <div className="space-y-2">
                        {myTickets.slice(0, 3).map((t) => (
                          <div
                            key={t.id}
                            className="rounded-xl bg-[#080912] border border-white/10 p-2.5 space-y-1 text-[11px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono-tabular font-bold text-[#FACC15]">
                                {t.ticketNumber}
                              </span>
                              <span
                                className={
                                  t.status === 'replied'
                                    ? 'text-emerald-300 font-bold'
                                    : t.status === 'closed'
                                      ? 'text-slate-400'
                                      : 'text-amber-300 font-bold'
                                }
                              >
                                {t.status === 'replied'
                                  ? 'تم الرد'
                                  : t.status === 'closed'
                                    ? 'مغلقة'
                                    : 'قيد المراجعة'}
                              </span>
                            </div>
                            <p className="text-slate-200 truncate">{t.subject}</p>
                            {t.adminReply && (
                              <p className="text-emerald-200 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2 py-1">
                                رد الإدارة: {t.adminReply}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden mx-3 mt-2 rounded-2xl border border-purple-400/20 bg-[#100E1C]/95 backdrop-blur-xl px-4 py-3 space-y-1 shadow-2xl">
          {profile?.platformCode && (
            <div className="px-3 py-2 mb-1 rounded-xl bg-white/5 border border-purple-400/20 flex items-center justify-between text-xs">
              <span className="text-slate-400">معرفك بالمنصة (ID)</span>
              <span className="font-mono-tabular font-bold text-[#FACC15]">
                {profile.platformCode}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => handleLink('/')}
            className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 block cursor-pointer"
          >
            الرئيسية
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onQuickSearchClick();
            }}
            className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 flex items-center gap-2 cursor-pointer"
          >
            <Search className="w-4 h-4 text-[#A78BFA]" />
            <span>البحث عن تطبيق</span>
          </button>
          <button
            type="button"
            onClick={() => handleLink('/wallet')}
            className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-emerald-300 hover:bg-white/5 flex items-center justify-between cursor-pointer"
          >
            <span>المحفظة والإيداع</span>
            {firebaseUser && (
              <span dir="ltr" className="font-mono-tabular font-bold text-[#FACC15]">
                {formatPriceUsd(profile?.walletBalanceCents ?? 0)}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => handleLink('/track')}
            className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 block cursor-pointer"
          >
            تتبع الطلب
          </button>
          <button
            type="button"
            onClick={() => handleLink('/faq')}
            className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 block cursor-pointer"
          >
            الأسئلة الشائعة
          </button>
          <button
            type="button"
            onClick={() => handleLink('/contact')}
            className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 block cursor-pointer"
          >
            تواصل معنا والشكاوى
          </button>
          {isActiveAdmin && (
            <button
              type="button"
              onClick={() => handleLink('/admin')}
              className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-[#FACC15] hover:bg-white/5 block cursor-pointer"
            >
              لوحة الإدارة
            </button>
          )}
          {musicState.isEnabled && (
            <button
              type="button"
              onClick={() => ambientMusic.toggle()}
              className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {musicState.isPlaying && !musicState.isMuted ? (
                  <Volume2 className="w-4 h-4 text-[#FACC15]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
                <span>موسيقى الخلفية</span>
              </span>
              <span
                className={`text-xs font-bold ${
                  musicState.isPlaying && !musicState.isMuted
                    ? 'text-[#FACC15]'
                    : 'text-slate-400'
                }`}
              >
                {musicState.isPlaying && !musicState.isMuted ? 'قيد التشغيل' : 'متوقفة'}
              </span>
            </button>
          )}
          <div className="pt-2 px-2">
            <PWAInstallButton alwaysShowWhenNotInstalled className="w-full" />
          </div>
        </div>
      )}
    </header>
  );
}
