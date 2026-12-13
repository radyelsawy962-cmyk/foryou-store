import { useEffect, useRef } from 'react';
import { BrandLogo } from './BrandLogo';

interface TextShard {
  homeX: number;
  homeY: number;
  charProgress: number;
  vx: number;
  vy: number;
  orbitAngle: number;
  orbitRadius: number;
  spin: number;
  size: number;
  color: string;
  shape: 'diamond' | 'square' | 'spark';
}

interface CharSlot {
  char: string;
  x: number;
  centerX: number;
  width: number;
  color: string;
  glowColor: string;
  activeIdx: number; // 0..10 (excluding spaces)
  entryAngle: number;
  entryDist: number;
}

const BRAND_TEXT = 'FOR YOU STORE';
const LOOP_DURATION = 8.6; // seconds per full 4-act video sequence

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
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

    let fontSize = 36;
    let textY = 90;
    let startX = 40;
    let totalW = 200;
    let charSlots: CharSlot[] = [];
    let shards: TextShard[] = [];

    const buildTextMetricsAndShards = () => {
      if (width <= 0 || height <= 0) return;

      // Responsive bold sizing that always fits comfortably inside card width
      fontSize = Math.round(Math.min(Math.max(24, width * 0.088), width < 480 ? 34 : 52));
      textY = height * 0.54;

      const fontSpec = `800 ${fontSize}px Cairo, Tajawal, system-ui, sans-serif`;
      ctx.save();
      ctx.direction = 'ltr';
      ctx.font = fontSpec;
      totalW = ctx.measureText(BRAND_TEXT).width;

      // Shrink slightly if Cairo hasn't finished loading or on very narrow screens
      const maxAllowedW = width * 0.88;
      if (totalW > maxAllowedW && totalW > 0) {
        fontSize = Math.max(20, Math.floor(fontSize * (maxAllowedW / totalW)));
        ctx.font = `800 ${fontSize}px Cairo, Tajawal, system-ui, sans-serif`;
        totalW = ctx.measureText(BRAND_TEXT).width;
      }

      startX = width * 0.5 - totalW * 0.5;

      // Build individual character slots for Act 3 letter-by-letter assembly
      const slots: CharSlot[] = [];
      let activeCount = 0;
      for (let i = 0; i < BRAND_TEXT.length; i++) {
        const ch = BRAND_TEXT[i];
        const prefixW = ctx.measureText(BRAND_TEXT.slice(0, i)).width;
        const charW = ctx.measureText(ch).width;
        const x = startX + prefixW;

        let color = '#FFFFFF';
        let glowColor = 'rgba(255, 255, 255, 0.7)';
        if (i >= 4 && i <= 6) {
          color = '#C4B5FD';
          glowColor = 'rgba(167, 139, 250, 0.85)';
        } else if (i >= 8) {
          color = '#FACC15';
          glowColor = 'rgba(250, 204, 21, 0.9)';
        }

        if (ch !== ' ') {
          const idx = activeCount++;
          slots.push({
            char: ch,
            x,
            centerX: x + charW * 0.5,
            width: charW,
            color,
            glowColor,
            activeIdx: idx,
            entryAngle: ((idx * 137.5) % 360) * (Math.PI / 180),
            entryDist: Math.min(width * 0.34, 150) + (idx % 3) * 28,
          });
        }
      }
      charSlots = slots;
      ctx.restore();

      // Sample actual rendered pixels of "FOR YOU STORE" offscreen to generate shatter shards
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.floor(width));
      off.height = Math.max(1, Math.floor(height));
      const octx = off.getContext('2d');
      if (!octx) return;

      octx.direction = 'ltr';
      octx.font = `800 ${fontSize}px Cairo, Tajawal, system-ui, sans-serif`;
      octx.textAlign = 'left';
      octx.textBaseline = 'middle';

      for (const slot of charSlots) {
        octx.fillStyle = slot.color;
        octx.fillText(slot.char, slot.x, textY);
      }

      const img = octx.getImageData(0, 0, off.width, off.height).data;
      const step = width < 480 ? 3 : 4;
      const newShards: TextShard[] = [];
      const cx = width * 0.5;

      const minX = Math.max(0, Math.floor(startX - 8));
      const maxX = Math.min(off.width - 1, Math.ceil(startX + totalW + 8));
      const minY = Math.max(0, Math.floor(textY - fontSize * 0.75));
      const maxY = Math.min(off.height - 1, Math.ceil(textY + fontSize * 0.75));

      let seed = 1;
      for (let py = minY; py <= maxY; py += step) {
        for (let px = minX; px <= maxX; px += step) {
          const offset = (py * off.width + px) * 4;
          if (img[offset + 3] > 110) {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            const rand1 = (seed & 0xffff) / 0xffff;
            const rand2 = ((seed >>> 16) & 0xffff) / 0xffff;

            const dx = px - cx;
            const dy = py - textY;
            const baseAngle = Math.atan2(dy, dx);
            const burstAngle = baseAngle + (rand1 - 0.5) * 1.4;
            const speed = 55 + rand2 * 135;

            const r = img[offset];
            const g = img[offset + 1];
            const b = img[offset + 2];
            const shardColor =
              seed % 9 === 0
                ? '#22D3EE'
                : `rgb(${r},${g},${b})`;

            newShards.push({
              homeX: px,
              homeY: py,
              charProgress: totalW > 0 ? clamp01((px - startX) / totalW) : 0,
              vx: Math.cos(burstAngle) * speed,
              vy: Math.sin(burstAngle) * speed * 0.78 - (rand1 - 0.35) * 35,
              orbitAngle: burstAngle,
              orbitRadius: 24 + rand2 * Math.min(width * 0.36, 175),
              spin: (rand1 - 0.5) * 10,
              size: (width < 480 ? 2.1 : 2.6) + rand2 * 2.1,
              color: shardColor,
              shape: seed % 3 === 0 ? 'diamond' : seed % 3 === 1 ? 'square' : 'spark',
            });
          }
        }
      }

      // Cap shards safely for guaranteed 60fps on low-end mobile GPUs
      if (newShards.length > 520) {
        const stride = Math.ceil(newShards.length / 520);
        shards = newShards.filter((_, idx) => idx % stride === 0);
      } else {
        shards = newShards;
      }
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildTextMetricsAndShards();
    };

    const drawBackdropAndEqualizer = (elapsedSec: number, energyBoost: number) => {
      const cx = width * 0.5;
      const cy = height * 0.5;

      // Studio radial backdrop
      const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(width, height) * 0.8);
      bg.addColorStop(0, energyBoost > 0.35 ? '#2D165E' : '#1E113F');
      bg.addColorStop(0.55, '#0D091B');
      bg.addColorStop(1, '#05050A');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Rotating volumetric arena rays
      const rayCount = 8;
      const rayLen = Math.max(width, height) * 0.85;
      ctx.save();
      ctx.translate(cx, height * 0.34);
      for (let i = 0; i < rayCount; i++) {
        const theta = elapsedSec * 0.5 + (i / rayCount) * Math.PI * 2;
        const spread = 0.08 + energyBoost * 0.04;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(theta - spread) * rayLen, Math.sin(theta - spread) * rayLen);
        ctx.lineTo(Math.cos(theta + spread) * rayLen, Math.sin(theta + spread) * rayLen);
        ctx.closePath();

        const rGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, rayLen * 0.65);
        rGrad.addColorStop(
          0,
          i % 2 === 0
            ? `rgba(250, 204, 21, ${(0.1 + energyBoost * 0.14).toFixed(3)})`
            : `rgba(139, 92, 246, ${(0.14 + energyBoost * 0.14).toFixed(3)})`
        );
        rGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rGrad;
        ctx.fill();
      }
      ctx.restore();

      // Bottom symmetrical audio equalizer bars
      const halfBars = width < 480 ? 14 : 22;
      const span = width * 0.92;
      const step = span / (halfBars * 2);
      const bw = Math.max(2, step * 0.5);
      for (let i = 0; i < halfBars; i++) {
        const wave =
          0.35 +
          0.35 * Math.sin(elapsedSec * 7.5 + i * 0.5) +
          0.3 * Math.cos(elapsedSec * 11.2 - i * 0.7);
        const level = clamp01(wave * 0.65 + energyBoost * 0.5);
        const bh = level * height * 0.18;
        const alpha = 0.18 + level * 0.32;
        ctx.fillStyle =
          i % 3 === 0
            ? `rgba(250, 204, 21, ${alpha.toFixed(3)})`
            : i % 3 === 1
              ? `rgba(167, 139, 250, ${alpha.toFixed(3)})`
              : `rgba(34, 211, 238, ${(alpha * 0.85).toFixed(3)})`;
        const offX = (i + 0.5) * step;
        ctx.fillRect(cx + offX - bw / 2, height - bh, bw, bh);
        ctx.fillRect(cx - offX - bw / 2, height - bh, bw, bh);
      }
    };

    const drawWordmarkSolid = (
      scale: number,
      alpha: number,
      sliceProgress: number,
      sheenPos: number | null
    ) => {
      if (alpha <= 0.01) return;
      const cx = width * 0.5;

      ctx.save();
      ctx.direction = 'ltr';
      ctx.font = `800 ${fontSize}px Cairo, Tajawal, system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = alpha;

      ctx.translate(cx, textY);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -textY);

      for (const slot of charSlots) {
        const charNorm = totalW > 0 ? (slot.centerX - startX) / totalW : 0;
        if (sliceProgress >= 0 && charNorm <= sliceProgress) {
          continue; // Already shattered into particles!
        }

        ctx.shadowColor = slot.glowColor;
        ctx.shadowBlur = 14;
        ctx.fillStyle = slot.color;
        ctx.fillText(slot.char, slot.x, textY);

        // Moving white-gold sheen reflection on letters
        if (sheenPos !== null) {
          const dist = Math.abs(charNorm - sheenPos);
          if (dist < 0.14) {
            const boost = (1 - dist / 0.14) * 0.85;
            ctx.save();
            ctx.globalAlpha = alpha * boost;
            ctx.fillStyle = '#FFFFFF';
            ctx.shadowColor = '#FFFFFF';
            ctx.shadowBlur = 18;
            ctx.fillText(slot.char, slot.x, textY);
            ctx.restore();
          }
        }
      }

      ctx.restore();
    };

    const drawShockwave = (centerX: number, centerY: number, progress: number, color: string) => {
      if (progress <= 0 || progress >= 1) return;
      const radius = 10 + easeOutCubic(progress) * Math.min(width * 0.45, 220);
      const alpha = (1 - progress) * 0.65;
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.strokeStyle = color.replace('ALPHA', alpha.toFixed(3));
      ctx.lineWidth = 1.8 * (1 - progress) + 0.6;
      ctx.stroke();
    };

    const drawFrame = (now: number) => {
      if (width <= 0 || height <= 0) return;

      const elapsedSec = prefersReduced ? 7.2 : (now - startTime) / 1000;
      const t = prefersReduced ? 7.2 : elapsedSec % LOOP_DURATION;
      const cx = width * 0.5;

      // Beat kick at ~128 BPM
      const beatPhase = (elapsedSec * 2.133) % 1;
      const beatKick = prefersReduced ? 0.25 : Math.pow(Math.max(0, 1 - beatPhase), 3.2);

      // Compute scene energy boost (stronger during entrance, shatter, and final lockup)
      let stagePulse = beatKick * 0.7;
      if (t >= 1.85 && t <= 2.55) stagePulse = 1.0;
      if (t >= 6.0 && t <= 6.5) stagePulse = 0.95;

      drawBackdropAndEqualizer(elapsedSec, stagePulse);

      // ================================================================
      // ACT 1 (0.0s - 1.9s): GRAND ENTRANCE OF "FOR YOU STORE"
      // ================================================================
      if (t < 1.9) {
        const enterProg = clamp01(t / 0.55);
        const scale = 1.55 - 0.55 * easeOutBack(enterProg);
        const alpha = easeOutCubic(clamp01(t / 0.28));
        const sheenPos = t > 0.5 ? -0.2 + ((t - 0.5) / 1.15) * 1.4 : null;

        drawWordmarkSolid(scale, alpha, -1, sheenPos);

        // Impact shockwave when title lands
        if (t >= 0.25 && t < 1.15) {
          drawShockwave(cx, textY, (t - 0.25) / 0.9, 'rgba(250, 204, 21, ALPHA)');
        }

        // Laser sweep underline on entrance hold
        if (t > 0.45) {
          const lineProg = easeOutCubic((t - 0.45) / 0.55);
          const halfLen = (totalW * 0.54) * lineProg;
          const lineGrad = ctx.createLinearGradient(cx - halfLen, textY, cx + halfLen, textY);
          lineGrad.addColorStop(0, 'rgba(250,204,21,0)');
          lineGrad.addColorStop(0.5, 'rgba(250,204,21,0.9)');
          lineGrad.addColorStop(1, 'rgba(167,139,250,0)');
          ctx.fillStyle = lineGrad;
          ctx.fillRect(cx - halfLen, textY + fontSize * 0.52, halfLen * 2, 2);
        }
      }

      // ================================================================
      // ACT 2 (1.9s - 3.75s): SHATTER & SWIRLING PARTICLE VORTEX
      // ================================================================
      else if (t < 3.75) {
        const shatterT = t - 1.9;
        // Fracture slice sweeps left-to-right in 0.55s
        const sliceProgress = clamp01(shatterT / 0.55);

        // Draw un-shattered remaining letters while slice wave passes across
        if (sliceProgress < 1) {
          drawWordmarkSolid(1, 1, sliceProgress, null);

          // Bright laser fracture cutter line
          const cutX = startX + totalW * sliceProgress;
          const cutGrad = ctx.createLinearGradient(cutX, textY - fontSize, cutX, textY + fontSize);
          cutGrad.addColorStop(0, 'rgba(255,255,255,0)');
          cutGrad.addColorStop(0.5, 'rgba(255,255,255,0.95)');
          cutGrad.addColorStop(1, 'rgba(250,204,21,0)');
          ctx.fillStyle = cutGrad;
          ctx.fillRect(cutX - 1.5, textY - fontSize * 0.72, 3, fontSize * 1.44);
        }

        // Shockwave at start of shatter
        if (shatterT < 0.85) {
          drawShockwave(cx, textY, shatterT / 0.85, 'rgba(196, 181, 253, ALPHA)');
        }

        // Render exploding & swirling pixel shards
        for (const s of shards) {
          const localAge = shatterT - s.charProgress * 0.55;
          if (localAge <= 0) continue;

          // First 0.65s: radial explosion; then swirl smoothly into gathering arc
          const explodeFactor = easeOutCubic(clamp01(localAge / 0.75));
          const swirlFactor = easeInOutQuad(clamp01((localAge - 0.55) / 1.1));
          const spinTheta = s.orbitAngle + swirlFactor * 2.8;

          const exX = s.homeX + s.vx * explodeFactor * 0.85;
          const exY = s.homeY + s.vy * explodeFactor * 0.85;
          const swX = cx + Math.cos(spinTheta) * s.orbitRadius * (1 - swirlFactor * 0.25);
          const swY = textY + Math.sin(spinTheta) * (s.orbitRadius * 0.42);

          const px = exX * (1 - swirlFactor) + swX * swirlFactor;
          const py = exY * (1 - swirlFactor) + swY * swirlFactor;

          const fadeOut = t > 3.45 ? 1 - clamp01((t - 3.45) / 0.3) * 0.35 : 1;
          ctx.save();
          ctx.globalAlpha = fadeOut * 0.92;
          ctx.translate(px, py);
          ctx.rotate(localAge * s.spin);
          ctx.fillStyle = s.color;
          if (s.shape === 'diamond') {
            ctx.rotate(Math.PI / 4);
          }
          ctx.fillRect(-s.size * 0.5, -s.size * 0.5, s.size, s.size);
          ctx.restore();
        }
      }

      // ================================================================
      // ACT 3 (3.75s - 6.35s): LETTER-BY-LETTER REASSEMBLY
      // ================================================================
      else if (t < 6.35) {
        const seqT = t - 3.75; // 2.6s total
        const perLetterStagger = 0.165;
        const letterFlyDur = 0.38;

        // Lingering vortex shards smoothly feed into the assembling letters
        const convergeProg = clamp01(seqT / 1.9);
        if (convergeProg < 1) {
          for (let i = 0; i < shards.length; i += 2) {
            const s = shards[i];
            const theta = s.orbitAngle + 2.8 + seqT * 2.4;
            const swX = cx + Math.cos(theta) * s.orbitRadius * (1 - convergeProg * 0.65);
            const swY = textY + Math.sin(theta) * (s.orbitRadius * 0.38);
            const px = swX * (1 - convergeProg) + s.homeX * convergeProg;
            const py = swY * (1 - convergeProg) + s.homeY * convergeProg;

            ctx.save();
            ctx.globalAlpha = (1 - convergeProg) * 0.75;
            ctx.fillStyle = s.color;
            ctx.fillRect(px - s.size * 0.4, py - s.size * 0.4, s.size * 0.8, s.size * 0.8);
            ctx.restore();
          }
        }

        // Draw each letter slamming into position one by one!
        ctx.save();
        ctx.direction = 'ltr';
        ctx.font = `800 ${fontSize}px Cairo, Tajawal, system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        for (const slot of charSlots) {
          const appearStart = slot.activeIdx * perLetterStagger;
          const rawP = (seqT - appearStart) / letterFlyDur;
          if (rawP <= 0) continue;

          const p = clamp01(rawP);
          const remain = 1 - easeOutBack(p);

          const curX = slot.x + Math.cos(slot.entryAngle) * slot.entryDist * remain;
          const curY = textY + Math.sin(slot.entryAngle) * (slot.entryDist * 0.5) * remain;
          const letterScale = 1 + Math.max(-0.08, 0.62 * remain);
          const rot = remain * ((slot.activeIdx % 2 === 0 ? 1 : -1) * 0.5);

          ctx.save();
          ctx.globalAlpha = clamp01(p * 1.4);
          ctx.translate(curX + slot.width * 0.5, curY);
          ctx.rotate(rot);
          ctx.scale(letterScale, letterScale);
          ctx.translate(-(curX + slot.width * 0.5), -curY);

          ctx.shadowColor = slot.glowColor;
          ctx.shadowBlur = p < 1 ? 22 : 12;
          ctx.fillStyle = slot.color;
          ctx.fillText(slot.char, curX, curY);
          ctx.restore();

          // Micro impact flash & spark ring right when each letter locks in!
          const impactAge = seqT - (appearStart + letterFlyDur * 0.82);
          if (impactAge > 0 && impactAge < 0.42) {
            const impProg = impactAge / 0.42;
            const ringR = 4 + impProg * 22;
            ctx.beginPath();
            ctx.arc(slot.centerX, textY, ringR, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(254, 249, 195, ${((1 - impProg) * 0.75).toFixed(3)})`;
            ctx.lineWidth = 1.5 * (1 - impProg);
            ctx.stroke();
          }
        }
        ctx.restore();

        // Final full shockwave when last letter ('E') locks in!
        if (seqT > 2.05) {
          drawShockwave(cx, textY, (seqT - 2.05) / 0.55, 'rgba(250, 204, 21, ALPHA)');
        }
      }

      // ================================================================
      // ACT 4 (6.35s - 8.6s): FULL HERO LOCKUP & SHEEN SHOWCASE
      // ================================================================
      else {
        const showT = t - 6.35; // 2.25s
        const pulseScale = prefersReduced ? 1 : 1 + beatKick * 0.032;
        const sheenPos = prefersReduced ? null : -0.2 + clamp01(showT / 1.45) * 1.4;
        const fadeOutEnd = t > 8.25 ? 1 - easeInOutQuad((t - 8.25) / 0.35) * 0.35 : 1;

        drawWordmarkSolid(pulseScale, fadeOutEnd, -1, sheenPos);

        // Twin glowing underline beam under FOR YOU STORE
        const lineW = totalW * 1.06;
        const lineGrad = ctx.createLinearGradient(cx - lineW / 2, textY, cx + lineW / 2, textY);
        lineGrad.addColorStop(0, 'rgba(167, 139, 250, 0)');
        lineGrad.addColorStop(0.5, `rgba(250, 204, 21, ${(0.85 * fadeOutEnd).toFixed(3)})`);
        lineGrad.addColorStop(1, 'rgba(167, 139, 250, 0)');
        ctx.fillStyle = lineGrad;
        ctx.fillRect(cx - lineW / 2, textY + fontSize * 0.52, lineW, 2.2);

        if (!prefersReduced && showT < 0.7) {
          drawShockwave(cx, textY, showT / 0.7, 'rgba(255, 255, 255, ALPHA)');
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    resize();
    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(() => {
        buildTextMetricsAndShards();
      });
    }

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
      aria-label="فيديو مقدمة FOR YOU STORE"
      ref={containerRef}
      className="relative w-full h-[156px] sm:h-[202px] lg:h-[228px] rounded-2xl sm:rounded-3xl overflow-hidden border border-[#FACC15]/40 bg-[#06060C] shadow-[0_22px_55px_-16px_rgba(139,92,246,0.62)] select-none"
    >
      {/* Semantic Heading for Accessibility */}
      <h1 className="sr-only">FOR YOU STORE — متجر الشحن الفوري الأكثر أماناً</h1>

      {/* 60fps Interactive Shatter & Letter-by-Letter Kinetic Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Subtle Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_48%,rgba(5,5,10,0.78)_100%)]"
      />

      {/* Luxury Gold Corner Framing Brackets */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 w-3.5 h-3.5 sm:w-4 sm:h-4 border-t-2 border-r-2 border-[#FACC15]/60 rounded-tr-sm"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 left-2.5 sm:top-3.5 sm:left-3.5 w-3.5 h-3.5 sm:w-4 sm:h-4 border-t-2 border-l-2 border-[#FACC15]/60 rounded-tl-sm"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 right-2.5 sm:bottom-3.5 sm:right-3.5 w-3.5 h-3.5 sm:w-4 sm:h-4 border-b-2 border-r-2 border-[#FACC15]/60 rounded-br-sm"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 left-2.5 sm:bottom-3.5 sm:left-3.5 w-3.5 h-3.5 sm:w-4 sm:h-4 border-b-2 border-l-2 border-[#FACC15]/60 rounded-bl-sm"
      />

      {/* Top-Center Royal FY Crown Crest */}
      <div className="pointer-events-none relative z-10 h-full w-full flex flex-col items-center justify-between py-2.5 sm:py-3.5 px-4">
        <div className="relative flex items-center justify-center">
          <span
            aria-hidden="true"
            className="cinema-orbit-ring absolute -inset-1.5 rounded-xl border border-[#FACC15]/55"
          />
          <span
            aria-hidden="true"
            className="cinema-core-glow absolute -inset-2 rounded-xl bg-[#FACC15]/25 blur-md"
          />
          <BrandLogo sizeClass="relative w-12 h-12 sm:w-16 sm:h-16" />
        </div>

        {/* Bottom Arabic Subtitle */}
        <p className="text-[11px] sm:text-sm font-semibold text-purple-100/95 tracking-wide text-center drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
          متجر الشحن الفوري الأكثر أماناً · شحن برقم المعرف فقط
        </p>
      </div>
    </section>
  );
}
