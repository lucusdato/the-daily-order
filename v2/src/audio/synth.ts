/**
 * Hybrid Web Audio engine for The Daily Order v2:
 * - Seamless 16-bar dual-stem Flavour A orchestral loops (calm <-> clash)
 * - Full 44.1 kHz spatialized multi-variation battlefield SFX pool
 * - Subtle procedural biome weather ambience (dust / rain / sun)
 * - Clean synthesized UI order feedback + graceful synth fallbacks
 */

import { ClashMusicSequencer } from './clashScore.ts';

export interface AudioSquadLike {
  side: 'player' | 'enemy';
  x: number;
  y: number;
  aliveCount: number;
  exited: boolean;
  engaged: boolean;
  def: { archetype: string };
}

export interface AudioSimStateLike {
  paused: boolean;
  started?: boolean;
  doubleGold?: boolean;
  outcome: unknown;
  battle: { id: string; weather?: 'dust' | 'rain' | 'sun' };
  squads: AudioSquadLike[];
  projectiles: Array<{ x: number; y: number }>;
}

export interface AudioCameraLike {
  viewW: number;
  worldToScreen(wx: number, wy: number, wz?: number): { x: number; y: number };
}

const AUDIO_MANIFEST = [
  'music-calm',
  'music-clash',
  'stinger-victory',
  'stinger-defeat',
  'stinger-beat',
  'sfx-arrow-1',
  'sfx-arrow-2',
  'sfx-arrow-3',
  'sfx-arrow-volley',
  'sfx-sling-1',
  'sfx-sling-2',
  'sfx-clash-1',
  'sfx-clash-2',
  'sfx-clash-3',
  'sfx-clash-4',
  'sfx-stakes',
  'sfx-charge',
  'sfx-start-horn',
  'sfx-rally',
  'sfx-rout-enemy',
  'sfx-rout-player',
] as const;

type AudioKey = (typeof AUDIO_MANIFEST)[number];

interface PlayOptions {
  volume?: number;
  pitchMin?: number;
  pitchMax?: number;
  pan?: number;
  bus?: 'sfx' | 'music';
}

function clampPan(v: number): number {
  return Math.max(-0.72, Math.min(0.72, v));
}

