import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { profile } = useAuth();

  return (
    <footer className="border-t border-purple-400/12 bg-[#06060B]/90 mt-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-400">
        <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-right">
          <BrandLogo sizeClass="w-10 h-10 sm:w-12 sm:h-12" />
          <span className="font-display font-extrabold text-white text-lg sm:text-xl">
            FOR <span className="text-[#A78BFA]">YOU</span>{' '}
            <span className="text-[#FACC15]">STORE</span>
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-white/20">
            ·
          </span>
          <span>شحن فوري وآمن لكوينز وجواهر البث المباشر</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-5 text-xs sm:text-sm">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            الرئيسية
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/track')}
            className="hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            تتبع الطلب
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/account')}
            className="hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            حسابي
          </button>
          {profile?.role === 'admin' && !profile?.isBanned && (
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="text-[#FACC15] hover:text-[#FDE047] transition-colors whitespace-nowrap cursor-pointer"
            >
              لوحة الإدارة
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
