import React, { useState } from 'react';
import { Crown } from 'lucide-react';
import type { ImperialFrameStyle } from '../types/store';

export const IMPERIAL_FRAME_STYLES: Record<
  ImperialFrameStyle,
  {
    labelAr: string;
    outerGradient: string;
    innerRing: string;
    glowShadow: string;
    crownColor: string;
    badgeClasses: string;
    svgStrokeStart: string;
    svgStrokeEnd: string;
  }
> = {
  imperial_gold: {
    labelAr: 'الإمبراطوري الذهبي',
    outerGradient: 'from-[#FFF0A8] via-[#FACC15] to-[#B45309]',
    innerRing: 'ring-[#FACC15]/70',
    glowShadow: 'shadow-[0_0_28px_-4px_rgba(250,204,21,0.75)]',
    crownColor: 'text-[#FACC15]',
    badgeClasses: 'bg-gradient-to-l from-amber-500/25 to-yellow-500/20 border-[#FACC15]/55 text-[#FDE68A]',
    svgStrokeStart: '#FEF08A',
    svgStrokeEnd: '#D97706',
  },
  royal_amethyst: {
    labelAr: 'الأميري البنفسجي والذهب',
    outerGradient: 'from-[#E9D5FF] via-[#A855F7] to-[#FACC15]',
    innerRing: 'ring-purple-300/70',
    glowShadow: 'shadow-[0_0_28px_-4px_rgba(168,85,247,0.75)]',
    crownColor: 'text-[#E9D5FF]',
    badgeClasses: 'bg-gradient-to-l from-purple-500/30 to-fuchsia-500/20 border-purple-300/50 text-purple-100',
    svgStrokeStart: '#FACC15',
    svgStrokeEnd: '#9333EA',
  },
  emerald_crown: {
    labelAr: 'الزمردي الملكي',
    outerGradient: 'from-[#A7F3D0] via-[#10B981] to-[#FACC15]',
    innerRing: 'ring-emerald-300/70',
    glowShadow: 'shadow-[0_0_28px_-4px_rgba(16,185,129,0.75)]',
    crownColor: 'text-emerald-300',
    badgeClasses: 'bg-gradient-to-l from-emerald-500/25 to-teal-500/20 border-emerald-400/50 text-emerald-100',
    svgStrokeStart: '#6EE7B7',
    svgStrokeEnd: '#EAB308',
  },
  crimson_ruby: {
    labelAr: 'الروبي القرمزي الملكي',
    outerGradient: 'from-[#FECDD3] via-[#F43F5E] to-[#FACC15]',
    innerRing: 'ring-rose-300/70',
    glowShadow: 'shadow-[0_0_28px_-4px_rgba(244,63,94,0.75)]',
    crownColor: 'text-rose-300',
    badgeClasses: 'bg-gradient-to-l from-rose-500/25 to-amber-500/20 border-rose-400/50 text-rose-100',
    svgStrokeStart: '#FDA4AF',
    svgStrokeEnd: '#F59E0B',
  },
};

export function ImperialCircularAvatar({
  imageUrl,
  name,
  frameStyle = 'imperial_gold',
  size = 'md',
}: {
  imageUrl?: string | null;
  name: string;
  frameStyle?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const styleKey = (
    Object.prototype.hasOwnProperty.call(IMPERIAL_FRAME_STYLES, frameStyle)
      ? frameStyle
      : 'imperial_gold'
  ) as ImperialFrameStyle;
  const meta = IMPERIAL_FRAME_STYLES[styleKey];

  const dims =
    size === 'sm'
      ? { box: 'w-16 h-16', crownWrap: '-top-2.5', crownIcon: 'w-4 h-4', text: 'text-base' }
      : size === 'lg'
        ? { box: 'w-24 h-24 sm:w-28 sm:h-28', crownWrap: '-top-3.5', crownIcon: 'w-6 h-6', text: 'text-2xl' }
        : { box: 'w-20 h-20 sm:w-24 sm:h-24', crownWrap: '-top-3', crownIcon: 'w-5 h-5', text: 'text-xl' };

  const cleanName = (name || 'VIP').trim();
  const initials = cleanName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase() || 'VIP';

  const gradId = `imp-ring-${styleKey}-${size}`;

  return (
    <div className={`relative inline-flex items-center justify-center ${dims.box} shrink-0 select-none`}>
      {/* Imperial Crown Crest */}
      <div
        aria-hidden="true"
        className={`absolute ${dims.crownWrap} left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.5 rounded-full bg-[#090812] border border-[#FACC15]/60 shadow-[0_0_12px_rgba(250,204,21,0.65)]`}
      >
        <Crown className={`${dims.crownIcon} ${meta.crownColor} fill-current`} />
      </div>

      {/* Ornate Imperial Circular SVG Halo */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="pointer-events-none absolute -inset-2 w-[calc(100%+16px)] h-[calc(100%+16px)] z-10"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={meta.svgStrokeStart} />
            <stop offset="50%" stopColor="#FACC15" />
            <stop offset="100%" stopColor={meta.svgStrokeEnd} />
          </linearGradient>
        </defs>
        <circle
          cx="60"
          cy="60"
          r="56"
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="2.2"
          strokeDasharray="6 4"
          opacity="0.85"
        />
        <circle
          cx="60"
          cy="60"
          r="51"
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="1.4"
          opacity="0.65"
        />
        {/* Four royal cardinal gems around the circle */}
        <circle cx="60" cy="4" r="2.8" fill="#FEF08A" />
        <circle cx="116" cy="60" r="2.8" fill="#FACC15" />
        <circle cx="60" cy="116" r="2.8" fill="#FEF08A" />
        <circle cx="4" cy="60" r="2.8" fill="#FACC15" />
      </svg>

      {/* Circular Metallic Bezel + Avatar Image */}
      <div
        className={`relative w-full h-full rounded-full p-[3px] bg-gradient-to-br ${meta.outerGradient} ${meta.glowShadow}`}
      >
        <div className="w-full h-full rounded-full overflow-hidden bg-[#0D0B18] border-2 border-[#07070D] flex items-center justify-center">
          {imageUrl && !imgFailed ? (
            <img
              src={imageUrl}
              alt={cleanName}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#231445] via-[#131024] to-[#0A0914] flex items-center justify-center">
              <span className={`font-display font-extrabold text-[#FACC15] ${dims.text}`}>
                {initials}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
