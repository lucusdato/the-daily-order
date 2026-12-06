/**
 * Lightweight Web Audio synthesizer for crisp AoE2-inspired battlefield audio.
 * Zero external sound files required; unlocks gracefully on first user gesture.
 */
export class BattleAudio {
  private ctx: AudioContext | null = null;
  public muted = false;
  private lastClash = 0;

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    vol: number,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.03, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private noise(duration: number, filterFreq: number, q: number, vol: number, delay = 0): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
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
    gain.connect(this.ctx.destination);
    src.start(t0);
  }

  select(): void {
    this.tone(420, 520, 0.06, 'triangle', 0.04);
  }

  orderMove(): void {
    this.tone(175, 115, 0.09, 'triangle', 0.07);
    this.tone(260, 220, 0.06, 'sine', 0.03, 0.02);
  }

  orderAttack(): void {
    this.tone(210, 140, 0.1, 'sawtooth', 0.045);
    this.tone(315, 290, 0.11, 'triangle', 0.05, 0.04);
  }

  startHorn(): void {
    this.tone(146.8, 146.8, 0.75, 'sawtooth', 0.055);
    this.tone(220.0, 220.0, 0.85, 'triangle', 0.065, 0.12);
    this.tone(293.6, 293.6, 0.9, 'triangle', 0.045, 0.25);
  }

  rally(): void {
    this.tone(196, 196, 0.55, 'sawtooth', 0.055);
    this.tone(293.6, 293.6, 0.65, 'sawtooth', 0.05, 0.12);
    this.tone(392, 392, 0.8, 'triangle', 0.07, 0.24);
  }

  beat(): void {
    // Warm golden bronze chord
    this.tone(392, 392, 0.7, 'triangle', 0.075);
    this.tone(493.9, 493.9, 0.75, 'triangle', 0.06, 0.09);
    this.tone(587.3, 587.3, 0.9, 'sine', 0.075, 0.18);
    this.tone(784, 784, 1.0, 'sine', 0.045, 0.28);
  }

  clash(): void {
    const now = performance.now();
    if (now - this.lastClash < 320) return;
    this.lastClash = now;
    this.noise(0.08, 2200 + Math.random() * 900, 4.5, 0.032);
    this.tone(1200 + Math.random() * 500, 750, 0.055, 'triangle', 0.014);
  }

  sling(): void {
    this.noise(0.11, 900, 2.2, 0.025);
  }

  arrow(): void {
    this.tone(240, 145, 0.07, 'triangle', 0.026);
    this.noise(0.14, 2400, 2.8, 0.022, 0.02);
  }

  stakes(): void {
    this.tone(135, 68, 0.11, 'triangle', 0.07);
    this.noise(0.08, 520, 1.8, 0.045, 0.01);
    this.tone(150, 74, 0.1, 'triangle', 0.06, 0.13);
  }

  charge(): void {
    this.noise(0.28, 240, 1.4, 0.06);
    this.tone(110, 75, 0.26, 'triangle', 0.055);
  }

  routEnemy(): void {
    this.tone(330, 440, 0.22, 'triangle', 0.055);
    this.tone(440, 523, 0.35, 'triangle', 0.05, 0.14);
  }

  routPlayer(): void {
    this.tone(246, 196, 0.32, 'sawtooth', 0.04);
    this.tone(196, 146, 0.45, 'triangle', 0.05, 0.18);
  }

  victory(): void {
    const notes = [293.6, 369.9, 440, 587.3];
    notes.forEach((n, i) => this.tone(n, n, 0.85, 'triangle', 0.075, i * 0.14));
  }

  defeat(): void {
    const notes = [261.6, 233.1, 196, 174.6];
    notes.forEach((n, i) => this.tone(n, n, 0.8, 'triangle', 0.06, i * 0.22));
  }

  playSimEvent(ev: string): void {
    switch (ev) {
      case 'clash': this.clash(); break;
      case 'sling': this.sling(); break;
      case 'arrow': this.arrow(); break;
      case 'stakes': this.stakes(); break;
      case 'charge': this.charge(); break;
      case 'beat': this.beat(); break;
      case 'rally': this.rally(); break;
      case 'rout_enemy': this.routEnemy(); break;
      case 'rout_player': this.routPlayer(); break;
      case 'victory': this.victory(); break;
      case 'defeat': this.defeat(); break;
    }
  }
}
