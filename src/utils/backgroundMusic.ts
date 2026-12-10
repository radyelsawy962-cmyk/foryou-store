import { MusicMode, MusicPreset } from '../types/store';

export interface MusicConfigSnapshot {
  musicMode: MusicMode;
  musicPreset: MusicPreset;
  musicUrl: string | null;
  hasCustomMusicFile: boolean;
  musicVolume: number;
  updatedAt?: string;
}

export interface MusicUiState {
  isPlaying: boolean;
  isMuted: boolean;
  isEnabled: boolean;
}

type Listener = (state: MusicUiState) => void;

const STORAGE_KEY = 'foryou_bg_music_muted';

const PRESET_CHORDS: Record<
  MusicPreset,
  {
    tempoMs: number;
    waves: { pad: OscillatorType; lead: OscillatorType };
    filterHz: number;
    chords: { pad: number[]; melody: number[] }[];
  }
> = {
  warm_piano: {
    tempoMs: 260,
    waves: { pad: 'sine', lead: 'triangle' },
    filterHz: 1150,
    chords: [
      { pad: [261.63, 329.63, 392.0, 493.88], melody: [523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 493.88, 659.25] },
      { pad: [174.61, 220.0, 261.63, 329.63], melody: [440.0, 523.25, 659.25, 523.25, 587.33, 440.0, 392.0, 523.25] },
      { pad: [220.0, 261.63, 329.63, 392.0], melody: [523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25] },
      { pad: [196.0, 246.94, 293.66, 392.0], melody: [493.88, 587.33, 783.99, 659.25, 587.33, 493.88, 440.0, 587.33] },
    ],
  },
  luxury_lounge: {
    tempoMs: 280,
    waves: { pad: 'sine', lead: 'sine' },
    filterHz: 950,
    chords: [
      { pad: [220.0, 261.63, 329.63, 392.0], melody: [440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0, 523.25] },
      { pad: [196.0, 246.94, 293.66, 349.23], melody: [392.0, 493.88, 587.33, 523.25, 493.88, 392.0, 440.0, 493.88] },
      { pad: [174.61, 220.0, 261.63, 329.63], melody: [349.23, 440.0, 523.25, 659.25, 523.25, 440.0, 392.0, 440.0] },
      { pad: [164.81, 196.0, 246.94, 293.66], melody: [329.63, 392.0, 493.88, 587.33, 493.88, 392.0, 349.23, 392.0] },
    ],
  },
  gentle_harp: {
    tempoMs: 210,
    waves: { pad: 'sine', lead: 'sine' },
    filterHz: 1500,
    chords: [
      { pad: [261.63, 329.63, 392.0], melody: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 523.25, 659.25] },
      { pad: [293.66, 349.23, 440.0], melody: [587.33, 698.46, 880.0, 1174.66, 880.0, 698.46, 587.33, 698.46] },
      { pad: [220.0, 261.63, 329.63], melody: [440.0, 523.25, 659.25, 880.0, 659.25, 523.25, 440.0, 523.25] },
      { pad: [196.0, 246.94, 293.66], melody: [392.0, 493.88, 587.33, 783.99, 587.33, 493.88, 392.0, 493.88] },
    ],
  },
};

export async function readAudioFileAsDataUrl(file: File): Promise<{
  dataUrl: string;
  fileName: string;
}> {
  const allowed = [
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/ogg',
    'audio/webm',
    'audio/mp4',
    'audio/aac',
    'audio/x-m4a',
  ];
  if (!allowed.includes(file.type)) {
    throw new Error('صيغة الملف غير مدعومة. يرجى اختيار ملف MP3 أو WAV أو OGG أو M4A.');
  }
  if (file.size > 5.8 * 1024 * 1024) {
    throw new Error('حجم الملف الصوتي يجب ألا يتجاوز 5.8 ميجابايت.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('تعذر قراءة الملف الصوتي.'));
      }
    };
    reader.onerror = () => reject(new Error('حدث خطأ أثناء قراءة الملف.'));
    reader.readAsDataURL(file);
  });

  return { dataUrl, fileName: file.name };
}

