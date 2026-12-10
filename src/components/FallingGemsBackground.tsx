import React from 'react';

interface FallingGemsBackgroundProps {
  enabled?: boolean;
}

interface GemParticle {
  id: number;
  kind: 'coin' | 'gem_purple' | 'gem_cyan';
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  rotDeg: number;
  opacity: number;
}

const PARTICLES: GemParticle[] = [
  { id: 1, kind: 'gem_purple', leftPct: 6, sizePx: 14, durationSec: 13, delaySec: -2, driftPx: 20, rotDeg: 220, opacity: 0.2 },
  { id: 2, kind: 'coin', leftPct: 12, sizePx: 15, durationSec: 16, delaySec: -9, driftPx: -18, rotDeg: 320, opacity: 0.22 },
  { id: 3, kind: 'gem_cyan', leftPct: 19, sizePx: 13, durationSec: 14, delaySec: -5, driftPx: 15, rotDeg: 180, opacity: 0.18 },
  { id: 4, kind: 'coin', leftPct: 26, sizePx: 16, durationSec: 17, delaySec: -12, driftPx: -24, rotDeg: 290, opacity: 0.2 },
  { id: 5, kind: 'gem_purple', leftPct: 33, sizePx: 12, durationSec: 12, delaySec: -3, driftPx: 16, rotDeg: 250, opacity: 0.18 },
  { id: 6, kind: 'gem_cyan', leftPct: 40, sizePx: 15, durationSec: 18, delaySec: -14, driftPx: -14, rotDeg: 200, opacity: 0.17 },
  { id: 7, kind: 'coin', leftPct: 48, sizePx: 14, durationSec: 15, delaySec: -7, driftPx: 22, rotDeg: 340, opacity: 0.21 },
  { id: 8, kind: 'gem_purple', leftPct: 55, sizePx: 16, durationSec: 19, delaySec: -11, driftPx: -20, rotDeg: 260, opacity: 0.18 },
  { id: 9, kind: 'coin', leftPct: 62, sizePx: 13, durationSec: 13, delaySec: -4, driftPx: 14, rotDeg: 300, opacity: 0.2 },
  { id: 10, kind: 'gem_cyan', leftPct: 69, sizePx: 14, durationSec: 16, delaySec: -10, driftPx: -18, rotDeg: 210, opacity: 0.17 },
  { id: 11, kind: 'gem_purple', leftPct: 76, sizePx: 15, durationSec: 14, delaySec: -6, driftPx: 24, rotDeg: 240, opacity: 0.19 },
  { id: 12, kind: 'coin', leftPct: 83, sizePx: 16, durationSec: 17, delaySec: -13, driftPx: -16, rotDeg: 310, opacity: 0.22 },
  { id: 13, kind: 'gem_cyan', leftPct: 90, sizePx: 13, durationSec: 15, delaySec: -8, driftPx: 12, rotDeg: 190, opacity: 0.18 },
  { id: 14, kind: 'coin', leftPct: 95, sizePx: 14, durationSec: 18, delaySec: -1, driftPx: -22, rotDeg: 280, opacity: 0.2 },
  { id: 15, kind: 'gem_purple', leftPct: 23, sizePx: 12, durationSec: 20, delaySec: -16, driftPx: 18, rotDeg: 220, opacity: 0.15 },
  { id: 16, kind: 'coin', leftPct: 72, sizePx: 12, durationSec: 21, delaySec: -15, driftPx: -14, rotDeg: 260, opacity: 0.16 },
];

export function FallingGemsBackground({ enabled = true }: FallingGemsBackgroundProps) {
  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden select-none"
    >
      {PARTICLES.map((p) => (
        <div
          key={p.id}
          className="falling-gem-item"
          style={
            {
              left: `${p.leftPct}%`,
              width: `${p.sizePx}px`,
              height: `${p.sizePx}px`,
              animationDuration: `${p.durationSec}s`,
              animationDelay: `${p.delaySec}s`,
              '--gem-drift': `${p.driftPx}px`,
              '--gem-rot': `${p.rotDeg}deg`,
              '--gem-opacity': String(p.opacity),
            } as React.CSSProperties
          }
        >
          {p.kind === 'coin' ? (
            <svg viewBox="0 0 24 24" className="w-full h-full drop-shadow-[0_0_6px_rgba(250,204,21,0.35)]">
              <circle cx="12" cy="12" r="10" fill="#FACC15" fillOpacity="0.85" />
              <circle cx="12" cy="12" r="7.2" fill="none" stroke="#FEF08A" strokeWidth="1.4" />
              <path
                d="M12 7.5v9M9.5 10.2c0-1 1.1-1.7 2.5-1.7s2.5.7 2.5 1.7c0 1.4-2.5 1.6-2.5 2.8 0 1 1.1 1.7 2.5 1.7"
                stroke="#713F12"
                strokeWidth="1.5"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
          ) : p.kind === 'gem_purple' ? (
            <svg viewBox="0 0 24 24" className="w-full h-full drop-shadow-[0_0_6px_rgba(167,139,250,0.4)]">
              <polygon
                points="6,3 18,3 22,9 12,21 2,9"
                fill="#A78BFA"
                fillOpacity="0.85"
              />
              <polygon points="6,3 18,3 15,9 9,9" fill="#DDD6FE" fillOpacity="0.7" />
              <polygon points="9,9 15,9 12,21" fill="#7C3AED" fillOpacity="0.7" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="w-full h-full drop-shadow-[0_0_6px_rgba(103,232,249,0.4)]">
              <polygon
                points="6,3 18,3 22,9 12,21 2,9"
                fill="#67E8F9"
                fillOpacity="0.82"
              />
              <polygon points="6,3 18,3 15,9 9,9" fill="#ECFEFF" fillOpacity="0.72" />
              <polygon points="9,9 15,9 12,21" fill="#0891B2" fillOpacity="0.65" />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}
