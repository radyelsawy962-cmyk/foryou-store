import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Loader2,
  MessageCircle,
  MessageSquareText,
  Radio,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { StoreSettings, SupportTicketRecord } from '../types/store';
import { formatDateTimeAr } from '../utils/format';

interface ContactViewProps {
  settings?: StoreSettings | null;
  onNavigate?: (path: string) => void;
}

function buildWaUrl(num: string): string {
  const digits = num.replace(/[^\d]/g, '');
  return `https://wa.me/${digits}`;
}

export function ContactView({ settings, onNavigate }: ContactViewProps) {
  const { firebaseUser, profile, getToken } = useAuth();
  const [contactName, setContactName] = useState('');
  const [contactContact, setContactContact] = useState('');
  const [subject, setSubject] = useState('شكوى أو تأخير في طلب شحن');
  const [orderNumber, setOrderNumber] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedTicketNumber, setSubmittedTicketNumber] = useState<string | null>(null);
  const [myTickets, setMyTickets] = useState<SupportTicketRecord[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  useEffect(() => {
    if (profile) {
      setContactName((prev) => prev || profile.displayName || '');
      setContactContact((prev) => prev || profile.email || '');
    }
  }, [profile]);

  const fetchMyTickets = useCallback(async () => {
    if (!firebaseUser) {
      setMyTickets([]);
      return;
    }
    setLoadingTickets(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/support/my', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMyTickets(data.tickets ?? []);
      }
    } catch {
      // Ignore silent fetch error
    } finally {
      setLoadingTickets(false);
    }
  }, [firebaseUser, getToken]);

  useEffect(() => {
    void fetchMyTickets();
  }, [fetchMyTickets]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!contactName.trim() || !contactContact.trim() || !contactMessage.trim()) {
      setSubmitError('يرجى ملء الاسم ووسيلة التواصل وتفاصيل الشكوى أو الرسالة.');
      return;
    }

    setSubmitting(true);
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
          senderName: contactName.trim(),
          senderContact: contactContact.trim(),
          subject,
          orderNumber: orderNumber.trim() || null,
          message: contactMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'تعذر إرسال رسالتك حالياً.');
        return;
      }

      setSubmittedTicketNumber(data.ticket?.ticketNumber || 'تم التسجيل');
      setOrderNumber('');
      setContactMessage('');
      if (firebaseUser) {
        await fetchMyTickets();
      }
    } catch {
      setSubmitError('حدث خطأ في الاتصال بالخادم أثناء إرسال الرسالة.');
    } finally {
      setSubmitting(false);
    }
  };

  const showWhatsappBox =
    Boolean(settings?.whatsappEnabled) &&
    Boolean(
      settings?.whatsappNumber1?.trim() ||
        settings?.whatsappNumber2?.trim() ||
        settings?.whatsappChannelUrl?.trim()
    );

  return (
    <main className="w-full min-w-0 max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 pb-24 md:pb-12 space-y-8">
      <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              مركز الشكاوى والاستفسارات
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              هل واجهت تأخيراً في أحد الطلبات أو مشكلة في الإيداع أو لديك استفسار أو سؤال للإدارة؟
              أرسل رسالتك هنا وستصل فوراً لإدارة FOR YOU STORE وسيصلك الرد مباشرة في إشعاراتك.
            </p>
          </div>

          <div className="space-y-1.5 text-xs sm:text-sm text-slate-400">
            <p>ساعات العمل: يومياً على مدار 24 ساعة</p>
            <p>متوسط زمن الاستجابة: أقل من 15 دقيقة</p>
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('/faq')}
              className="w-full flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#07070D]/90 border border-white/12 hover:border-[#FACC15]/45 text-xs sm:text-sm font-semibold text-white cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#FACC15]" />
                <span>تصفح الأسئلة الشائعة والإجابات السريعة</span>
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </button>
          )}

          {showWhatsappBox && (
            <div className="rounded-2xl bg-[#091812]/90 border border-emerald-400/30 p-4 space-y-3">
              <div className="flex items-center gap-2 text-emerald-300 text-xs sm:text-sm font-bold">
                <MessageCircle className="w-4 h-4" />
                <span>تواصل مباشر عبر واتساب</span>
              </div>
              <div className="space-y-2">
                {settings?.whatsappNumber1?.trim() && (
                  <a
                    href={buildWaUrl(settings.whatsappNumber1)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-semibold text-white transition-colors"
                  >
                    <span>واتساب الدعم 1</span>
                    <span dir="ltr" className="font-mono-tabular text-emerald-300">
                      {settings.whatsappNumber1}
                    </span>
                  </a>
                )}
                {settings?.whatsappNumber2?.trim() && (
                  <a
                    href={buildWaUrl(settings.whatsappNumber2)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-semibold text-white transition-colors"
                  >
                    <span>واتساب الدعم 2</span>
                    <span dir="ltr" className="font-mono-tabular text-emerald-300">
                      {settings.whatsappNumber2}
                    </span>
                  </a>
                )}
                {settings?.whatsappChannelUrl?.trim() && (
                  <a
                    href={settings.whatsappChannelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-500 text-[#07070D] text-xs font-bold"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5" />
                      <span>{settings.whatsappChannelLabel || 'انضم لقناة الواتساب'}</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          {submittedTicketNumber ? (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-6 space-y-3">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                <CheckCircle2 className="w-5 h-5" />
                <span>تم استلام شكواك / رسالتك بنجاح ({submittedTicketNumber})</span>
              </div>
              <p className="text-sm text-slate-300">
                وصلت رسالتك إلى صندوق الإدارة الآن. عند الرد عليها سيصلك إشعار مباشر في زر الجرس أعلى المنصة.
              </p>
              <button
                type="button"
                onClick={() => setSubmittedTicketNumber(null)}
                className="text-sm font-medium text-[#FACC15] hover:underline cursor-pointer"
              >
                إرسال رسالة أو شكوى جديدة
              </button>
            </div>
          ) : (
            <form onSubmit={handleContactSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    الاسم
                  </label>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="الاسم الكامل"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#07070D] border border-white/12 text-white text-sm focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    البريد الإلكتروني أو رقم الواتساب
                  </label>
                  <input
                    type="text"
                    required
                    value={contactContact}
                    onChange={(e) => setContactContact(e.target.value)}
                    placeholder="example@email.com أو 010..."
                    className="w-full h-11 px-3.5 rounded-xl bg-[#07070D] border border-white/12 text-white text-sm focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    نوع الرسالة / الشكوى
                  </label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#07070D] border border-white/12 text-white text-sm focus:outline-none focus:border-[#8B5CF6]"
                  >
                    <option value="شكوى أو تأخير في طلب شحن">شكوى أو تأخير في طلب شحن</option>
                    <option value="مشكلة في إيداع المحفظة">مشكلة في إيداع المحفظة</option>
                    <option value="خطأ في رقم المعرف (ID)">خطأ في رقم المعرف (ID)</option>
                    <option value="استفسار عام أو باقة خاصة">استفسار عام أو طلب كمية كبيرة</option>
                    <option value="أخرى">أخرى</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    رقم الطلب أو الإيداع (اختياري)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder="FY-12345678"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#07070D] border border-white/12 text-white font-mono-tabular text-sm text-right focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  تفاصيل الشكوى أو الاستفسار
                </label>
                <textarea
                  required
                  rows={4}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="اشرح مشكلتك أو سؤالك بوضوح..."
                  className="w-full p-3.5 rounded-xl bg-[#07070D] border border-white/12 text-white text-sm focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>

              {submitError && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-500/35 p-3 text-xs text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="shimmer-btn inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-semibold text-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{submitting ? 'جاري الإرسال...' : 'إرسال الشكوى / الاستفسار'}</span>
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Signed-in customer's previous complaints & admin replies */}
      {firebaseUser && (
        <section className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <MessageSquareText className="w-5 h-5 text-[#FACC15]" />
              <span>سجل شكاويك ورسائلك وردود الإدارة</span>
            </h2>
            <span className="text-xs text-slate-400 font-mono-tabular">
              {myTickets.length} رسالة
            </span>
          </div>

          {loadingTickets && myTickets.length === 0 ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-[#8B5CF6]" />
            </div>
          ) : myTickets.length === 0 ? (
            <p className="text-sm text-slate-400">
              لم تقم بإرسال أي شكاوى أو رسائل دعم حتى الآن.
            </p>
          ) : (
            <div className="space-y-3">
              {myTickets.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl bg-[#07070D]/90 border border-white/10 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono-tabular text-xs font-bold text-[#FACC15]">
                        {t.ticketNumber}
                      </span>
                      <span className="text-sm font-bold text-white">{t.subject}</span>
                      {t.orderNumber && (
                        <span
                          dir="ltr"
                          className="text-[11px] font-mono-tabular text-purple-200 bg-purple-500/15 px-2 py-0.5 rounded-md"
                        >
                          {t.orderNumber}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        t.status === 'replied'
                          ? 'text-emerald-300'
                          : t.status === 'closed'
                            ? 'text-slate-400'
                            : 'text-amber-300'
                      }`}
                    >
                      {t.status === 'replied'
                        ? 'تم الرد من الإدارة'
                        : t.status === 'closed'
                          ? 'مغلقة'
                          : 'قيد المراجعة'}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                    {t.message}
                  </p>

                  {t.adminReply && (
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 space-y-1">
                      <p className="text-xs font-bold text-emerald-300">رد فريق الإدارة:</p>
                      <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed whitespace-pre-line">
                        {t.adminReply}
                      </p>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-500">{formatDateTimeAr(t.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