function createSilentWavBlobUrl(): string | null {
  try {
    const sampleRate = 8000;
    const numSamples = 800; // 0.1s of 16-bit mono silence
    const dataBytes = numSamples * 2;
    const buf = new ArrayBuffer(44 + dataBytes);
    const v = new DataView(buf);
    const writeStr = (offset: number, s: string) => {
      for (let i = 0; i < s.length; i++) v.setUint8(offset + i, s.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    v.setUint32(4, 36 + dataBytes, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); // PCM
    v.setUint16(22, 1, true); // mono
    v.setUint32(24, sampleRate, true);
    v.setUint32(28, sampleRate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    writeStr(36, 'data');
    v.setUint32(40, dataBytes, true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  } catch {
    return null;
  }
}

function decodeAudioSafe(ctx: AudioContext, raw: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const ok = (buf: AudioBuffer) => {
      if (!settled) {
        settled = true;
        resolve(buf);
      }
    };
    const err = (e: unknown) => {
      if (!settled) {
        settled = true;
        reject(e);
      }
    };
    try {
      const maybePromise = ctx.decodeAudioData(raw, ok, err);
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(ok, err);
      }
    } catch (e) {
      err(e);
    }
  });
}

export class BattleAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private calmStemGain: GainNode | null = null;
  private clashStemGain: GainNode | null = null;

  private rawCache = new Map<AudioKey, ArrayBuffer>();
  private decodedCache = new Map<AudioKey, AudioBuffer>();
  private decodingInFlight = new Set<AudioKey>();
  private preloadStarted = false;

  // iOS / Mobile Safari hardware silent-switch & unlock helpers
  private silentAudioEl: HTMLAudioElement | null = null;
  private silentWavUrl: string | null = null;
  private iosSessionPrimed = false;
  private pendingCues: Array<{ fn: () => void; ts: number }> = [];

  private wantMusic = false;
  private musicActive = false;
  private clashScore = new ClashMusicSequencer();

  private ambFilter: BiquadFilterNode | null = null;
  private ambStarted = false;
  private currentWeather: 'dust' | 'rain' | 'sun' = 'dust';
  private weatherScale = 0.65;

  private combatIntensity = 0;
  private meleePan = 0;
  private rangedPan = 0;
  private commanderPan = 0;

  private lastClash = 0;
  private lastArrow = 0;
  private lastVolley = 0;
  private lastHeartbeat = 0;
  private recentArrows: number[] = [];

  preload(): void {
    if (this.preloadStarted || typeof fetch === 'undefined') return;
    this.preloadStarted = true;

    for (const key of AUDIO_MANIFEST) {
      fetch(`./assets/audio/${key}.mp3`)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => {
          if (!buf) return;
          this.rawCache.set(key, buf);
          if (this.ctx) {
            this.decodeKey(key, buf);
          }
        })
        .catch(() => {});
    }
  }

  private setPlaybackAudioSession(): void {
    // iOS 16.4+/17+/18+ Safari: route Web Audio to Media Playback so audio plays even if hardware Silent Switch is ON
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {}
  }

  private primeIosPlaybackElement(): void {
    // Fallback for iOS WebKit / Chrome-on-iOS where navigator.audioSession may be absent:
    // playing a tiny 0.1s silent HTML5 <audio playsinline> inside a user gesture switches AVAudioSession to Playback.
    if (this.iosSessionPrimed || typeof document === 'undefined') return;
    try {
      if (!this.silentWavUrl) {
        this.silentWavUrl = createSilentWavBlobUrl();
      }
      if (!this.silentWavUrl) return;
      if (!this.silentAudioEl) {
        const el = document.createElement('audio');
        el.setAttribute('playsinline', '');
        el.setAttribute('webkit-playsinline', '');
        el.preload = 'auto';
        el.src = this.silentWavUrl;
        el.volume = 0.01;
        this.silentAudioEl = el;
      }
      const p = this.silentAudioEl.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          this.iosSessionPrimed = true;
        }).catch(() => {});
      } else {
        this.iosSessionPrimed = true;
      }
    } catch {}
  }

  private ensureGraph(): void {
    if (this.ctx) return;
    this.setPlaybackAudioSession();
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;

    const ctx = new Ctx();
    this.ctx = ctx;

    ctx.onstatechange = () => {
      const st = ctx.state as string;
      if (st === 'running') {
        this.onContextRunning();
      } else if (st === 'interrupted') {
        this.iosSessionPrimed = false;
      }
    };

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0.0001 : 1.0;
    master.connect(ctx.destination);
    this.masterGain = master;

    const musicBus = ctx.createGain();
    musicBus.gain.value = 0.42;
    musicBus.connect(master);
    this.musicBus = musicBus;

    const calmGain = ctx.createGain();
    calmGain.gain.value = 0.85;
    calmGain.connect(musicBus);
    this.calmStemGain = calmGain;

    const clashGain = ctx.createGain();
    clashGain.gain.value = 0.0;
    clashGain.connect(musicBus);
    this.clashStemGain = clashGain;

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.86;
    sfxBus.connect(master);
    this.sfxBus = sfxBus;

    const ambBus = ctx.createGain();
    ambBus.gain.value = 0.12 * this.weatherScale;
    ambBus.connect(master);
    this.ambienceBus = ambBus;

    this.initAmbience();
    this.decodeAllPending();
  }

  private decodeAllPending(): void {
    if (!this.ctx) return;
    for (const [key, raw] of this.rawCache.entries()) {
      this.decodeKey(key, raw);
    }
  }

  private decodeKey(key: AudioKey, raw: ArrayBuffer): void {
    if (!this.ctx || this.decodedCache.has(key) || this.decodingInFlight.has(key)) return;
    this.decodingInFlight.add(key);
    // Slice so decodeAudioData detaching a copy doesn't invalidate cache if retried
    const copy = raw.slice(0);
    decodeAudioSafe(this.ctx, copy)
      .then((decoded) => {
        this.decodingInFlight.delete(key);
        this.decodedCache.set(key, decoded);
        if (this.wantMusic && !this.musicActive && (key === 'music-calm' || key === 'music-clash')) {
          this.tryStartMusicLoop();
        }
      })
      .catch(() => {
        this.decodingInFlight.delete(key);
      });
  }

  private onContextRunning(): void {
    this.decodeAllPending();
    if (this.wantMusic && !this.musicActive) {
      this.tryStartMusicLoop();
    }
    if (this.pendingCues.length > 0 && !this.muted) {
      const now = performance.now();
      const toRun = this.pendingCues.filter((c) => now - c.ts < 950);
      this.pendingCues = [];
      for (const c of toRun) {
        c.fn();
      }
    }
  }

  private queueOrRun(fn: () => void): void {
    if (this.muted) return;
    if (this.ctx && this.ctx.state === 'running') {
      fn();
      return;
    }
    // AudioContext is still resuming on first mobile gesture — defer briefly so the first horn/tap isn't dropped
    this.pendingCues.push({ fn, ts: performance.now() });
    if (this.pendingCues.length > 3) {
      this.pendingCues.shift();
    }
  }

  unlock(): void {
    this.setPlaybackAudioSession();
    this.primeIosPlaybackElement();
    this.preload();
    this.ensureGraph();
    if (!this.ctx) return;

    const st = this.ctx.state as string;
    if (st !== 'running') {
      // Synchronous 1-sample silent buffer pulse inside user gesture unlocks iOS WebKit AudioContext reliably
      try {
        const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {}

      this.ctx
        .resume()
        .then(() => {
          this.onContextRunning();
        })
        .catch(() => {});
    } else {
      this.onContextRunning();
    }
  }

  resumeIfNeeded(): void {
    if (!this.ctx) return;
    this.setPlaybackAudioSession();
    const st = this.ctx.state as string;
    if (st !== 'running') {
      this.ctx
        .resume()
        .then(() => this.onContextRunning())
        .catch(() => {});
    } else {
      this.onContextRunning();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0001 : 1.0, now, 0.03);
    }
    if (!this.muted) {
      this.unlock();
      this.startMusic();
      this.select();
    }
    return this.muted;
  }

  startMusic(): void {
    this.wantMusic = true;
    this.unlock();
    this.tryStartMusicLoop();
  }

  onBattleChange(battle: { id: string; weather?: 'dust' | 'rain' | 'sun' }): void {
    this.combatIntensity = 0;
    this.meleePan = 0;
    this.rangedPan = 0;
    this.commanderPan = 0;
    this.recentArrows = [];
    this.setWeather(battle.weather ?? 'dust');
    this.clashScore.setBiome(battle.id);
    this.clashScore.setMood(false, false, 0);

    if (this.ctx && this.musicBus) {
      const now = this.ctx.currentTime;
      this.musicBus.gain.setTargetAtTime(0.42, now, 0.3);
    }
  }

  private setWeather(weather: 'dust' | 'rain' | 'sun'): void {
    this.currentWeather = weather;
    this.weatherScale = weather === 'rain' ? 0.72 : weather === 'dust' ? 0.58 : 0.32;
    if (!this.ctx || !this.ambFilter) return;
    const now = this.ctx.currentTime;
    if (weather === 'rain') {
      this.ambFilter.frequency.setTargetAtTime(1550, now, 0.4);
      this.ambFilter.Q.setTargetAtTime(0.65, now, 0.4);
    } else if (weather === 'dust') {
      this.ambFilter.frequency.setTargetAtTime(360, now, 0.4);
      this.ambFilter.Q.setTargetAtTime(1.1, now, 0.4);
    } else {
      this.ambFilter.frequency.setTargetAtTime(640, now, 0.4);
      this.ambFilter.Q.setTargetAtTime(0.85, now, 0.4);
    }
  }

  private initAmbience(): void {
    if (!this.ctx || !this.ambienceBus || this.ambStarted) return;
    this.ambStarted = true;

    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const len = sr * 3;
    const buf = ctx.createBuffer(2, len, sr);

    // Seamless pink-ish stereo bed (crossfaded ends so loop is click-free)
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.04) * 0.35;
      }
      const xfade = Math.floor(sr * 0.15);
      for (let i = 0; i < xfade; i++) {
        const t = i / xfade;
        data[i] = data[i] * t + data[len - xfade + i] * (1 - t);
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 360;
    filter.Q.value = 1.1;
    this.ambFilter = filter;
    this.setWeather(this.currentWeather);

    // Subtle slow breeze LFO
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 55;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    src.connect(filter);
    filter.connect(this.ambienceBus);
    src.start();
    lfo.start();
  }

  private tryStartMusicLoop(): void {
    if (this.musicActive || !this.ctx || this.ctx.state !== 'running' || !this.musicBus) return;
    this.musicActive = true;
    this.clashScore.start(this.ctx, this.musicBus);
  }

  updateBattleState(state: AudioSimStateLike, camera: AudioCameraLike): void {
    if (!this.ctx) return;

    let engaged = 0;
    let meleeSumX = 0;
    let meleeWeight = 0;
    let cmdPan = 0;
    let rangedSumX = 0;
    let rangedCount = 0;

    const halfW = Math.max(1, camera.viewW * 0.5);

    for (const sq of state.squads) {
      if (sq.exited || sq.aliveCount <= 0) continue;
      const sp = camera.worldToScreen(sq.x, sq.y, 0);
      const pan = clampPan((sp.x - halfW) / halfW);

      if (sq.engaged) {
        engaged++;
        meleeSumX += pan;
        meleeWeight++;
      }
      if (sq.side === 'player') {
        if (sq.def.archetype === 'commander') cmdPan = pan;
        if (sq.def.archetype === 'archer' || sq.def.archetype === 'skirmisher') {
          rangedSumX += pan;
          rangedCount++;
        }
      }
    }

    if (state.projectiles.length > 0) {
      let pSum = 0;
      for (const p of state.projectiles) {
        const sp = camera.worldToScreen(p.x, p.y, 0);
        pSum += clampPan((sp.x - halfW) / halfW);
      }
      this.rangedPan = pSum / state.projectiles.length;
    } else if (rangedCount > 0) {
      this.rangedPan = rangedSumX / rangedCount;
    }

    this.meleePan = meleeWeight > 0 ? meleeSumX / meleeWeight : 0;
    this.commanderPan = cmdPan;

    const targetIntensity = Math.min(1, engaged * 0.22 + state.projectiles.length * 0.035);
    this.combatIntensity += (targetIntensity - this.combatIntensity) * 0.06;

    const now = this.ctx.currentTime;
    if (this.calmStemGain && this.clashStemGain) {
      const calmTarget = 0.85 * (1 - this.combatIntensity * 0.72);
      const clashTarget = this.combatIntensity;
      this.calmStemGain.gain.setTargetAtTime(calmTarget, now, 0.9);
      this.clashStemGain.gain.setTargetAtTime(clashTarget, now, 0.9);
    }

    this.clashScore.setBiome(state.battle.id);
    this.clashScore.setMood(
      Boolean(state.started ?? !state.paused) && !state.outcome,
      Boolean(state.doubleGold),
      this.combatIntensity,
    );

    if (this.musicBus && this.ambienceBus) {
      const musicTarget = state.outcome ? 0.06 : state.paused ? 0.24 : state.doubleGold ? 0.54 : 0.46;
      const ambTarget = (state.outcome ? 0.03 : state.paused ? 0.06 : 0.14) * this.weatherScale;
      this.musicBus.gain.setTargetAtTime(musicTarget, now, state.outcome ? 0.45 : 0.25);
      this.ambienceBus.gain.setTargetAtTime(ambTarget, now, 0.25);
    }
  }

  private playSample(key: AudioKey, opts: PlayOptions = {}): boolean {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return false;
    const buf = this.decodedCache.get(key);
    if (!buf) return false;

    const dest = opts.bus === 'music' ? this.musicBus : this.sfxBus;
    if (!dest) return false;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const pMin = opts.pitchMin ?? 1.0;
    const pMax = opts.pitchMax ?? 1.0;
    src.playbackRate.value = pMin === pMax ? pMin : pMin + Math.random() * (pMax - pMin);

    const gain = this.ctx.createGain();
    gain.gain.value = opts.volume ?? 0.75;

    const pan = opts.pan ?? 0;
    if (typeof this.ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.02) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = clampPan(pan);
      src.connect(panner);
      panner.connect(gain);
    } else {
      src.connect(gain);
    }
    gain.connect(dest);
    src.start();
    return true;
  }

  // ==================== LOW-LEVEL SYNTH FALLBACKS & UI SOUNDS ====================

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    vol: number,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.sfxBus) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.025, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private noise(duration: number, filterFreq: number, q: number, vol: number, delay = 0): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.sfxBus) return;
    const sr = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * duration));
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    const t0 = this.ctx.currentTime + delay;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.start(t0);
  }

  select(): void {
    this.queueOrRun(() => {
      // Crisp tactile wooden counter tap
      this.tone(420, 560, 0.05, 'triangle', 0.09);
      this.noise(0.02, 1300, 2.5, 0.04);
    });
  }

  orderMove(): void {
    this.queueOrRun(() => {
      // Muted frame-drum double confirmation
      this.tone(165, 108, 0.09, 'triangle', 0.11);
      this.tone(240, 200, 0.06, 'sine', 0.055, 0.045);
    });
  }

  orderAttack(): void {
    this.queueOrRun(() => {
      // Crisp command brass/drum accent
      this.tone(195, 132, 0.10, 'triangle', 0.115);
      this.tone(310, 280, 0.11, 'triangle', 0.075, 0.035);
    });
  }

  startHorn(): void {
    this.queueOrRun(() => {
      if (this.playSample('sfx-start-horn', { volume: 0.78, pan: this.commanderPan })) return;
      this.tone(146.8, 146.8, 0.75, 'sawtooth', 0.075);
      this.tone(220.0, 220.0, 0.85, 'triangle', 0.085, 0.12);
      this.tone(293.6, 293.6, 0.9, 'triangle', 0.065, 0.25);
    });
  }

  rally(): void {
    if (this.playSample('sfx-rally', { volume: 0.85, pan: this.commanderPan * 0.6 })) return;
    this.tone(196, 196, 0.55, 'sawtooth', 0.055);
    this.tone(293.6, 293.6, 0.65, 'sawtooth', 0.05, 0.12);
    this.tone(392, 392, 0.8, 'triangle', 0.07, 0.24);
  }

  beat(): void {
    if (this.playSample('stinger-beat', { volume: 0.74 })) return;
    this.tone(392, 392, 0.7, 'triangle', 0.075);
    this.tone(493.9, 493.9, 0.75, 'triangle', 0.06, 0.09);
    this.tone(587.3, 587.3, 0.9, 'sine', 0.075, 0.18);
    this.tone(784, 784, 1.0, 'sine', 0.045, 0.28);
  }

  clash(): void {
    const now = performance.now();
    if (now - this.lastClash < 240 + Math.random() * 110) return;
    this.lastClash = now;

    const pool: AudioKey[] = ['sfx-clash-1', 'sfx-clash-2', 'sfx-clash-3', 'sfx-clash-4'];
    const key = pool[Math.floor(Math.random() * pool.length)];
    if (
      this.playSample(key, {
        volume: 0.48 + Math.random() * 0.14,
        pitchMin: 0.90,
        pitchMax: 1.12,
        pan: this.meleePan + (Math.random() - 0.5) * 0.24,
      })
    ) {
      return;
    }

    this.noise(0.08, 2200 + Math.random() * 900, 4.5, 0.032);
    this.tone(1200 + Math.random() * 500, 750, 0.055, 'triangle', 0.014);
  }

  sling(): void {
    const pool: AudioKey[] = ['sfx-sling-1', 'sfx-sling-2'];
    const key = pool[Math.floor(Math.random() * pool.length)];
    if (
      this.playSample(key, {
        volume: 0.44,
        pitchMin: 0.94,
        pitchMax: 1.08,
        pan: this.rangedPan,
      })
    ) {
      return;
    }
    this.noise(0.11, 900, 2.2, 0.025);
  }

  arrow(): void {
    const now = performance.now();
    this.recentArrows = this.recentArrows.filter((t) => now - t < 520);
    this.recentArrows.push(now);

    if (this.recentArrows.length >= 2 && now - this.lastVolley > 1100) {
      this.lastVolley = now;
      if (
        this.playSample('sfx-arrow-volley', {
          volume: 0.68,
          pitchMin: 0.96,
          pitchMax: 1.05,
          pan: this.rangedPan,
        })
      ) {
        return;
      }
    }

    if (now - this.lastArrow < 95) return;
    this.lastArrow = now;

    const pool: AudioKey[] = ['sfx-arrow-1', 'sfx-arrow-2', 'sfx-arrow-3'];
    const key = pool[Math.floor(Math.random() * pool.length)];
    if (
      this.playSample(key, {
        volume: 0.52,
        pitchMin: 0.94,
        pitchMax: 1.08,
        pan: this.rangedPan + (Math.random() - 0.5) * 0.22,
      })
    ) {
      return;
    }

    this.tone(240, 145, 0.07, 'triangle', 0.026);
    this.noise(0.14, 2400, 2.8, 0.022, 0.02);
  }

  stakes(): void {
    if (this.playSample('sfx-stakes', { volume: 0.72, pan: this.rangedPan })) return;
    this.tone(135, 68, 0.11, 'triangle', 0.07);
    this.noise(0.08, 520, 1.8, 0.045, 0.01);
    this.tone(150, 74, 0.1, 'triangle', 0.06, 0.13);
  }

  charge(): void {
    if (this.playSample('sfx-charge', { volume: 0.68, pan: this.meleePan })) return;
    this.noise(0.28, 240, 1.4, 0.06);
    this.tone(110, 75, 0.26, 'triangle', 0.055);
  }

  routEnemy(): void {
    if (this.playSample('sfx-rout-enemy', { volume: 0.64 })) return;
    this.tone(330, 440, 0.22, 'triangle', 0.055);
    this.tone(440, 523, 0.35, 'triangle', 0.05, 0.14);
  }

  routPlayer(): void {
    if (this.playSample('sfx-rout-player', { volume: 0.64 })) return;
    this.tone(246, 196, 0.32, 'sawtooth', 0.04);
    this.tone(196, 146, 0.45, 'triangle', 0.05, 0.18);
  }

  victory(): void {
    if (this.ctx && this.musicBus) {
      this.musicBus.gain.setTargetAtTime(0.04, this.ctx.currentTime, 0.25);
    }
    if (this.playSample('stinger-victory', { volume: 0.85 })) return;
    const notes = [293.6, 369.9, 440, 587.3];
    notes.forEach((n, i) => this.tone(n, n, 0.85, 'triangle', 0.075, i * 0.14));
  }

  defeat(): void {
    if (this.ctx && this.musicBus) {
      this.musicBus.gain.setTargetAtTime(0.04, this.ctx.currentTime, 0.25);
    }
    if (this.playSample('stinger-defeat', { volume: 0.82 })) return;
    const notes = [261.6, 233.1, 196, 174.6];
    notes.forEach((n, i) => this.tone(n, n, 0.8, 'triangle', 0.06, i * 0.22));
  }

  heartbeat(urgent = false): void {
    const now = performance.now();
    const interval = urgent ? 680 : 940;
    if (now - this.lastHeartbeat < interval) return;
    this.lastHeartbeat = now;
    // Deep, understated double-thump war-drum heartbeat (lub-dub!)
    this.tone(74, 44, 0.14, 'sine', urgent ? 0.14 : 0.095);
    this.tone(62, 38, 0.16, 'sine', urgent ? 0.11 : 0.075, 0.16);
  }

  starEarned(): void {
    if (this.playSample('stinger-beat', { volume: 0.65, pitchMin: 1.06, pitchMax: 1.08 })) return;
    this.tone(440, 440, 0.25, 'triangle', 0.07);
    this.tone(554.4, 554.4, 0.3, 'triangle', 0.07, 0.08);
    this.tone(659.2, 659.2, 0.45, 'sine', 0.08, 0.16);
  }

  playSimEvent(ev: string): void {
    switch (ev) {
      case 'star':
        this.starEarned();
        break;
      case 'clash':
        this.clash();
        break;
      case 'sling':
        this.sling();
        break;
      case 'arrow':
        this.arrow();
        break;
      case 'stakes':
        this.stakes();
        break;
      case 'charge':
        this.charge();
        break;
      case 'beat':
        this.beat();
        break;
      case 'rally':
        this.rally();
        break;
      case 'rout_enemy':
        this.routEnemy();
        break;
      case 'rout_player':
        this.routPlayer();
        break;
      case 'victory':
        this.victory();
        break;
      case 'defeat':
        this.defeat();
        break;
    }
  }
}