class StoreMusicController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private timerId: number | null = null;
  private step = 0;
  private nextNoteTime = 0;

  private audioEl: HTMLAudioElement | null = null;
  private activeAudioSrc = '';

  private config: MusicConfigSnapshot = {
    musicMode: 'preset',
    musicPreset: 'warm_piano',
    musicUrl: null,
    hasCustomMusicFile: false,
    musicVolume: 35,
  };

  private isMuted = false;
  private isPlaying = false;
  private listeners = new Set<Listener>();
  private gestureBound = false;
  private initialized = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.isMuted = window.localStorage.getItem(STORAGE_KEY) === '1';
      } catch {
        this.isMuted = false;
      }
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private getSnapshot(): MusicUiState {
    return {
      isPlaying: this.isPlaying,
      isMuted: this.isMuted,
      isEnabled: this.config.musicMode !== 'none',
    };
  }

  private emit() {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      fn(snap);
    }
  }

  private getNormalizedVolume(): number {
    return Math.min(1, Math.max(0, (this.config.musicVolume ?? 35) / 100));
  }

  private resolveExternalSrc(): string | null {
    if (this.config.musicMode === 'custom_file' && this.config.hasCustomMusicFile) {
      const cacheBust = encodeURIComponent(this.config.updatedAt || '1');
      return `/api/storefront/music?v=${cacheBust}`;
    }
    if (this.config.musicMode === 'custom_url' && this.config.musicUrl) {
      return this.config.musicUrl;
    }
    return null;
  }

  private ensureWebAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 18;
      compressor.ratio.value = 3;

      const master = ctx.createGain();
      master.gain.value = 0.0001;

      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.34;
      const fb = ctx.createGain();
      fb.gain.value = 0.25;
      const dFilter = ctx.createBiquadFilter();
      dFilter.type = 'lowpass';
      dFilter.frequency.value = 1100;

      delay.connect(dFilter);
      dFilter.connect(fb);
      fb.connect(delay);
      dFilter.connect(master);

      master.connect(compressor);
      compressor.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.delayNode = delay;
    }

    return this.ctx;
  }

  private schedulePresetStep(stepIndex: number, time: number) {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;

    const preset = PRESET_CHORDS[this.config.musicPreset] || PRESET_CHORDS.warm_piano;
    const barIndex = Math.floor(stepIndex / 8) % preset.chords.length;
    const stepInBar = stepIndex % 8;
    const chord = preset.chords[barIndex];

    // Gentle warm electric-piano/pad chord on beat 1 of each bar
    if (stepInBar === 0) {
      const barSec = (preset.tempoMs / 1000) * 8;
      for (const freq of chord.pad) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = preset.waves.pad;
        osc.frequency.setValueAtTime(freq, time);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(preset.filterHz, time);

        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.linearRampToValueAtTime(0.06, time + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + barSec * 0.95);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);

        osc.start(time);
        osc.stop(time + barSec);
      }
    }

    // Soft melodic chime/piano note
    const note = chord.melody[stepInBar % chord.melody.length];
    if (note && (stepInBar % 2 === 0 || stepInBar === 5)) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = preset.waves.lead;
      osc.frequency.setValueAtTime(note, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(preset.filterHz * 1.4, time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.085, time + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.72);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      if (this.delayNode) {
        gain.connect(this.delayNode);
      }

      osc.start(time);
      osc.stop(time + 0.75);
    }
  }

  private stopWebAudio() {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.2);
      if (this.ctx.state === 'running') {
        window.setTimeout(() => {
          if ((this.isMuted || this.config.musicMode !== 'preset') && this.ctx?.state === 'running') {
            void this.ctx.suspend();
          }
        }, 230);
      }
    }
  }

  private stopAudioElement() {
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  private startWebAudioScheduler() {
    if (this.timerId !== null || !this.ctx) return;
    const preset = PRESET_CHORDS[this.config.musicPreset] || PRESET_CHORDS.warm_piano;
    const stepSec = preset.tempoMs / 1000;
    this.nextNoteTime = this.ctx.currentTime + 0.04;

    this.timerId = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.isMuted || this.config.musicMode !== 'preset') {
        return;
      }
      const activePreset = PRESET_CHORDS[this.config.musicPreset] || PRESET_CHORDS.warm_piano;
      const currentStepSec = activePreset.tempoMs / 1000;
      while (this.nextNoteTime < this.ctx.currentTime + 0.2) {
        this.schedulePresetStep(this.step, this.nextNoteTime);
        this.nextNoteTime += currentStepSec || stepSec;
        this.step = (this.step + 1) % 32;
      }
    }, 60);
  }

  private bindAutoStartOnFirstGesture() {
    if (this.gestureBound || typeof window === 'undefined') return;
    this.gestureBound = true;

    const unlock = () => {
      if (!this.isMuted && this.config.musicMode !== 'none') {
        void this.play();
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
      this.gestureBound = false;
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
  }

  initAutoPlay() {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        if (this.isPlaying) {
          this.stopWebAudio();
          this.stopAudioElement();
          this.isPlaying = false;
          this.emit();
        }
      } else if (!this.isMuted && this.config.musicMode !== 'none') {
        void this.play();
      }
    });

    if (!this.isMuted && this.config.musicMode !== 'none') {
      void this.play();
    }
  }

  applySettings(next: MusicConfigSnapshot) {
    const prevMode = this.config.musicMode;
    const prevPreset = this.config.musicPreset;
    const prevSrc = this.resolveExternalSrc();

    this.config = { ...next };
    const newSrc = this.resolveExternalSrc();
    const vol = this.getNormalizedVolume();

    if (this.config.musicMode === 'none') {
      this.stopWebAudio();
      this.stopAudioElement();
      this.isPlaying = false;
      this.emit();
      return;
    }

    // Update live volume immediately
    if (this.audioEl) {
      this.audioEl.volume = vol;
    }
    if (this.ctx && this.masterGain && this.config.musicMode === 'preset' && this.isPlaying) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, vol * 0.85), now + 0.15);
    }

    const sourceChanged =
      prevMode !== this.config.musicMode ||
      prevPreset !== this.config.musicPreset ||
      prevSrc !== newSrc;

    if (sourceChanged && !this.isMuted) {
      if (this.config.musicMode === 'preset') {
        this.stopAudioElement();
        this.step = 0;
      } else {
        this.stopWebAudio();
      }
      void this.play();
    } else {
      this.emit();
    }
  }

  async play() {
    if (this.config.musicMode === 'none') {
      this.stopWebAudio();
      this.stopAudioElement();
      this.isPlaying = false;
      this.emit();
      return;
    }

    this.isMuted = false;
    try {
      window.localStorage.setItem(STORAGE_KEY, '0');
    } catch {
      // ignore storage errors
    }

    const vol = this.getNormalizedVolume();
    const externalSrc = this.resolveExternalSrc();

    if (externalSrc) {
      this.stopWebAudio();
      if (!this.audioEl) {
        this.audioEl = new Audio();
        this.audioEl.loop = true;
      }
      if (this.activeAudioSrc !== externalSrc) {
        this.audioEl.src = externalSrc;
        this.activeAudioSrc = externalSrc;
      }
      this.audioEl.volume = vol;

      try {
        await this.audioEl.play();
        this.isPlaying = true;
        this.emit();
      } catch {
        this.isPlaying = false;
        this.bindAutoStartOnFirstGesture();
        this.emit();
      }
      return;
    }

    // Preset Web Audio mode
    this.stopAudioElement();
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      // Blocked until interaction
    }

    if (ctx.state === 'running') {
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, vol * 0.85), now + 0.55);
      this.isPlaying = true;
      this.startWebAudioScheduler();
      this.emit();
    } else {
      this.isPlaying = false;
      this.bindAutoStartOnFirstGesture();
      this.emit();
    }
  }

  pause() {
    this.isMuted = true;
    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
    this.stopWebAudio();
    this.stopAudioElement();
    this.isPlaying = false;
    this.emit();
  }

  toggle() {
    if (this.config.musicMode === 'none') return;
    if (this.isPlaying && !this.isMuted) {
      this.pause();
    } else {
      void this.play();
    }
  }
}

export const ambientMusic = new StoreMusicController();
