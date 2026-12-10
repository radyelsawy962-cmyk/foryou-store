import { useState } from 'react';
import {
  Cat,
  Crown,
  Feather,
  Flame,
  Gem,
  Gift,
  Headphones,
  Heart,
  MessageCircle,
  Mic,
  Music,
  Rocket,
  Shield,
  Star,
  Video,
} from 'lucide-react';
import { useStoreTheme } from '../context/StoreThemeContext';
import { AppFrame } from '../types/store';
import { BrandLogo } from './BrandLogo';

interface AppArtworkProps {
  imageUrl: string;
  name: string;
  className?: string;
  variant?: 'thumb' | 'tile';
  frameOverride?: AppFrame | null | undefined;
}

const PALETTE_STYLES: Record<
  string,
  {
    backdrop: string;
    frame: string;
    innerBevel: string;
    jewel: string;
    iconColor: string;
    plateText: string;
  }
> = {
  gold: {
    backdrop: 'from-[#1D162C] via-[#110E1D] to-[#1E170A]',
    frame: 'from-[#FDE047] via-[#D97706] to-[#92400E]',
    innerBevel: 'from-[#1B1528] to-[#0D0A14]',
    jewel: 'from-[#FACC15]/25 via-[#D97706]/20 to-[#7C3AED]/30 border-[#FACC15]/45',
    iconColor: 'text-[#FDE047]',
    plateText: 'text-[#FDE047]',
  },
  platinum: {
    backdrop: 'from-[#181A28] via-[#0E1019] to-[#1A1D2B]',
    frame: 'from-[#F1F5F9] via-[#94A3B8] to-[#475569]',
    innerBevel: 'from-[#171A26] to-[#0B0D14]',
    jewel: 'from-[#E2E8F0]/20 via-[#64748B]/20 to-[#6366F1]/25 border-slate-300/40',
    iconColor: 'text-slate-100',
    plateText: 'text-slate-200',
  },
  amethyst: {
    backdrop: 'from-[#22133B] via-[#120C22] to-[#1B122E]',
    frame: 'from-[#E9D5FF] via-[#9333EA] to-[#FACC15]',
    innerBevel: 'from-[#1C1232] to-[#0D0919]',
    jewel: 'from-[#A855F7]/30 via-[#7C3AED]/25 to-[#FACC15]/20 border-[#C084FC]/45',
    iconColor: 'text-[#E9D5FF]',
    plateText: 'text-[#FDE047]',
  },
  emerald: {
    backdrop: 'from-[#0E221D] via-[#0B1418] to-[#161B12]',
    frame: 'from-[#6EE7B7] via-[#059669] to-[#D97706]',
    innerBevel: 'from-[#0F1F1B] to-[#080F0E]',
    jewel: 'from-[#10B981]/30 via-[#047857]/20 to-[#FACC15]/20 border-emerald-400/45',
    iconColor: 'text-emerald-300',
    plateText: 'text-[#FDE047]',
  },
  sapphire: {
    backdrop: 'from-[#101C36] via-[#0B1020] to-[#181530]',
    frame: 'from-[#93C5FD] via-[#2563EB] to-[#FACC15]',
    innerBevel: 'from-[#101930] to-[#090D1A]',
    jewel: 'from-[#3B82F6]/30 via-[#1D4ED8]/25 to-[#8B5CF6]/25 border-sky-400/45',
    iconColor: 'text-sky-200',
    plateText: 'text-[#FDE047]',
  },
  crimson: {
    backdrop: 'from-[#2A1020] via-[#140A14] to-[#1F1216]',
    frame: 'from-[#FDA4AF] via-[#E11D48] to-[#F59E0B]',
    innerBevel: 'from-[#230F1B] to-[#10080D]',
    jewel: 'from-[#F43F5E]/30 via-[#BE123C]/25 to-[#FACC15]/20 border-rose-400/45',
    iconColor: 'text-rose-200',
    plateText: 'text-[#FDE047]',
  },
};

