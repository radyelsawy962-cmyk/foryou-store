import { useId } from 'react';

interface BrandLogoProps {
  sizeClass?: string;
  roundedFull?: boolean;
}

export function BrandLogo({
  sizeClass = 'w-12 h-12',
  roundedFull = false,
}: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const goldId = `fyGold_${uid}`;
  const goldDeepId = `fyGoldDeep_${uid}`;
  const bgId = `fyBg_${uid}`;
  const rubyId = `fyRuby_${uid}`;
  const cyanId = `fyCyan_${uid}`;
  const emeraldId = `fyEmerald_${uid}`;

  return (
    <div
      className={`${sizeClass} shimmer-surface ${
        roundedFull ? 'rounded-full' : 'rounded-xl'
      } border border-[#FACC15]/70 bg-gradient-to-br from-[#2B1554] via-[#140C2A] to-[#080611] overflow-hidden shrink-0 flex items-center justify-center shadow-[0_0_24px_rgba(250,204,21,0.34)] select-none`}
      aria-label="شعار FY — FOR YOU STORE"
    >
      <svg
        viewBox="0 0 128 128"
        className="w-full h-full"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldId} x1="16" y1="12" x2="112" y2="116" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="35%" stopColor="#FACC15" />
            <stop offset="75%" stopColor="#EAB308" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={goldDeepId} x1="20" y1="20" x2="108" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#78350F" />
          </linearGradient>
          <radialGradient id={bgId} cx="50%" cy="38%" r="68%">
            <stop offset="0%" stopColor="#4C1D95" />
            <stop offset="52%" stopColor="#1B1038" />
            <stop offset="100%" stopColor="#090712" />
          </radialGradient>
          <linearGradient id={rubyId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FDA4AF" />
            <stop offset="45%" stopColor="#F43F5E" />
            <stop offset="100%" stopColor="#9F1239" />
          </linearGradient>
          <linearGradient id={cyanId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#A5F3FC" />
            <stop offset="50%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#0E7490" />
          </linearGradient>
          <linearGradient id={emeraldId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#A7F3D0" />
            <stop offset="50%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#047857" />
          </linearGradient>
        </defs>

        {/* Backdrop Crest */}
        <rect
          x="4"
          y="4"
          width="120"
          height="120"
          rx={roundedFull ? '60' : '28'}
          fill={`url(#${bgId})`}
        />

        {/* Inner Luxury Double Frame */}
        <rect
          x="9"
          y="9"
          width="110"
          height="110"
          rx={roundedFull ? '55' : '24'}
          stroke={`url(#${goldId})`}
          strokeWidth="2.5"
          strokeOpacity="0.82"
        />
        <rect
          x="14"
          y="14"
          width="100"
          height="100"
          rx={roundedFull ? '50' : '20'}
          stroke="#A78BFA"
          strokeWidth="1"
          strokeOpacity="0.32"
        />

        {/* Subtle Ambient Sparkles */}
        <circle cx="24" cy="30" r="2.2" fill="#FEF08A" opacity="0.85" />
        <circle cx="104" cy="30" r="2.2" fill="#38BDF8" opacity="0.85" />
        <circle cx="64" cy="14" r="1.8" fill="#FFFFFF" opacity="0.9" />

        {/* Royal Jeweled Crown Halo */}
        <path
          d="M36 37L43 22L55 30L64 17L73 30L85 22L92 37L88 43H40L36 37Z"
          fill={`url(#${goldId})`}
          stroke="#78350F"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Crown Jewels */}
        <circle cx="64" cy="31" r="3.4" fill={`url(#${rubyId})`} stroke="#FEF08A" strokeWidth="0.9" />
        <circle cx="48" cy="33" r="2.5" fill={`url(#${cyanId})`} />
        <circle cx="80" cy="33" r="2.5" fill={`url(#${emeraldId})`} />

        {/* Gold Coins Stack - Bottom Left */}
        <g>
          <ellipse cx="26" cy="103" rx="10.5" ry="4.8" fill={`url(#${goldDeepId})`} stroke="#FDE047" strokeWidth="1.2" />
          <ellipse cx="26" cy="98.5" rx="10.5" ry="4.8" fill={`url(#${goldId})`} stroke="#FEF9C3" strokeWidth="1.1" />
          <ellipse cx="29" cy="94" rx="9" ry="4.1" fill={`url(#${goldId})`} stroke="#FEF9C3" strokeWidth="1.1" />
        </g>

        {/* Gold Coins Stack - Bottom Right */}
        <g>
          <ellipse cx="102" cy="103" rx="10.5" ry="4.8" fill={`url(#${goldDeepId})`} stroke="#FDE047" strokeWidth="1.2" />
          <ellipse cx="102" cy="98.5" rx="10.5" ry="4.8" fill={`url(#${goldId})`} stroke="#FEF9C3" strokeWidth="1.1" />
          <ellipse cx="99" cy="94" rx="9" ry="4.1" fill={`url(#${goldId})`} stroke="#FEF9C3" strokeWidth="1.1" />
        </g>

        {/* Faceted Gems Flanking Side */}
        <polygon points="18,64 24,57 30,64 24,71" fill={`url(#${cyanId})`} stroke="#E0F2FE" strokeWidth="1" />
        <polygon points="98,64 104,57 110,64 104,71" fill={`url(#${rubyId})`} stroke="#FFE4E6" strokeWidth="1" />

        {/* Bottom Center Diamond Gem */}
        <polygon points="64,99 72,106 64,114 56,106" fill={`url(#${cyanId})`} stroke="#FEF08A" strokeWidth="1.3" />

        {/* 3D Shadow Layer for Bold FY Monogram */}
        <g transform="translate(2.2, 2.5)" opacity="0.65">
          <path d="M33 49H60V58H43V67H56V75H43V93H33V49Z" fill="#451A03" />
          <path d="M64 49H74.5L80.5 66L86.5 49H97L85.5 76V93H75.5V76L64 49Z" fill="#451A03" />
        </g>

        {/* Metallic Gold FY Monogram */}
        <path
          d="M33 49H60V58H43V67H56V75H43V93H33V49Z"
          fill={`url(#${goldId})`}
          stroke="#FEF9C3"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <path
          d="M64 49H74.5L80.5 66L86.5 49H97L85.5 76V93H75.5V76L64 49Z"
          fill={`url(#${goldId})`}
          stroke="#FEF9C3"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
