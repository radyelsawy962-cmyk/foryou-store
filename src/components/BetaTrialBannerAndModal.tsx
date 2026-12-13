import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Loader2,
  LogIn,
  MessageSquareHeart,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface BetaTrialWelcomeAndFeedbackProps {
  betaMessage: string;
}

const EASE_OPTIONS = [
  'سهلة وسريعة جداً',
  'جيدة وتحتاج تحسينات بسيطة',
  'صعبة أو غير واضحة في بعض الأجزاء',
] as const;

export function BetaTrialWelcomeAndFeedback({
  betaMessage,
}: BetaTrialWelcomeAndFeedbackProps) {
  const { firebaseUser, profile, openAuthModal, getToken } = useAuth();

  const [showWelcomeModal, setShowWelcomeModal] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return !sessionStorage.getItem('fy_beta_welcome_seen');
    } catch {
      return true;
    }
  });

  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [easeRating, setEaseRating] = useState<string>(EASE_OPTIONS[0]);
  const [senderName, setSenderName] = useState('');
  const [senderContact, setSenderContact] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setSenderName((prev) => prev || profile.displayName || '');
      setSenderContact((prev) => prev || profile.email || '');
    }
  }, [profile]);

  const dismissWelcome = () => {
    setShowWelcomeModal(false);
    try {
      sessionStorage.setItem('fy_beta_welcome_seen', '1');
    } catch {
      // ignore storage failure
    }
  };

  const openFeedback = () => {
    dismissWelcome();
    setSubmittedCode(null);
    setSubmitError(null);
    setShowFeedbackModal(true);
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!senderName.trim() || !feedbackText.trim()) {
      setSubmitError('يرجى كتابة اسمك ورأيك أو التعديلات التي تقترحها.');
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

      const combinedMessage = `تقييم سهولة الاستخدام: ${easeRating}\n\nالملاحظات والمقترحات:\n${feedbackText.trim()}`;
      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          senderName: senderName.trim(),
          senderContact: senderContact.trim() || profile?.email || 'تقييم تجريبي',
          subject: 'تقييم الفترة التجريبية للمنصة',
          orderNumber: null,
          message: combinedMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'تعذر إرسال رأيك حالياً.');
        return;
      }

      setSubmittedCode(data.ticket?.ticketNumber || 'تم التسجيل');
      setFeedbackText('');
    } catch {
      setSubmitError('حدث خطأ في الاتصال بالخادم.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Slim Non-Intrusive Top Trial Notice Bar */}
      <div className="max-w-6xl mx-auto w-full px-3.5 sm:px-6 pt-2.5">
        <div className="shimmer-surface rounded-2xl bg-gradient-to-l from-[#1C123B]/95 via-[#131026]/95 to-[#1F170A]/90 border border-[#FACC15]/40 px-3.5 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FACC15]/20 border border-[#FACC15]/40 text-[#FACC15] font-extrabold text-[10px] sm:text-[11px] shrink-0">
              <FlaskConical className="w-3 h-3" />
              <span>نسخة تجريبية</span>
            </span>
            <p className="text-slate-200 truncate">
              المنصة في فترة المعاينة والتجربة وليست قيد التشغيل الفعلي بعد — يسعدنا رأيك!
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowWelcomeModal(true)}
              className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-slate-200 text-[11px] font-semibold cursor-pointer"
            >
              تفاصيل الترحيب
            </button>
            <button
              type="button"
              onClick={openFeedback}
              className="px-3 py-1 rounded-lg bg-[#FACC15] hover:bg-amber-300 text-[#07070D] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <MessageSquareHeart className="w-3.5 h-3.5" />
              <span>أرسل رأيك وتقييمك</span>
            </button>
          </div>
        </div>
      </div>

      {/* First-Visit Welcome Modal */}
      {showWelcomeModal && (
        <div
          className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={dismissWelcome}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="shimmer-surface max-w-lg w-full rounded-3xl bg-gradient-to-b from-[#1A1335] via-[#100D1E] to-[#080710] border border-[#FACC15]/45 p-6 sm:p-7 text-center space-y-5 shadow-[0_28px_70px_-15px_rgba(139,92,246,0.65)] modal-pop relative"
          >
            <button
              type="button"
              onClick={dismissWelcome}
              aria-label="إغلاق رسالة الترحيب"
              className="absolute top-4 left-4 p-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center gap-2.5">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#FACC15]/25 to-[#8B5CF6]/30 border border-[#FACC15]/50 flex items-center justify-center shadow-[0_0_24px_rgba(250,204,21,0.28)]">
                <FlaskConical className="w-7 h-7 text-[#FACC15]" />
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FACC15]/15 border border-[#FACC15]/45 text-[#FACC15] text-xs font-extrabold">
                <span>فترة تجريبية للمعاينة (Beta)</span>
              </span>
            </div>

            <div className="space-y-2.5">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                مرحباً بكم في منصة FOR YOU STORE
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                {betaMessage}
              </p>
            </div>

            <div className="rounded-2xl bg-[#07070D]/80 border border-purple-400/20 p-3.5 text-right space-y-1.5 text-xs text-slate-300">
              <p className="font-bold text-[#FACC15] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>كيف تساعدنا خلال زيارتك؟</span>
              </p>
              <p>• جرّب تسجيل الدخول وتصفح أقسام التطبيقات والصفحات المختلفة.</p>
              <p>• أخبرنا هل التنقل سهل وواضح، وهل هناك أي شيء تقترح تعديله أو إضافته.</p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={dismissWelcome}
                className="shimmer-btn flex-1 h-11 px-4 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white font-display font-bold text-xs sm:text-sm cursor-pointer"
              >
                ابدأ تصفح المنصة
              </button>

              {!firebaseUser && (
                <button
                  type="button"
                  onClick={() => {
                    dismissWelcome();
                    openAuthModal();
                  }}
                  className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-4 h-4 text-[#FACC15]" />
                  <span>تسجيل الدخول</span>
                </button>
              )}

              <button
                type="button"
                onClick={openFeedback}
                className="h-11 px-4 rounded-xl bg-[#FACC15] hover:bg-amber-300 text-[#07070D] font-display font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageSquareHeart className="w-4 h-4" />
                <span>أرسل رأيك</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Trial Feedback Modal */}
      {showFeedbackModal && (
        <div
          className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowFeedbackModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="shimmer-surface max-w-md w-full rounded-3xl bg-[#12121F] border border-[#FACC15]/40 p-5 sm:p-6 space-y-4 modal-pop text-right"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-white font-display font-extrabold text-base">
                <MessageSquareHeart className="w-5 h-5 text-[#FACC15]" />
                <span>رأيك يهمّنا — تقييم الفترة التجريبية</span>
              </div>
              <button
                type="button"
                onClick={() => setShowFeedbackModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {submittedCode ? (
              <div className="rounded-2xl bg-emerald-500/12 border border-emerald-400/40 p-5 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-emerald-300 mx-auto" />
                <h3 className="font-display font-bold text-base text-white">
                  شكراً جزيلاً على رأيك ومشاركتك!
                </h3>
                <p className="text-xs text-slate-200 leading-relaxed">
                  تم إرسال ملاحظاتك مباشرة إلى إدارة المنصة ({submittedCode}) وسنأخذها بعين الاعتبار لتحسين المنصة قبل الإطلاق الرسمي.
                </p>
                <button
                  type="button"
                  onClick={() => setShowFeedbackModal(false)}
                  className="w-full h-10 rounded-xl bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer"
                >
                  العودة لتصفح المنصة
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitFeedback} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    ما مدى سهولة استخدام المنصة؟
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {EASE_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setEaseRating(opt)}
                        className={`px-3 py-2 rounded-xl border text-xs font-semibold text-right cursor-pointer transition-colors ${
                          easeRating === opt
                            ? 'bg-[#FACC15]/15 border-[#FACC15] text-[#FACC15]'
                            : 'bg-[#07070D] border-white/12 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">الاسم *</label>
                    <input
                      type="text"
                      required
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="اسمك الكريم"
                      className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">
                      واتساب أو بريد (اختياري)
                    </label>
                    <input
                      type="text"
                      value={senderContact}
                      onChange={(e) => setSenderContact(e.target.value)}
                      placeholder="للتواصل والرد عليك"
                      className="w-full h-10 px-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    رأيك أو أي شيء تقترح تعديله أو إضافته *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={feedbackText}
                    onChange={(e) => setFeedbackText(e.target.value)}
                    placeholder="اكتب رأيك بصراحة حول التصميم، السرعة، الألوان، أو أي ميزة تريد تعديلها..."
                    className="w-full p-3 rounded-xl bg-[#07070D] border border-white/15 text-white text-xs sm:text-sm"
                  />
                </div>

                {submitError && (
                  <p className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3 py-2">
                    {submitError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowFeedbackModal(false)}
                    className="px-4 h-10 rounded-xl border border-white/15 text-slate-300 text-xs cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="shimmer-btn px-5 h-10 rounded-xl bg-[#FACC15] hover:bg-amber-300 text-[#07070D] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>{submitting ? 'جاري الإرسال...' : 'إرسال الرأي للإدارة'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
