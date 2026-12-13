import shieldLogoImg from '../assets/images/foryou_logo_shield_1797127371060.jpg';

interface BrandLogoProps {
  sizeClass?: string;
  roundedFull?: boolean;
}

export function BrandLogo({
  sizeClass = 'w-12 h-12',
  roundedFull = false,
}: BrandLogoProps) {
  return (
    <div
      className={`${sizeClass} shimmer-surface ${
        roundedFull ? 'rounded-full' : 'rounded-xl'
      } border border-[#FACC15]/75 bg-[#090714] overflow-hidden shrink-0 flex items-center justify-center shadow-[0_0_24px_rgba(250,204,21,0.38)] select-none`}
      aria-label="شعار FY — FOR YOU STORE"
    >
      <img
        src={shieldLogoImg}
        alt="FOR YOU STORE"
        draggable={false}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover scale-[1.08] pointer-events-none"
      />
    </div>
  );
}