function renderBadgeIcon(iconKey: string, className: string) {
  switch (iconKey) {
    case 'cat':
      return <Cat className={className} />;
    case 'lion':
    case 'crown':
      return <Crown className={className} />;
    case 'mic':
      return <Mic className={className} />;
    case 'eagle':
    case 'bird':
      return <Feather className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'headphones':
      return <Headphones className={className} />;
    case 'chat':
      return <MessageCircle className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'video':
      return <Video className={className} />;
    case 'rocket':
      return <Rocket className={className} />;
    case 'gift':
      return <Gift className={className} />;
    case 'gem':
      return <Gem className={className} />;
    default:
      return <Shield className={className} />;
  }
}

export function AppArtwork({
  imageUrl,
  name,
  className = 'w-16 h-16',
  variant = 'thumb',
  frameOverride,
}: AppArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [frameFailed, setFrameFailed] = useState(false);
  const { activeAppFrame } = useStoreTheme();

  const resolvedFrame =
    frameOverride !== undefined ? frameOverride : activeAppFrame;
  const activeFrame =
    variant === 'tile' && resolvedFrame && !frameFailed ? resolvedFrame : null;

  const renderInnerCore = (compactBadgeMode = false) => {
    if (imageUrl === 'svg:tiktok') {
      return (
        <div className="w-full h-full bg-gradient-to-b from-[#13111E] to-[#08070D] flex flex-col items-center justify-center gap-1 px-1.5">
          <svg
            viewBox="0 0 64 64"
            className={compactBadgeMode ? 'w-3/5 h-3/5' : 'w-11 h-11 sm:w-14 sm:h-14'}
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id="tiktokGoldViolet"
                x1="12"
                y1="10"
                x2="52"
                y2="54"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#A78BFA" />
                <stop offset="55%" stopColor="#8B5CF6" />
                <stop offset="100%" stopColor="#FACC15" />
              </linearGradient>
            </defs>
            <path
              d="M36.5 12v23.2a8.7 8.7 0 1 1-6.2-8.3v5.7a3.2 3.2 0 1 0 1.2 2.5V12h5zm5.2 4.8a11.4 11.4 0 0 0 7.3 4.2v5.3a16.5 16.5 0 0 1-7.3-2.5v11.4a14 14 0 1 1-14-14c.9 0 1.8.1 2.6.2v5.5a8.7 8.7 0 1 0 6.2 8.3V12h5.2v4.8z"
              fill="url(#tiktokGoldViolet)"
            />
          </svg>
        </div>
      );
    }

    if (imageUrl.startsWith('badge:')) {
      const [, paletteKey = 'gold', iconKey = 'gem', ...labelParts] =
        imageUrl.split(':');
      const label = labelParts.join(':') || name;
      const palette = PALETTE_STYLES[paletteKey] ?? PALETTE_STYLES.gold;

      return (
        <div
          className={`w-full h-full bg-gradient-to-b ${palette.innerBevel} flex flex-col items-center justify-center gap-1 p-1.5`}
        >
          <div
            className={`w-1/2 aspect-square rounded-xl bg-gradient-to-br ${palette.jewel} border flex items-center justify-center shadow-inner`}
          >
            {renderBadgeIcon(iconKey, `w-3/5 h-3/5 ${palette.iconColor}`)}
          </div>
          {!compactBadgeMode && (
            <span
              dir="ltr"
              className={`block font-display text-[10px] font-extrabold uppercase tracking-wider ${palette.plateText} truncate max-w-full`}
            >
              {label}
            </span>
          )}
        </div>
      );
    }

    if (imageUrl === 'svg:default' || imgFailed) {
      return (
        <div className="w-full h-full bg-gradient-to-br from-[#1B1730] via-[#13131F] to-[#1F1A14] flex items-center justify-center">
          <Gem className="w-8 h-8 text-[#FACC15]" />
        </div>
      );
    }

    return (
      <img
        src={imageUrl}
        alt={name}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover"
      />
    );
  };

  // Framed tile presentation using uploaded luxury frame asset
  if (activeFrame) {
    const shapeClass =
      activeFrame.insetShape === 'circle' ? 'rounded-full' : 'rounded-xl sm:rounded-2xl';
    const cutoutStyle = {
      top: `${activeFrame.insetTopPct}%`,
      left: `${activeFrame.insetLeftPct}%`,
      width: `${activeFrame.insetSizePct}%`,
      height: `${activeFrame.insetSizePct}%`,
    };

    return (
      <div
        className={`${className} relative rounded-2xl bg-[#090812] border border-[#FACC15]/20 shrink-0 overflow-hidden select-none`}
        aria-label={name}
      >
        {activeFrame.isTransparentCenter ? (
          <>
            {/* Dark satin backdrop behind cutout */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,#1C1433_0%,#090812_80%)]" />
            {/* Scaled App Icon cleanly seated inside frame cutout */}
            <div
              style={cutoutStyle}
              className={`absolute z-10 ${shapeClass} overflow-hidden shadow-[0_8px_22px_rgba(0,0,0,0.85)] bg-[#0B0A13] transition-transform duration-200 group-hover:scale-[1.03]`}
            >
              {renderInnerCore(true)}
            </div>
            {/* Transparent PNG Frame Overlay on top */}
            <img
              src={activeFrame.imageUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setFrameFailed(true)}
              className="pointer-events-none absolute inset-0 z-20 w-full h-full object-cover"
            />
          </>
        ) : (
          <>
            {/* Luxury Frame Backdrop */}
            <img
              src={activeFrame.imageUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setFrameFailed(true)}
              className="pointer-events-none absolute inset-0 z-0 w-full h-full object-cover"
            />
            {/* Scaled App Icon inlaid precisely into frame window */}
            <div
              style={cutoutStyle}
              className={`absolute z-10 ${shapeClass} overflow-hidden p-[1.5px] bg-gradient-to-br from-[#FDE047]/80 via-[#F59E0B]/60 to-[#7C3AED]/70 shadow-[0_8px_24px_rgba(0,0,0,0.92)] transition-transform duration-200 group-hover:scale-[1.04]`}
            >
              <div className={`w-full h-full ${shapeClass} overflow-hidden bg-[#0A0912]`}>
                {renderInnerCore(true)}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  // Unframed fallback tile styles (clean gold/violet plaque + upgraded FY seal)
  if (imageUrl === 'svg:tiktok') {
    const isTile = variant === 'tile';
    return (
      <div
        className={`${className} relative rounded-2xl bg-gradient-to-br from-[#171229] via-[#0B0B13] to-[#1C160C] border border-purple-400/20 flex items-center justify-center shrink-0 overflow-hidden select-none`}
        aria-label={name}
      >
        {isTile && (
          <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
            <BrandLogo sizeClass="w-7 h-7 sm:w-8 sm:h-8" />
          </div>
        )}
        <div
          className={`${
            isTile ? 'w-[72%] h-[76%] p-[2px] rounded-2xl' : 'w-full h-full p-1 rounded-xl'
          } bg-gradient-to-br from-[#FDE047] via-[#8B5CF6] to-[#D97706] shadow-[0_14px_28px_-10px_rgba(0,0,0,0.85)]`}
        >
          <div className="w-full h-full rounded-[14px] overflow-hidden flex flex-col items-center justify-center bg-[#0C0A15]">
            {renderInnerCore(false)}
          </div>
        </div>
      </div>
    );
  }

  if (imageUrl.startsWith('badge:')) {
    const [, paletteKey = 'gold', iconKey = 'gem', ...labelParts] = imageUrl.split(':');
    const label = labelParts.join(':') || name;
    const palette = PALETTE_STYLES[paletteKey] ?? PALETTE_STYLES.gold;
    const isTile = variant === 'tile';

    if (!isTile) {
      return (
        <div
          className={`${className} rounded-xl bg-gradient-to-br ${palette.frame} p-[1.5px] shrink-0 overflow-hidden`}
          aria-label={name}
        >
          <div
            className={`w-full h-full rounded-[10px] bg-gradient-to-b ${palette.innerBevel} flex items-center justify-center`}
          >
            {renderBadgeIcon(iconKey, `w-6 h-6 ${palette.iconColor}`)}
          </div>
        </div>
      );
    }

    return (
      <div
        className={`${className} relative rounded-2xl bg-gradient-to-br ${palette.backdrop} border border-white/10 flex items-center justify-center p-3 sm:p-4 shrink-0 overflow-hidden select-none`}
        aria-label={name}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.08),transparent_55%)]"
        />
        <div className="absolute top-2.5 left-2.5 z-20 pointer-events-none">
          <BrandLogo sizeClass="w-7 h-7 sm:w-8 sm:h-8" />
        </div>
        <div
          className={`relative w-[78%] h-[82%] rounded-2xl bg-gradient-to-br ${palette.frame} p-[2px] shadow-[0_14px_28px_-10px_rgba(0,0,0,0.85)] transition-transform duration-200 group-hover:scale-[1.03]`}
        >
          <div
            className={`w-full h-full rounded-[14px] bg-gradient-to-b ${palette.innerBevel} px-2.5 py-3 flex flex-col items-center justify-between`}
          >
            <div
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-gradient-to-br ${palette.jewel} border flex items-center justify-center shadow-inner`}
            >
              {renderBadgeIcon(iconKey, `w-6 h-6 sm:w-7 sm:h-7 ${palette.iconColor}`)}
            </div>
            <div className="w-full border-t border-white/10 pt-1.5 text-center">
              <span
                dir="ltr"
                className={`block font-display text-[11px] sm:text-xs font-extrabold uppercase tracking-wider ${palette.plateText} truncate`}
              >
                {label}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (imageUrl === 'svg:default' || imgFailed) {
    return (
      <div
        className={`${className} relative rounded-2xl bg-gradient-to-br from-[#1B1730] via-[#13131F] to-[#1F1A14] border border-white/10 flex items-center justify-center shrink-0 overflow-hidden`}
        aria-label={name}
      >
        {variant === 'tile' && (
          <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
            <BrandLogo sizeClass="w-7 h-7 sm:w-8 sm:h-8" />
          </div>
        )}
        <Gem className="w-8 h-8 text-[#FACC15]" />
      </div>
    );
  }

  if (variant === 'tile') {
    return (
      <div
        className={`${className} relative rounded-2xl bg-gradient-to-br from-[#1C1430] via-[#0F0D1B] to-[#1D160B] border border-white/10 flex items-center justify-center p-3 sm:p-4 shrink-0 overflow-hidden select-none`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_20%,rgba(250,204,21,0.16),transparent_52%),radial-gradient(circle_at_20%_85%,rgba(139,92,246,0.22),transparent_55%)]"
        />
        <div className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 z-20 pointer-events-none drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]">
          <BrandLogo sizeClass="w-7 h-7 sm:w-8 sm:h-8" />
        </div>
        <div className="relative z-10 w-[78%] h-[78%] rounded-2xl bg-gradient-to-br from-[#FDE047] via-[#D97706] to-[#7C3AED] p-[2px] shadow-[0_16px_30px_-10px_rgba(0,0,0,0.9)] transition-transform duration-200 group-hover:scale-[1.04]">
          <div className="w-full h-full rounded-[14px] bg-gradient-to-b from-[#171225] to-[#090810] p-1 sm:p-1.5 flex items-center justify-center overflow-hidden">
            <img
              src={imageUrl}
              alt={name}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover rounded-[10px]"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${className} rounded-xl bg-gradient-to-br from-[#FDE047]/70 via-[#8B5CF6]/50 to-[#D97706]/70 p-[1.5px] overflow-hidden shrink-0 shadow-[0_6px_14px_-6px_rgba(0,0,0,0.75)]`}
    >
      <div className="w-full h-full rounded-[10px] bg-[#0B0A13] overflow-hidden">
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    </div>
  );
}
