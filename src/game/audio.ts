import { TeamId } from '../types/game';

export type CheerIntensity = 'normal' | 'impressive' | 'set_win' | 'match_win';

export class VolleyballAudio {
  private ctx: AudioContext | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private crowdBedBuffer: AudioBuffer | null = null;
  private ambientGain: GainNode | null = null;
  private ambientStarted = false;
  public muted = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.pinkBuffer = this.createPinkNoiseBuffer(this.ctx, 3.0);
      this.crowdBedBuffer = this.createCrowdMurmurBuffer(this.ctx, 6.0);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx.state === 'running' && !this.ambientStarted) {
      this.startAmbientBed();
    }
  }

  /**
   * Paul Kellet's refined Pink Noise (-3dB/octave natural acoustic rolloff)
   * avoiding harsh white-noise radio hiss.
   */
  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      data[i] = Math.max(-1, Math.min(1, pink));
    }
    return buffer;
  }

  /**
   * Pre-bakes a warm multi-voice indoor arena crowd murmur (human vocal formants + organic swells)
   * with crossfaded seamless loop edges so there is zero static radio sound.
   */
  private createCrowdMurmurBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const sr = ctx.sampleRate;

    // Generate brown-pink base
    let b0 = 0, b1 = 0, b2 = 0;
    let lp1 = 0, lp2 = 0;
    for (let i = 0; i < length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.995 * b0 + w * 0.05;
      b1 = 0.96 * b1 + w * 0.12;
      b2 = 0.84 * b2 + w * 0.25;
      const raw = (b0 * 1.4 + b1 * 0.7 + b2 * 0.3) * 0.32;

      // Two-pole gentle lowpass (~950Hz) to strip high hiss completely
      lp1 += (raw - lp1) * 0.14;
      lp2 += (lp1 - lp2) * 0.14;

      // Organic human murmur amplitude modulation (multiple slow non-harmonic swells)
      const t = i / sr;
      const swell =
        0.72 +
        0.16 * Math.sin(t * 1.7) +
        0.12 * Math.sin(t * 2.9 + 1.1) +
        0.08 * Math.sin(t * 4.3 + 2.4);

      data[i] = lp2 * swell;
    }

    // Seamless crossfade loop ends (0.2s)
    const fadeSamples = Math.floor(sr * 0.2);
    for (let i = 0; i < fadeSamples; i++) {
      const k = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      data[i] = data[i] * k + data[tailIdx] * (1 - k);
    }
    return buffer;
  }

  private startAmbientBed(): void {
    if (!this.ctx || !this.crowdBedBuffer || this.ambientStarted) return;
    this.ambientStarted = true;

    const master = this.ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.045;
    master.connect(this.ctx.destination);
    this.ambientGain = master;

    // Two asynchronous detuned crowd murmur streams (human vowel formant range, zero hiss)
    const configs = [
      { rate: 1.0, freq: 380, q: 1.1, gain: 0.75 },
      { rate: 0.83, freq: 740, q: 1.4, gain: 0.45 },
    ];

    configs.forEach((cfg) => {
      if (!this.ctx || !this.crowdBedBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.crowdBedBuffer;
      src.loop = true;
      src.playbackRate.value = cfg.rate;

      const formant = this.ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.value = cfg.freq;
      formant.Q.value = cfg.q;

      const airLp = this.ctx.createBiquadFilter();
      airLp.type = 'lowpass';
      airLp.frequency.value = 1200;

      const g = this.ctx.createGain();
      g.gain.value = cfg.gain;

      src.connect(formant).connect(airLp).connect(g).connect(master);
      src.start();
    });
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (!mute) this.unlock();
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(
        mute ? 0 : 0.045,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    if (!this.ambientStarted) this.startAmbientBed();
    return this.ctx;
  }

  public playSpike(speedKmh: number): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;
    const power = Math.min(1.25, Math.max(0.55, speedKmh / 82));

    // 1. Compressed-air ball membrane punch
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165 * power, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.13);
    oscGain.gain.setValueAtTime(0.68 * power, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);

    // 2. Crisp leather palm slap transient (very short 28ms, no long hiss)
    const noise = ctx.createBufferSource();
    noise.buffer = this.pinkBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.Q.value = 1.2;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.65 * power, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.045);

    // 3. Spherical air eigenmode cavity ring (~940Hz)
    const ring = ctx.createOscillator();
    const rGain = ctx.createGain();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(935, now);
    rGain.gain.setValueAtTime(0.08 * power, now);
    rGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.11);
    ring.connect(rGain).connect(ctx.destination);
    ring.start(now);
    ring.stop(now + 0.12);
  }

  /**
   * Realistic 3-Tier Sprung-Wood Court Floor Bounce & Roar:
   * - Small Roar ("Gầm nhỏ"): Soft drop/bounce (< 5.5 m/s)
   * - Medium Roar ("Gầm trung bình"): Solid hit/serve (5.5 - 10.8 m/s)
   * - Loud Roar ("Gầm to"): Heavy spike slam (>= 10.8 m/s or forced monster slam)
   */
  public playFloorBounce(impactSpeed: number, forceLoud = false): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;

    const tier: 'small' | 'medium' | 'loud' =
      forceLoud || impactSpeed >= 10.8
        ? 'loud'
        : impactSpeed >= 5.5
          ? 'medium'
          : 'small';

    const scale =
      tier === 'loud'
        ? Math.min(1.3, Math.max(0.95, impactSpeed / 12))
        : tier === 'medium'
          ? 0.68
          : Math.max(0.22, Math.min(0.45, impactSpeed / 10));

    // 1. Tight Leather-on-Court Slap (16 - 24ms, zero "lúa" rustling)
    const slapDur = tier === 'loud' ? 0.025 : tier === 'medium' ? 0.02 : 0.015;
    const slap = ctx.createBufferSource();
    slap.buffer = this.pinkBuffer;
    const slapLp = ctx.createBiquadFilter();
    slapLp.type = 'lowpass';
    slapLp.frequency.setValueAtTime(tier === 'loud' ? 1450 : tier === 'medium' ? 1100 : 820, now);
    slapLp.frequency.exponentialRampToValueAtTime(220, now + slapDur);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime((tier === 'loud' ? 0.65 : tier === 'medium' ? 0.46 : 0.26) * scale, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + slapDur + 0.005);
    slap.connect(slapLp).connect(sGain).connect(ctx.destination);
    slap.start(now);
    slap.stop(now + slapDur + 0.01);

    // 2. Ball Membrane Impact Thump (135Hz..190Hz -> 42Hz)
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = tier === 'loud' ? 'triangle' : 'sine';
    const f0 = tier === 'loud' ? 185 : tier === 'medium' ? 155 : 122;
    thump.frequency.setValueAtTime(f0, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + (tier === 'loud' ? 0.13 : 0.095));
    tGain.gain.setValueAtTime((tier === 'loud' ? 0.62 : tier === 'medium' ? 0.48 : 0.34) * scale, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + (tier === 'loud' ? 0.15 : 0.11));
    thump.connect(tGain).connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.16);

    // 3. Sprung Wooden Floor Sub-Roar (Small / Medium / Loud!)
    const roarDur = tier === 'loud' ? 0.36 : tier === 'medium' ? 0.24 : 0.15;
    const subRoar = ctx.createOscillator();
    const subGain = ctx.createGain();
    subRoar.type = 'sine';
    subRoar.frequency.setValueAtTime(tier === 'loud' ? 84 : tier === 'medium' ? 88 : 74, now);
    subRoar.frequency.exponentialRampToValueAtTime(
      tier === 'loud' ? 23 : tier === 'medium' ? 30 : 38,
      now + roarDur
    );
    subGain.gain.setValueAtTime(
      tier === 'loud' ? 0.85 * scale : tier === 'medium' ? 0.54 : 0.28 * scale,
      now
    );
    subGain.gain.exponentialRampToValueAtTime(0.001, now + roarDur);
    subRoar.connect(subGain).connect(ctx.destination);
    subRoar.start(now);
    subRoar.stop(now + roarDur + 0.02);

    // Warm second harmonic rumble for medium & loud floor slams
    if (tier !== 'small') {
      const body = ctx.createOscillator();
      const bodyLp = ctx.createBiquadFilter();
      const bodyGain = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(tier === 'loud' ? 124 : 112, now);
      body.frequency.exponentialRampToValueAtTime(tier === 'loud' ? 34 : 42, now + roarDur * 0.78);
      bodyLp.type = 'lowpass';
      bodyLp.frequency.value = tier === 'loud' ? 340 : 250;
      bodyGain.gain.setValueAtTime(tier === 'loud' ? 0.44 * scale : 0.22, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + roarDur * 0.82);
      body.connect(bodyLp).connect(bodyGain).connect(ctx.destination);
      body.start(now);
      body.stop(now + roarDur * 0.85);
    }

    // 4. Internal Volleyball Air Cavity Ring (~950Hz)
    const ring = ctx.createOscillator();
    const rGain = ctx.createGain();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(950, now);
    rGain.gain.setValueAtTime(0.08 * scale, now);
    rGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);
    ring.connect(rGain).connect(ctx.destination);
    ring.start(now);
    ring.stop(now + 0.13);

    // 5. Gymnasium Hall Acoustic Slapback Reflection (Medium + Loud)
    if (tier !== 'small') {
      const delays = tier === 'loud' ? [0.062, 0.125] : [0.055];
      delays.forEach((d, idx) => {
        const t = now + d;
        const echo = ctx.createOscillator();
        const eGain = ctx.createGain();
        echo.type = 'sine';
        echo.frequency.setValueAtTime(72 - idx * 8, t);
        echo.frequency.exponentialRampToValueAtTime(28, t + 0.17);
        eGain.gain.setValueAtTime((tier === 'loud' ? 0.24 : 0.13) * scale * (1 - idx * 0.45), t);
        eGain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
        echo.connect(eGain).connect(ctx.destination);
        echo.start(t);
        echo.stop(t + 0.2);
      });
    }
  }

  public playMonsterFloorSlam(speedKmh: number): void {
    this.playFloorBounce(Math.max(12.5, speedKmh / 6.5), true);
  }

  public playBump(hardDeflect = false): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hardDeflect ? 190 : 148, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
    gain.gain.setValueAtTime(hardDeflect ? 0.52 : 0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);

    const noise = ctx.createBufferSource();
    noise.buffer = this.pinkBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = hardDeflect ? 920 : 620;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(hardDeflect ? 0.3 : 0.18, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    noise.connect(lp).connect(nGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.038);
  }

  public playSet(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(295, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.055);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playBlock(): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);
    gain.gain.setValueAtTime(0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);

    const noise = ctx.createBufferSource();
    noise.buffer = this.pinkBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1050;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.38, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    noise.connect(bp).connect(nGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.04);
  }

  public playNetHit(intensity = 1): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;
    const vol = Math.min(1, Math.max(0.22, intensity));

    // Top cable tension twang (low muffled cord thud)
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.18);
    g.gain.setValueAtTime(0.24 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);

    // Nylon mesh rustle (short & damped)
    const noise = ctx.createBufferSource();
    noise.buffer = this.pinkBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 780;
    bp.Q.value = 2.4;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22 * vol, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noise.connect(bp).connect(nGain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.13);
  }

  public playDiveSlide(): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;

    // Sneaker / knee-pad friction squeak + synthetic court brush
    const squeak = ctx.createOscillator();
    const sGain = ctx.createGain();
    squeak.type = 'sine';
    squeak.frequency.setValueAtTime(1450, now);
    squeak.frequency.exponentialRampToValueAtTime(1920, now + 0.045);
    squeak.frequency.exponentialRampToValueAtTime(1180, now + 0.09);
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.045, now + 0.015);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    squeak.connect(sGain).connect(ctx.destination);
    squeak.start(now);
    squeak.stop(now + 0.1);

    const noise = ctx.createBufferSource();
    noise.buffer = this.pinkBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(580, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.22);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    noise.connect(lp).connect(g).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.24);
  }

  public playWhistle(kind: 'point' | 'set_win'): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = kind === 'set_win' ? 0.52 : 0.25;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const master = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(2820, now);
    osc2.frequency.setValueAtTime(2940, now);

    lfo.frequency.value = 34;
    lfoGain.gain.value = 85;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.11, now + 0.02);
    master.gain.setValueAtTime(0.11, now + dur - 0.05);
    master.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc1.connect(master);
    osc2.connect(master);
    master.connect(ctx.destination);

    lfo.start(now);
    osc1.start(now);
    osc2.start(now);
    lfo.stop(now + dur + 0.02);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
  }

  /**
   * Real Human Vocal Formant "OOOOH!" gasp (parallel vowel formants 420Hz + 920Hz, zero radio hiss)
   */
  public playCrowdOoh(): void {
    const ctx = this.ready();
    if (!ctx || !this.crowdBedBuffer) return;
    const now = ctx.currentTime;

    const formants = [
      { f0: 400, f1: 540, q: 2.8, gain: 0.16 },
      { f0: 840, f1: 1120, q: 3.2, gain: 0.11 },
    ];

    formants.forEach((fm, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = this.crowdBedBuffer;
      src.playbackRate.value = idx === 0 ? 1.0 : 1.15;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(fm.f0, now);
      bp.frequency.exponentialRampToValueAtTime(fm.f1, now + 0.22);
      bp.Q.value = fm.q;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(fm.gain, now + 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now, Math.random() * 2.0);
      src.stop(now + 0.46);
    });
  }

  /**
   * Authentic Stadium Crowd Cheer: Multi-Formant Human Vocal Choir + Dense Asynchronous Clapping
   * + Acoustic Felt-Mallet Stadium Bass Drum (NO sawtooth synths, NO radio hiss!).
   */
  public playTeamFanCheer(team: TeamId, intensity: CheerIntensity): void {
    const ctx = this.ready();
    if (!ctx || !this.crowdBedBuffer || !this.pinkBuffer) return;
    const now = ctx.currentTime;

    const dur =
      intensity === 'match_win'
        ? 2.4
        : intensity === 'set_win'
          ? 1.9
          : intensity === 'impressive'
            ? 1.5
            : 1.05;

    const peakScale =
      intensity === 'match_win'
        ? 1.0
        : intensity === 'set_win'
          ? 0.85
          : intensity === 'impressive'
            ? 0.72
            : 0.46;

    // 1. Multi-Formant Human Vocal Crowd Swell ("YAAAAY / HOOO!")
    // Parallel vowel formant resonators eliminate flat static noise completely.
    const vocalFormants = [
      { fStart: team === 'A' ? 460 : 410, fPeak: team === 'A' ? 640 : 570, q: 2.0, gain: 0.24, rate: 1.04 },
      { fStart: team === 'A' ? 980 : 860, fPeak: team === 'A' ? 1280 : 1140, q: 2.3, gain: 0.16, rate: 0.91 },
      { fStart: 1750, fPeak: 2050, q: 2.6, gain: 0.07, rate: 1.12 },
    ];

    vocalFormants.forEach((fm) => {
      if (!this.crowdBedBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.crowdBedBuffer;
      src.loop = true;
      src.playbackRate.value = fm.rate;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(fm.fStart, now);
      bp.frequency.linearRampToValueAtTime(fm.fPeak, now + 0.2);
      bp.frequency.linearRampToValueAtTime(fm.fStart * 0.9, now + dur);
      bp.Q.value = fm.q;

      const airDamp = ctx.createBiquadFilter();
      airDamp.type = 'lowpass';
      airDamp.frequency.value = 2300;

      const g = ctx.createGain();
      const targetGain = fm.gain * peakScale;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(targetGain, now + 0.12);
      g.gain.setValueAtTime(targetGain * 0.88, now + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(bp).connect(airDamp).connect(g).connect(ctx.destination);
      src.start(now, Math.random() * 2.5);
      src.stop(now + dur + 0.05);
    });

    // 2. Dense Asynchronous Audience Applause (Warm palm-cup body + organic hand slap)
    const clapCount =
      intensity === 'match_win'
        ? 36
        : intensity === 'set_win'
          ? 26
          : intensity === 'impressive'
            ? 20
            : 12;

    for (let i = 0; i < clapCount; i++) {
      const progress = i / clapCount;
      const t = now + 0.06 + progress * (dur * 0.82) + (Math.random() - 0.5) * 0.045;
      const clap = ctx.createBufferSource();
      clap.buffer = this.pinkBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1050 + Math.random() * 680;
      bp.Q.value = 0.85;

      const airLp = ctx.createBiquadFilter();
      airLp.type = 'lowpass';
      airLp.frequency.value = 2350;

      const cg = ctx.createGain();
      const amp = (0.045 + Math.random() * 0.045) * peakScale * (1 - progress * 0.45);
      cg.gain.setValueAtTime(0.001, t);
      cg.gain.linearRampToValueAtTime(amp, t + 0.004);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.032);

      clap.connect(bp).connect(airLp).connect(cg).connect(ctx.destination);
      clap.start(t, Math.random() * 1.5);
      clap.stop(t + 0.038);
    }

    // 3. Team Fan Signature (Natural Acoustic Cadence - Zero Electronic Synths)
    if (team === 'A') {
      // Team A Supporters: Synchronized "Clap - Clap - Clap-Clap!" stadium cadence
      const cadence =
        intensity === 'match_win' || intensity === 'set_win'
          ? [0.15, 0.34, 0.52, 0.62, 0.72]
          : [0.15, 0.35, 0.54];
      cadence.forEach((offset) => {
        // 4 overlapping hands per synchronized cheer clap for natural thickness
        for (let h = 0; h < 4; h++) {
          const t = now + offset + (Math.random() - 0.5) * 0.018;
          const src = ctx.createBufferSource();
          src.buffer = this.pinkBuffer!;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 920 + Math.random() * 480;
          bp.Q.value = 0.9;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.055 * peakScale, t + 0.004);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
          src.connect(bp).connect(g).connect(ctx.destination);
          src.start(t, Math.random());
          src.stop(t + 0.04);
        }
      });
    } else {
      // Team B Supporters: Deep Felt-Mallet Acoustic Stadium Bass Drum
      const beats =
        intensity === 'match_win'
          ? [0.1, 0.28, 0.46, 0.7, 0.88]
          : intensity === 'set_win'
            ? [0.1, 0.29, 0.48, 0.68]
            : [0.1, 0.3];
      beats.forEach((offset) => {
        const t = now + offset;
        const membrane = ctx.createOscillator();
        const mGain = ctx.createGain();
        membrane.type = 'sine';
        membrane.frequency.setValueAtTime(98, t);
        membrane.frequency.exponentialRampToValueAtTime(44, t + 0.14);
        mGain.gain.setValueAtTime(0.24 * peakScale, t);
        mGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        membrane.connect(mGain).connect(ctx.destination);
        membrane.start(t);
        membrane.stop(t + 0.19);

        // Felt beater attack (lowpassed pink thud)
        const felt = ctx.createBufferSource();
        felt.buffer = this.pinkBuffer!;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 380;
        const fGain = ctx.createGain();
        fGain.gain.setValueAtTime(0.16 * peakScale, t);
        fGain.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
        felt.connect(lp).connect(fGain).connect(ctx.destination);
        felt.start(t, Math.random());
        felt.stop(t + 0.03);
      });
    }
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
