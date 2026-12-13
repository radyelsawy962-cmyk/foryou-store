import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  alwaysShowWhenNotInstalled?: boolean;
  className?: string;
  label?: string;
}

export function PWAInstallButton({
  compact = false,
  alwaysShowWhenNotInstalled = false,
  className = '',
  label,
}: PWAInstallButtonProps) {
  const {
    canInstall,
    hasNativePrompt,
    isIOS,
    isAndroid,
    isInAppBrowser,
    isInstalled,
    promptInstall,
    markManualInstalled,
  } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) return null;
  if (!alwaysShowWhenNotInstalled && !canInstall) return null;

  const handleClick = async () => {
    if (hasNativePrompt) {
      const accepted = await promptInstall();
      if (!accepted) {
        // User dismissed Chrome's native dialog or it failed — keep guide reachable if needed
        return;
      }
      return;
    }
    setShowGuideModal(true);
  };

  const handleOpenInChrome = () => {
    if (typeof window === 'undefined') return;
    const { host, pathname, search, hash } = window.location;
    const intentUrl = `intent://${host}${pathname}${search}${hash}#Intent;scheme=https;package=com.android.chrome;end`;
    window.location.href = intentUrl;
  };

  const handleCopyLink = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  const buttonText =
    label ||
    (hasNativePrompt
      ? 'تثبيت تلقائي الآن'
      : isInAppBrowser
        ? 'فتح للتثبيت'
        : 'تثبيت التطبيق');

  return (
    <>
      <button
        type="button"
        onClick={() => {
          void handleClick();
        }}
        title="تثبيت تطبيق FOR YOU STORE على الهاتف"
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#FACC15]/50 bg-gradient-to-l from-[#FACC15]/20 to-[#8B5CF6]/20 text-[#FEF08A] hover:border-[#FACC15] hover:bg-[#FACC15]/25 transition cursor-pointer shrink-0 ${
          compact ? 'h-9 px-2.5 text-[11px] font-bold' : 'h-10 px-4 text-xs sm:text-sm font-bold'
        } ${className}`}
      >
        <Download className="w-4 h-4 shrink-0 text-[#FACC15]" />
        <span>{buttonText}</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#FACC15]/35 bg-[#121220] p-5 text-right shadow-2xl modal-pop space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#FACC15]" />
                <h3 className="font-bold text-white text-base">
                  {isInAppBrowser
                    ? 'افتح المتصفح للتثبيت التلقائي'
                    : isIOS
                      ? 'تثبيت FOR YOU STORE على iPhone'
                      : 'تثبيت تطبيق FOR YOU STORE على الهاتف'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInAppBrowser ? (
              <div className="space-y-3">
                <p className="text-xs sm:text-sm text-amber-200 bg-amber-500/12 border border-amber-400/30 rounded-xl p-3 leading-relaxed">
                  تطبيقات المحادثة (مثل واتساب أو تيليجرام أو فيسبوك) تمنع نافذة التثبيت التلقائي بداخلها.
                  افتح الرابط في متصفح هاتفك الأصلي ليظهر لك زر التثبيت الفوري بضغطة واحدة:
                </p>

                <div className="flex flex-col gap-2">
                  {isAndroid && !isIOS && (
                    <button
                      type="button"
                      onClick={handleOpenInChrome}
                      className="w-full h-11 px-4 rounded-xl bg-gradient-to-l from-[#FACC15] to-[#EAB308] text-[#07070D] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4 shrink-0" />
                      <span>فتح في متصفح Google Chrome الآن</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyLink();
                    }}
                    className="w-full h-10 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-300" />
                        <span className="text-emerald-200">تم نسخ الرابط — الصقه في Chrome أو Safari</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-[#FACC15]" />
                        <span>نسخ رابط المنصة لفتحه في المتصفح</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  أو اضغط على النقاط الثلاث بالأعلى واختر <strong className="text-slate-200">«فتح في المتصفح» (Open in Browser)</strong>.
                </p>
              </div>
            ) : isIOS ? (
              <ol className="space-y-2.5 text-sm text-[#CBD5E1] leading-relaxed">
                <li className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    اضغط على زر المشاركة{' '}
                    <Share className="inline w-4 h-4 text-[#FACC15] mx-0.5" /> في شريط متصفح Safari بالأسفل.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>اضغط «إضافة» ليعمل المتجر كتطبيق مستقل بشعاره على هاتفك.</span>
                </li>
              </ol>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-300 bg-white/5 border border-white/10 rounded-xl p-3 leading-relaxed">
                  ملاحظة: متصفح الهاتف لا يسمح لأي موقع بتثبيت تطبيق صامتاً دون تأكيدك. إذا لم تظهر نافذة التثبيت التلقائية من المتصفح، اتبع هذه الخطوة البسيطة:
                </p>
                <ol className="space-y-2.5 text-sm text-[#CBD5E1] leading-relaxed">
                  <li className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      افتح قائمة النقاط الثلاث{' '}
                      <MoreVertical className="inline w-4 h-4 text-[#FACC15]" /> أعلى متصفح Chrome.
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      اختر <strong className="text-[#FACC15]">«تثبيت التطبيق»</strong> أو{' '}
                      <strong className="text-[#FACC15]">«إضافة إلى الشاشة الرئيسية»</strong>.
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>سيُضاف التطبيق فوراً بأيقونته الملكية على شاشة موبايلك.</span>
                  </li>
                </ol>
              </div>
            )}

            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowGuideModal(false);
                  markManualInstalled();
                }}
                className="flex-1 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>تم التثبيت — إخفاء البطاقة</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="h-10 px-4 rounded-xl border border-white/15 text-slate-300 text-xs cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
