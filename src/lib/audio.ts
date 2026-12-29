const MUTE_KEY = 'gobet_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private planeLoop: {
    engineOsc: OscillatorNode;
    subOsc: OscillatorNode;
    lfo: OscillatorNode;
    lfoGain: GainNode;
    filter: BiquadFilterNode;
    noiseSrc: AudioBufferSourceNode;
    noiseFilter: BiquadFilterNode;
    masterGain: GainNode;
  } | null = null;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopPlaneLoop();
    }
    try {
      localStorage.setItem(MUTE_KEY, String(this.muted));
    } catch {
      // ignore storage errors
    }
    return this.muted;
  }

  public playClick(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const duration = 0.045;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2000;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  public playHover(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, ctx.currentTime);

    gain.gain.setValueAtTime(0.018, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.025);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.03);
  }

  public playCoin(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.playFMBell(ctx, 1200, 2.5, 0.28, 0.11);
  }

  public playGem(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.playFMBell(ctx, 1500, 2.0, 0.22, 0.1);
    setTimeout(() => {
      if (!this.muted) this.playFMBell(ctx, 2000, 2.0, 0.24, 0.09);
    }, 55);
  }

  public playAction(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.18);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playWin(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.045;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 1) * 5, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.44);
    });
  }

  public playJackpot(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;
    const notes = [500, 600, 700, 800, 900];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.075;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3000, now);

      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.37);
    });
  }

  public playLoss(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.3);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  public playTick(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1050, now);
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  public startPlaneLoop(): void {
    if (this.muted || this.planeLoop) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(0.11, now + 0.22);
    masterGain.connect(ctx.destination);

    // Warm lowpass filter shaping engine drone
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.Q.setValueAtTime(2.0, now);

    // Chopper/propeller amplitude modulation node
    const chopGain = ctx.createGain();
    chopGain.gain.setValueAtTime(0.58, now);
    filter.connect(chopGain);
    chopGain.connect(masterGain);

    // Rotor / propeller chop LFO
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(11, now);
    lfoGain.gain.setValueAtTime(0.36, now);
    lfo.connect(lfoGain);
    lfoGain.connect(chopGain.gain);

    // Main engine sawtooth + sub-bass rotor thump
    const engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.setValueAtTime(58, now);

    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(29, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.55, now);

    engineOsc.connect(filter);
    subOsc.connect(subGain);
    subGain.connect(filter);

    // Filtered airflow noise for propeller blade rush
    const noiseLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(320, now);
    noiseFilter.Q.setValueAtTime(0.9, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.16, now);

    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(chopGain);

    engineOsc.start(now);
    subOsc.start(now);
    lfo.start(now);
    noiseSrc.start(now);

    this.planeLoop = {
      engineOsc,
      subOsc,
      lfo,
      lfoGain,
      filter,
      noiseSrc,
      noiseFilter,
      masterGain,
    };
  }

  public updatePlaneLoop(multiplier: number): void {
    if (this.muted || !this.planeLoop || !this.ctx) return;
    const now = this.ctx.currentTime;
    const progress = Math.min(1, Math.log(Math.max(1, multiplier)) / Math.log(20));

    // Smoothly pitch RPM, rotor chop rate, and brightness upward
    const engineFreq = 58 + progress * 44;
    this.planeLoop.engineOsc.frequency.setTargetAtTime(engineFreq, now, 0.08);
    this.planeLoop.subOsc.frequency.setTargetAtTime(engineFreq * 0.5, now, 0.08);
    this.planeLoop.lfo.frequency.setTargetAtTime(11 + progress * 11, now, 0.08);
    this.planeLoop.filter.frequency.setTargetAtTime(240 + progress * 420, now, 0.08);
    this.planeLoop.noiseFilter.frequency.setTargetAtTime(320 + progress * 680, now, 0.08);
  }

  public stopPlaneLoop(): void {
    const loop = this.planeLoop;
    this.planeLoop = null;
    if (!loop || !this.ctx) return;

    const now = this.ctx.currentTime;
    try {
      loop.masterGain.gain.cancelScheduledValues(now);
      loop.masterGain.gain.setValueAtTime(Math.max(0.0001, loop.masterGain.gain.value), now);
      loop.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

      const stopAt = now + 0.11;
      loop.engineOsc.stop(stopAt);
      loop.subOsc.stop(stopAt);
      loop.lfo.stop(stopAt);
      loop.noiseSrc.stop(stopAt);
    } catch {
      // ignore if already stopped
    }
  }

  public playFlewAway(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Rapid Doppler zip-away tone
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(82, now + 0.55);

    const oscFilter = ctx.createBiquadFilter();
    oscFilter.type = 'lowpass';
    oscFilter.frequency.setValueAtTime(1400, now);
    oscFilter.frequency.exponentialRampToValueAtTime(180, now + 0.55);

    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.09, now + 0.04);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    osc.connect(oscFilter);
    oscFilter.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.6);

    // 2. High-to-low jet whoosh noise burst
    const duration = 0.62;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.4, now);
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(190, now + duration);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.22, now + 0.06);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  private playFMBell(
    ctx: AudioContext,
    carrierFreq: number,
    modRatio: number,
    duration: number,
    peakGain: number
  ): void {
    const now = ctx.currentTime;
    const carrier = ctx.createOscillator();
    const modulator = ctx.createOscillator();
    const modGain = ctx.createGain();
    const outGain = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(carrierFreq, now);

    modulator.type = 'sine';
    modulator.frequency.setValueAtTime(carrierFreq * modRatio, now);

    modGain.gain.setValueAtTime(carrierFreq * 0.6, now);
    modGain.gain.exponentialRampToValueAtTime(1, now + duration * 0.7);

    outGain.gain.setValueAtTime(peakGain, now);
    outGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    modulator.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(outGain);
    outGain.connect(ctx.destination);

    modulator.start(now);
    carrier.start(now);
    modulator.stop(now + duration + 0.02);
    carrier.stop(now + duration + 0.02);
  }
}

export const soundEngine = new SoundEngine();
