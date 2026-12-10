import { Home, PackageSearch, User, Wallet } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface BottomDockProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onQuickTopUp: () => void;
}

export function BottomDock({
  currentPath,
  onNavigate,
  onQuickTopUp,
}: BottomDockProps) {
  return (
    <nav
      aria-label="شريط التنقل السفلي"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 px-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] pointer-events-none"
    >
      <div className="pointer-events-auto relative mx-auto max-w-md rounded-2xl bg-[#110F1E]/95 backdrop-blur-xl border border-purple-400/25 shadow-[0_-8px_30px_rgba(0,0,0,0.65)] px-2 py-1.5 grid grid-cols-5 items-center">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
            currentPath === '/' ? 'text-[#FACC15]' : 'text-slate-400'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>الرئيسية</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('/wallet')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
            currentPath === '/wallet' ? 'text-[#FACC15]' : 'text-slate-400'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>المحفظة</span>
        </button>

        {/* Center Glowing Floating Action with FY Emblem */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onQuickTopUp}
            aria-label="شحن تطبيقات"
            className="shimmer-btn -mt-6 w-14 h-14 rounded-full bg-gradient-to-tr from-[#7C3AED] via-[#8B5CF6] to-[#FACC15] p-0.5 border-2 border-[#07070D] flex items-center justify-center shadow-[0_0_26px_rgba(139,92,246,0.75)] cursor-pointer"
          >
            <BrandLogo sizeClass="w-full h-full" roundedFull />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/track')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
            currentPath === '/track' ? 'text-[#FACC15]' : 'text-slate-400'
          }`}
        >
          <PackageSearch className="w-4 h-4" />
          <span>الطلبات</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('/account')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
            currentPath === '/account' || currentPath === '/admin'
              ? 'text-[#FACC15]'
              : 'text-slate-400'
          }`}
        >
          <User className="w-4 h-4" />
          <span>حسابي</span>
        </button>
      </div>
    </nav>
  );
}
