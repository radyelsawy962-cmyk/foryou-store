import { ArrowRight, ExternalLink, Layers, Sparkles } from 'lucide-react';
import { CustomSection, CustomSectionItem } from '../types/store';

interface CustomSectionViewProps {
  section: CustomSection | null;
  onBack: () => void;
  onSelectApp: (slug: string) => void;
  onNavigate: (path: string) => void;
}

export function CustomSectionView({
  section,
  onBack,
  onSelectApp,
  onNavigate,
}: CustomSectionViewProps) {
  if (!section) {
    return (
      <main className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-12 pb-24 flex-1 text-center space-y-4">
        <p className="text-sm text-slate-300">لم يتم العثور على القسم المطلوب أو تم إخفاؤه.</p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#7C3AED] text-white text-xs font-bold cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة للرئيسية</span>
        </button>
      </main>
    );
  }

  const handleItemClick = (item: CustomSectionItem) => {
    if (item.targetType === 'app' && item.targetValue) {
      onSelectApp(item.targetValue);
    } else if (item.targetType === 'wallet') {
      onNavigate('/wallet');
    } else if (item.targetType === 'contact') {
      onNavigate('/contact');
    } else if (item.targetType === 'url' && item.targetValue?.startsWith('https://')) {
      window.open(item.targetValue, '_blank', 'noopener,noreferrer');
    } else {
      onNavigate('/apps');
    }
  };

  return (
    <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-10 flex-1 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-xs sm:text-sm font-semibold text-white cursor-pointer"
        >
          <ArrowRight className="w-4 h-4 text-[#FACC15]" />
          <span>العودة للرئيسية</span>
        </button>
      </div>

      {/* Section Hero Banner */}
      <div className="relative rounded-3xl overflow-hidden border border-purple-400/25 bg-[#120F22] min-h-[140px] sm:min-h-[180px] flex items-end p-5 sm:p-7">
        <img
          src={section.imageUrl}
          alt={section.titleAr}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07070D] via-[#07070D]/65 to-transparent" />
        <div className="relative z-10 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FACC15]">
            <Layers className="w-4 h-4" />
            <span>قسم مخصص</span>
          </div>
          <h1 className="font-display text-xl sm:text-3xl font-extrabold text-white">
            {section.titleAr}
          </h1>
          {section.subtitleAr && (
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              {section.subtitleAr}
            </p>
          )}
        </div>
      </div>

      {/* Section Items Grid */}
      {section.items.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#111221] p-10 text-center space-y-2">
          <Sparkles className="w-8 h-8 text-[#FACC15] mx-auto opacity-75" />
          <p className="text-sm font-bold text-white">لا توجد عناصر مضافة داخل هذا القسم حالياً</p>
          <p className="text-xs text-slate-400">يمكن للإدارة إضافة عناصر وعروض من لوحة التحكم.</p>
        </div>
      ) : (
        <div className="white-sheen-grid grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {section.items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleItemClick(item)}
              className="white-sheen-card group flex flex-col rounded-2xl overflow-hidden border border-purple-400/25 hover:border-[#FACC15]/75 bg-[#120F22] shadow-lg transition-all hover:-translate-y-0.5 text-right cursor-pointer"
            >
              <div className="relative w-full aspect-square overflow-hidden bg-[#0A0912]">
                <img
                  src={item.imageUrl}
                  alt={item.titleAr}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.06]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#07070D]/90 via-transparent to-transparent" />
                {item.badgeText && (
                  <span className="absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#7C3AED] text-white shadow">
                    {item.badgeText}
                  </span>
                )}
                {item.priceText && (
                  <span
                    dir="ltr"
                    className="absolute bottom-2 left-2 font-mono-tabular text-xs font-extrabold px-2 py-0.5 rounded-lg bg-black/75 border border-[#FACC15]/40 text-[#FACC15]"
                  >
                    {item.priceText}
                  </span>
                )}
              </div>
              <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-display font-bold text-xs sm:text-sm text-white group-hover:text-[#FACC15] transition-colors truncate">
                    {item.titleAr}
                  </h3>
                  {item.subtitleAr && (
                    <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                      {item.subtitleAr}
                    </p>
                  )}
                </div>
                {item.targetType === 'url' && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300 pt-1">
                    <ExternalLink className="w-3 h-3" />
                    <span>فتح الرابط</span>
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
