import { Download, Share, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { canInstall, hasNativePrompt, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (!canInstall) return null;

  const handleClick = async () => {
    if (hasNativePrompt) {
      await promptInstall();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="تثبيت التطبيق على الهاتف"
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#FACC15]/45 bg-gradient-to-l from-[#FACC15]/16 to-[#8B5CF6]/18 text-[#FEF08A] hover:border-[#FACC15]/80 hover:bg-[#FACC15]/22 transition cursor-pointer shrink-0 ${
          compact ? 'h-9 px-2.5 text-[11px] font-bold' : 'h-9 px-3 text-xs font-bold'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0 text-[#FACC15]" />
        <span className="hidden sm:inline">تثبيت التطبيق</span>
        <span className="sm:hidden">تثبيت</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#FACC15]/35 bg-[#121220] p-5 text-right shadow-2xl modal-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#FACC15]" />
                <h3 className="font-bold text-white text-base">
                  تثبيت FOR YOU STORE على iPhone
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2.5 text-sm text-[#CBD5E1] leading-relaxed">
              <li className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  اضغط على زر المشاركة{' '}
                  <Share className="inline w-4 h-4 text-[#FACC15] mx-0.5" /> في شريط متصفح Safari بالأسفل.
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/25 text-[#C4B5FD] text-xs font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <span>اضغط «إضافة» ليعمل المتجر كتطبيق مستقل على هاتفك.</span>
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
