import { useEffect, useRef } from 'react';
import { BrandLogo } from './BrandLogo';

interface DustParticle {
  x: number;
  y: number;
  size: number;
  speedX: number;
  speedY: number;
  phase: number;
  hue: 'gold' | 'violet' | 'white';
}

export function BrandIntroCinema() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    const startTime = performance.now();

    const particles: DustParticle[] = Array.from({ length: 34 }, (_, idx) => ({
      x: ((idx * 97) % 100) / 100,
      y: ((idx * 53) % 100) / 100,
      size: 1.1 + (idx % 4) * 0.65,
      speedX: (idx % 2 === 0 ? 1 : -1) * (0.012 + (idx % 5) * 0.004),
      speedY: -(0.015 + (idx % 6) * 0.005),
      phase: idx * 0.7,
      hue: idx % 3 === 0 ? 'gold' : idx % 3 === 1 ? 'violet' : 'white',
    }));

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (now: number) => {
      if (width <= 0 || height <= 0) return;

      const elapsedSec = prefersReduced ? 1.8 : (now - startTime) / 1000;
      const cycle = (elapsedSec % 6) / 6; // 6-second continuous cinema loop
      const cx = width * 0.5;
      const cy = height * 0.5;

      // 1. Deep obsidian studio base
      const baseGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.max(width, height) * 0.75);
      baseGrad.addColorStop(0, '#1D123B');
      baseGrad.addColorStop(0.55, '#0D0A1A');
      baseGrad.addColorStop(1, '#05050A');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Sweeping volumetric violet & gold light ribbons
      const beamX1 = width * (0.15 + 0.7 * (0.5 + 0.5 * Math.sin(elapsedSec * 0.65)));
      const beamGrad1 = ctx.createRadialGradient(beamX1, cy * 0.85, 4, beamX1, cy * 0.85, width * 0.38);
      beamGrad1.addColorStop(0, 'rgba(139, 92, 246, 0.28)');
      beamGrad1.addColorStop(0.5, 'rgba(124, 58, 237, 0.08)');
      beamGrad1.addColorStop(1, 'rgba(124, 58, 237, 0)');
      ctx.fillStyle = beamGrad1;
      ctx.fillRect(0, 0, width, height);

      const beamX2 = width * (0.85 - 0.7 * (0.5 + 0.5 * Math.cos(elapsedSec * 0.55)));
      const beamGrad2 = ctx.createRadialGradient(beamX2, cy * 1.05, 4, beamX2, cy * 1.05, width * 0.34);
      beamGrad2.addColorStop(0, 'rgba(250, 204, 21, 0.2)');
      beamGrad2.addColorStop(0.55, 'rgba(234, 179, 8, 0.06)');
      beamGrad2.addColorStop(1, 'rgba(234, 179, 8, 0)');
      ctx.fillStyle = beamGrad2;
      ctx.fillRect(0, 0, width, height);

      // 3. Expanding concentric golden cinema halo waves
      for (let ring = 0; ring < 3; ring++) {
        const ringProgress = (cycle + ring * 0.333) % 1;
        const radius = 26 + ringProgress * Math.min(width * 0.45, 240);
        const alpha = (1 - ringProgress) * 0.32;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle =
          ring % 2 === 0
            ? `rgba(250, 204, 21, ${alpha.toFixed(3)})`
            : `rgba(167, 139, 250, ${(alpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // 4. Horizontal anamorphic cinema lens streak sweeping across center
      const flareAlpha = 0.25 + 0.2 * Math.sin(cycle * Math.PI * 2);
      const streakGrad = ctx.createLinearGradient(0, cy, width, cy);
      streakGrad.addColorStop(0, 'rgba(250, 204, 21, 0)');
      streakGrad.addColorStop(0.32, `rgba(167, 139, 250, ${(flareAlpha * 0.45).toFixed(3)})`);
      streakGrad.addColorStop(0.5, `rgba(254, 240, 138, ${flareAlpha.toFixed(3)})`);
      streakGrad.addColorStop(0.68, `rgba(167, 139, 250, ${(flareAlpha * 0.45).toFixed(3)})`);
      streakGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = streakGrad;
      ctx.fillRect(0, cy - 1, width, 2);

      // 5. Drifting golden & violet stardust motes
      for (const p of particles) {
        const px = ((p.x + elapsedSec * p.speedX) % 1 + 1) % 1;
        const py = ((p.y + elapsedSec * p.speedY) % 1 + 1) % 1;
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsedSec * 2.2 + p.phase));

        const xPos = px * width;
        const yPos = py * height;

        ctx.save();
        ctx.translate(xPos, yPos);
        ctx.rotate(Math.PI / 4);
        if (p.hue === 'gold') {
          ctx.fillStyle = `rgba(250, 204, 21, ${(0.75 * twinkle).toFixed(3)})`;
        } else if (p.hue === 'violet') {
          ctx.fillStyle = `rgba(196, 181, 253, ${(0.65 * twinkle).toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(255, 255, 255, ${(0.55 * twinkle).toFixed(3)})`;
        }
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      }

      // 6. Diagonal cinema light sweep pulse
      const sweepPos = -0.3 + cycle * 1.6;
      const sweepX = sweepPos * width;
      const sweepGrad = ctx.createLinearGradient(sweepX - 90, 0, sweepX + 90, height);
      sweepGrad.addColorStop(0, 'rgba(255,255,255,0)');
      sweepGrad.addColorStop(0.5, 'rgba(250, 204, 21, 0.11)');
      sweepGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sweepGrad;
      ctx.fillRect(0, 0, width, height);

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    resize();
    const ro = new ResizeObserver(() => resize());
    ro.observe(container);
    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      ro.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section
      aria-label="مقدمة FOR YOU STORE"
      ref={containerRef}
      className="relative w-full h-[136px] sm:h-[178px] lg:h-[204px] rounded-2xl sm:rounded-3xl overflow-hidden border border-[#FACC15]/30 bg-[#06060C] shadow-[0_20px_50px_-18px_rgba(139,92,246,0.58)] select-none"
    >
      {/* Live 60fps Canvas Motion-Graphics Backdrop */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Subtle Cinema Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(5,5,10,0.72)_100%)]"
      />

      {/* Thin Luxury Corner Framing Brackets */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 w-3.5 h-3.5 sm:w-4 sm:h-4 border-t border-r border-[#FACC15]/45 rounded-tr-sm"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 left-2.5 sm:top-3.5 sm:left-3.5 w-3.5 h-3.5 sm:w-4 sm:h-4 border-t border-l border-[#FACC15]/45 rounded-tl-sm"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 right-2.5 sm:bottom-3.5 sm:right-3.5 w-3.5 h-3.5 sm:w-4 sm:h-4 border-b border-r border-[#FACC15]/45 rounded-br-sm"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 left-2.5 sm:bottom-3.5 sm:left-3.5 w-3.5 h-3.5 sm:w-4 sm:h-4 border-b border-l border-[#FACC15]/45 rounded-bl-sm"
      />

      {/* Animated Centerpiece: Crest Logo + Wordmark */}
      <div className="relative z-10 h-full w-full px-4 sm:px-8 flex flex-col items-center justify-center gap-2 sm:gap-3">
        <div className="cinema-stage-lockup flex items-center justify-center gap-3 sm:gap-5">
          {/* Emblem with orbital golden halo */}
          <div className="relative flex items-center justify-center shrink-0">
            <span
              aria-hidden="true"
              className="cinema-orbit-ring absolute -inset-1.5 sm:-inset-2 rounded-2xl border border-[#FACC15]/45 pointer-events-none"
            />
            <span
              aria-hidden="true"
              className="cinema-core-glow absolute -inset-2 sm:-inset-3 rounded-2xl bg-[#FACC15]/20 blur-md pointer-events-none"
            />
            <BrandLogo sizeClass="relative w-12 h-12 sm:w-16 sm:h-16 lg:w-[72px] lg:h-[72px]" />
          </div>

          {/* Animated Metallic Title + Laser Underline */}
          <div className="flex flex-col items-start">
            <h1
              dir="ltr"
              className="cinema-title-reveal font-display font-extrabold text-2xl min-[380px]:text-[26px] sm:text-4xl lg:text-5xl tracking-tight text-white leading-none whitespace-nowrap drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]"
            >
              FOR <span className="text-[#C4B5FD]">YOU</span>{' '}
              <span className="text-[#FACC15]">STORE</span>
            </h1>
            <div className="relative w-full h-[2px] mt-1.5 sm:mt-2 rounded-full bg-white/10 overflow-hidden">
              <span
                aria-hidden="true"
                className="cinema-underline-sweep absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-[#FACC15] to-[#A78BFA]"
              />
            </div>
          </div>
        </div>

        <p className="cinema-subtitle-fade text-[11px] sm:text-sm font-medium text-purple-100/90 tracking-wide text-center">
          متجر الشحن الفوري الأكثر أماناً · شحن برقم المعرف فقط
        </p>
      </div>
    </section>
  );
}
