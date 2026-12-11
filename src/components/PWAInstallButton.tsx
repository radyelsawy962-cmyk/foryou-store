import { CheckCircle2, Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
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
    isInstalled,
    promptInstall,
    markManualInstalled,
  } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) return null;
  if (!alwaysShowWhenNotInstalled && !canInstall) return null;

  const handleClick = async () => {
    if (hasNativePrompt) {
      await promptInstall();
      return;
    }
    setShowGuideModal(true);
  };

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
        {label ? (
          <span>{label}</span>
        ) : (
          <>
            <span className="hidden sm:inline">تثبيت التطبيق</span>
            <span className="sm:hidden">تثبيت التطبيق</span>
          </>
        )}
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
                  {isIOS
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

            {isIOS ? (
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
                  <span>اضغط «إضافة» ليعمل المتجر كتطبيق مستقل على هاتفك.</span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-[#CBD5E1] leading-relaxed">
                <li className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    تأكد أنك تفتح المتجر من متصفح <strong className="text-white">Google Chrome</strong>.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    اضغط على قائمة النقاط الثلاث{' '}
                    <MoreVertical className="inline w-4 h-4 text-[#FACC15]" /> بالأعلى، ثم اختر{' '}
                    <strong className="text-[#FACC15]">«تثبيت التطبيق»</strong> أو{' '}
                    <strong className="text-[#FACC15]">«إضافة إلى الشاشة الرئيسية»</strong>.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>سيُثبت المتجر فوراً بأيقونته الخاصة على شاشة موبايلك بدون حاجة لملف خارجي.</span>
                </li>
              </ol>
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
                <span>تم التثبيت — إخفاء الزر</span>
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
