import { TeamId } from '../types/game';

export type CheerIntensity = 'normal' | 'impressive' | 'set_win' | 'match_win';

const FLOOR_IMPACT_SAMPLE_URL = '/assets/aistudio/tieng_danh_bong_chuyen-www_tiengdong_com_dba729d0.mp3';
const FLOOR_IMPACT_CLIPS = [
  { offset: 0.242, duration: 0.56 },
  { offset: 3.812, duration: 0.55 },
  { offset: 7.285, duration: 0.62 },
] as const;

export class VolleyballAudio {
  private ctx: AudioContext | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private crowdBedBuffer: AudioBuffer | null = null;
  private floorSampleBuffer: AudioBuffer | null = null;
  private floorSampleLoading = false;
  private disposed = false;
  private softClipCurve: Float32Array<ArrayBuffer> | null = null;

  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private convolver: ConvolverNode | null = null;
  private reverbBus: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientSources: AudioBufferSourceNode[] = [];
  private ambientStarted = false;
  public muted = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    this.disposed = false;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Master Bus -> DynamicsCompressor (anti-clipping on mobile speakers) -> destination
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.94;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.16, this.ctx.currentTime);

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      // Buffers & soft-clipping curve
      this.pinkBuffer = this.createPinkNoiseBuffer(this.ctx, 3.0);
      this.crowdBedBuffer = this.createCrowdMurmurBuffer(this.ctx, 6.0);
      this.softClipCurve = this.createSoftClipCurve(1024);

      // Synthetic Indoor Arena Reverb (~0.55s stereo decay)
      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = this.createArenaImpulseResponse(this.ctx, 0.55);
      this.reverbBus = this.ctx.createGain();
      this.reverbBus.gain.value = 1.0;
      this.reverbBus.connect(this.convolver);
      this.convolver.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.floorSampleBuffer && !this.floorSampleLoading) {
      this.loadFloorSample();
    }
    if (this.ctx.state === 'running' && !this.ambientStarted) {
      this.startAmbientBed();
    }
  }

  private loadFloorSample(): void {
    if (!this.ctx || this.floorSampleLoading || this.floorSampleBuffer) return;
    this.floorSampleLoading = true;
    const ctxRef = this.ctx;
    fetch(FLOOR_IMPACT_SAMPLE_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arr) => ctxRef.decodeAudioData(arr))
      .then((decoded) => {
        if (!this.disposed && this.ctx === ctxRef) {
          this.floorSampleBuffer = decoded;
        }
      })
      .catch(() => {
        // Keep synthesized fallback if sample fails to load
      })
      .finally(() => {
        this.floorSampleLoading = false;
      });
  }

  private createSoftClipCurve(samples: number): Float32Array<ArrayBuffer> {
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    const norm = Math.tanh(2.2);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(x * 2.2) / norm;
    }
    return curve;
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
   * Synthetic Indoor Gymnasium Impulse Response (~0.55s stereo decay):
   * 0.015s early reflections + exponentially decaying pink noise lowpass-swept 3200Hz -> 650Hz.
   */
  private createArenaImpulseResponse(ctx: AudioContext, duration = 0.55): AudioBuffer {
    const sr = ctx.sampleRate;
    const length = Math.floor(sr * duration);
    const buffer = ctx.createBuffer(2, length, sr);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
      let lp = 0;

      for (let i = 0; i < length; i++) {
        const t = i / sr;
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.06;
        b1 = 0.975 * b1 + white * 0.14;
        b2 = 0.900 * b2 + white * 0.25;
        b3 = 0.650 * b3 + white * 0.36;
        const pink = (b0 + b1 + b2 + b3) * 0.22;

        // Smooth lowpass sweep from 3200Hz down to 650Hz over IR duration
        const cutoff = 3200 * Math.pow(650 / 3200, Math.min(1, t / duration));
        const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / sr);
        lp += (pink - lp) * alpha;

        // Early reflection onset (first 15ms) + exponential tail decay
        let env = 0;
        if (t < 0.015) {
          const onset = Math.min(1, t / 0.003);
          const tapTime = ch === 0 ? 0.006 : 0.009;
          const tap = Math.exp(-Math.pow((t - tapTime) / 0.0025, 2));
          env = onset * (0.45 + 0.55 * tap);
        } else {
          env = Math.exp(-6.2 * (t - 0.015));
        }

        // Smooth tail fade to avoid truncation click
        const tailFade = t > duration - 0.04 ? Math.max(0, (duration - t) / 0.04) : 1;
        data[i] = lp * env * tailFade * 0.62;
      }
    }
    return buffer;
  }

  /**
   * Pre-bakes a warm multi-voice indoor arena crowd murmur (~2800Hz gentle LP
   * preserving 2nd & 3rd vocal formant energy for cheers without harsh radio hiss).
   */
  private createCrowdMurmurBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const sr = ctx.sampleRate;

    const lpAlpha = 1 - Math.exp((-2 * Math.PI * 2800) / sr);
    let b0 = 0, b1 = 0, b2 = 0;
    let lp1 = 0, lp2 = 0;
    for (let i = 0; i < length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.995 * b0 + w * 0.05;
      b1 = 0.96 * b1 + w * 0.12;
      b2 = 0.84 * b2 + w * 0.25;
      const raw = (b0 * 1.2 + b1 * 0.85 + b2 * 0.48) * 0.34;

      // Two-pole ~2800Hz lowpass retains upper formant energy while removing ultrasonic hiss
      lp1 += (raw - lp1) * lpAlpha;
      lp2 += (lp1 - lp2) * lpAlpha;

      // Organic human murmur amplitude modulation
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

  private createPan(panX = 0): StereoPannerNode | GainNode {
    const ctx = this.ctx!;
    const clamped = Math.max(-0.72, Math.min(0.72, panX));
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamped;
      return panner;
    }
    return ctx.createGain();
  }

  private createBus(ctx: AudioContext, panX = 0, reverbAmount = 0.16): AudioNode {
    const pan = this.createPan(panX);
    if (this.masterGain) {
      pan.connect(this.masterGain);
    } else {
      pan.connect(ctx.destination);
    }
    if (reverbAmount > 0 && this.reverbBus) {
      const wet = ctx.createGain();
      wet.gain.value = reverbAmount;
      pan.connect(wet);
      wet.connect(this.reverbBus);
    }
    return pan;
  }

  private startAmbientBed(): void {
    if (!this.ctx || !this.crowdBedBuffer || !this.masterGain || this.ambientStarted) return;
    this.ambientStarted = true;

    const bedGain = this.ctx.createGain();
    bedGain.gain.value = this.muted ? 0 : 0.042;
    bedGain.connect(this.masterGain);
    this.ambientGain = bedGain;

    const configs = [
      { rate: 1.0, freq: 380, q: 1.1, gain: 0.72 },
      { rate: 0.83, freq: 760, q: 1.4, gain: 0.42 },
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
      airLp.frequency.value = 1350;

      const g = this.ctx.createGain();
      g.gain.value = cfg.gain;

      src.connect(formant).connect(airLp).connect(g).connect(bedGain);
      src.start();
      this.ambientSources.push(src);
    });
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (!mute) this.unlock();
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.94, now, 0.05);
      }
      if (this.ambientGain) {
        this.ambientGain.gain.setTargetAtTime(mute ? 0 : 0.042, now, 0.08);
      }
    }
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    if (!this.ambientStarted) this.startAmbientBed();
    return this.ctx;
  }

  /**
   * Distinct Mid-Air Hand-on-Ball Spike Strike (palm leather slap + pressurized hollow ball pop).
   * Intentionally distinct from court floor impact (`playFloorBounce`).
   */
  public playSpike(speedKmh: number, panX = 0): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;
    const power = Math.min(1.22, Math.max(0.55, speedKmh / 82));
    const isHeavy = speedKmh >= 82;
    const pitchJitter = 0.96 + Math.random() * 0.08; // ±4% organic pitch variation
    const bus = this.createBus(ctx, panX, isHeavy ? 0.2 : 0.14);

    // (a) Crisp Palm-on-Leather Smack (18–26ms): bandpass 1750Hz + highshelf + soft-clipping
    const slapDur = isHeavy ? 0.026 : 0.02;
    const slapNoise = ctx.createBufferSource();
    slapNoise.buffer = this.pinkBuffer;
    const slapBp = ctx.createBiquadFilter();
    slapBp.type = 'bandpass';
    slapBp.frequency.setValueAtTime(1750 * pitchJitter, now);
    slapBp.Q.value = 1.15;

    const slapShelf = ctx.createBiquadFilter();
    slapShelf.type = 'highshelf';
    slapShelf.frequency.value = 3100;
    slapShelf.gain.value = 3.5;

    const shaper = ctx.createWaveShaper();
    if (this.softClipCurve) shaper.curve = this.softClipCurve;

    const slapGain = ctx.createGain();
    slapGain.gain.setValueAtTime(0.001, now);
    slapGain.gain.linearRampToValueAtTime(0.56 * power, now + 0.002);
    slapGain.gain.exponentialRampToValueAtTime(0.001, now + slapDur);

    slapNoise
      .connect(slapBp)
      .connect(slapShelf)
      .connect(shaper)
      .connect(slapGain)
      .connect(bus);
    slapNoise.start(now, Math.random() * 1.5);
    slapNoise.stop(now + slapDur + 0.008);

    // (b) Tight Mid-Air Hollow Ball Pop (55–75ms)
    const punch = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(205 * pitchJitter, now);
    punch.frequency.exponentialRampToValueAtTime(68 * pitchJitter, now + 0.062);
    punchGain.gain.setValueAtTime(0.52 * power, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.072);
    punch.connect(punchGain).connect(bus);
    punch.start(now);
    punch.stop(now + 0.078);

    // (c) Short Ball-Shell Resonance Modes (280Hz & 460Hz)
    const modes = [
      { freq: 280, dur: 0.036, gain: 0.16 },
      { freq: 460, dur: 0.03, gain: 0.11 },
    ];
    modes.forEach((m) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(m.freq * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(m.freq * 0.78 * pitchJitter, now + m.dur);
      g.gain.setValueAtTime(m.gain * power, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + m.dur);
      osc.connect(g).connect(bus);
      osc.start(now);
      osc.stop(now + m.dur + 0.006);
    });

    // Tight hand-follow-through thump on heavy spikes (>= 82 km/h)
    if (isHeavy) {
      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(118 * pitchJitter, now);
      thump.frequency.exponentialRampToValueAtTime(52, now + 0.085);
      tGain.gain.setValueAtTime(0.32 * power, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.088);
      thump.connect(tGain).connect(bus);
      thump.start(now);
      thump.stop(now + 0.095);
    }
  }

  private playFloorSampleClip(
    ctx: AudioContext,
    now: number,
    bus: AudioNode,
    gainLevel: number,
    playbackRate: number,
    lowpassHz: number | null = null,
    lowBoostDb = 0
  ): boolean {
    if (!this.floorSampleBuffer) return false;
    const clip = FLOOR_IMPACT_CLIPS[Math.floor(Math.random() * FLOOR_IMPACT_CLIPS.length)];
    const src = ctx.createBufferSource();
    src.buffer = this.floorSampleBuffer;
    src.playbackRate.value = playbackRate;

    const rateAdjustedDur = clip.duration / playbackRate;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gainLevel, now + 0.002);
    g.gain.setValueAtTime(gainLevel, now + Math.max(0.05, rateAdjustedDur - 0.06));
    g.gain.exponentialRampToValueAtTime(0.001, now + rateAdjustedDur);

    let chain: AudioNode = src;
    if (lowBoostDb > 0) {
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'lowshelf';
      shelf.frequency.value = 190;
      shelf.gain.value = lowBoostDb;
      chain.connect(shelf);
      chain = shelf;
    }
    if (lowpassHz !== null) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = lowpassHz;
      chain.connect(lp);
      chain = lp;
    }

    chain.connect(g).connect(bus);
    src.start(now, clip.offset, clip.duration);
    return true;
  }

  /**
   * Court-Floor Impact & Arena Floor-Slam Roar (m/s):
   * - Very light bounce (< 5.5 m/s or post-point bounce): delicate wood tap only
   * - Soft floor hit / gentle tip (5.5 - 14.0 m/s, !forceLoud): distinct soft hollow-ball wood bounce (NO MP3 slam, NO roar)
   * - Medium slam (14.0 - 22.8 m/s, !forceLoud, allowSample): crisp uploaded MP3 impact + medium wood punch & court resonance
   * - Strong slam (forceLoud || (>= 22.8 m/s && allowSample)): weighty MP3 impact + deep sub-boom + warm court roar + shockwave + 42% reverb
   */
  public playFloorBounce(
    impactSpeed: number,
    forceLoud = false,
    panX = 0,
    allowSample = true
  ): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;
    const pitchJitter = 0.97 + Math.random() * 0.06; // ±3% pitch variation

    // 1. Very light tap (< 5.5 m/s, !forceLoud): delicate wood bounce only
    if (!forceLoud && impactSpeed < 5.5) {
      const scale = Math.max(0.18, Math.min(0.42, impactSpeed / 5.5));
      const bus = this.createBus(ctx, panX, 0.06);

      const snap = ctx.createBufferSource();
      snap.buffer = this.pinkBuffer;
      const snapBp = ctx.createBiquadFilter();
      snapBp.type = 'bandpass';
      snapBp.frequency.setValueAtTime(980 * pitchJitter, now);
      snapBp.Q.value = 1.0;
      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(0.16 * scale, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.01);
      snap.connect(snapBp).connect(snapGain).connect(bus);
      snap.start(now, Math.random() * 1.5);
      snap.stop(now + 0.016);

      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(145 * pitchJitter, now);
      thud.frequency.exponentialRampToValueAtTime(78 * pitchJitter, now + 0.05);
      thudGain.gain.setValueAtTime(0.24 * scale, now);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.054);
      thud.connect(thudGain).connect(bus);
      thud.start(now);
      thud.stop(now + 0.06);
      return;
    }

    // 2. Soft floor hit / gentle drop / secondary post-point bounce (< 14.0 m/s or !allowSample):
    // Completely distinct lightweight hollow-ball-on-wood bounce (NO MP3 slam, NO roar)
    if (!forceLoud && (!allowSample || impactSpeed < 14.0)) {
      const clampedSpd = Math.min(14.0, Math.max(5.5, impactSpeed));
      const t = (clampedSpd - 5.5) / 8.5;
      const scale = 0.45 + t * 0.3;
      const bus = this.createBus(ctx, panX, 0.1);

      // Soft rubber-leather touch (NO harsh snap)
      const tap = ctx.createBufferSource();
      tap.buffer = this.pinkBuffer;
      const tapBp = ctx.createBiquadFilter();
      tapBp.type = 'bandpass';
      tapBp.frequency.setValueAtTime((820 + t * 200) * pitchJitter, now);
      tapBp.Q.value = 1.0;
      const tapGain = ctx.createGain();
      tapGain.gain.setValueAtTime(0.26 * scale, now);
      tapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.012);
      tap.connect(tapBp).connect(tapGain).connect(bus);
      tap.start(now, Math.random() * 1.5);
      tap.stop(now + 0.018);

      // Gentle hollow ball bounce on wood (0.085s, NO sub-boom, NO floor roar)
      const bounce = ctx.createOscillator();
      const bounceGain = ctx.createGain();
      bounce.type = 'sine';
      bounce.frequency.setValueAtTime(168 * pitchJitter, now);
      bounce.frequency.exponentialRampToValueAtTime(74 * pitchJitter, now + 0.082);
      bounceGain.gain.setValueAtTime(0.36 * scale, now);
      bounceGain.gain.exponentialRampToValueAtTime(0.001, now + 0.088);
      bounce.connect(bounceGain).connect(bus);
      bounce.start(now);
      bounce.stop(now + 0.095);

      const woodLp = ctx.createBiquadFilter();
      woodLp.type = 'lowpass';
      woodLp.frequency.value = 250;
      const wood = ctx.createOscillator();
      const woodGain = ctx.createGain();
      wood.type = 'triangle';
      wood.frequency.setValueAtTime(192 * pitchJitter, now);
      wood.frequency.exponentialRampToValueAtTime(96 * pitchJitter, now + 0.06);
      woodGain.gain.setValueAtTime(0.16 * scale, now);
      woodGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      wood.connect(woodLp).connect(woodGain).connect(bus);
      wood.start(now);
      wood.stop(now + 0.072);
      return;
    }

    // 3. Medium slam (14.0 <= impactSpeed < 22.8 m/s, !forceLoud)
    if (!forceLoud && impactSpeed < 22.8) {
      const t = Math.max(0, Math.min(1, (impactSpeed - 14.0) / 8.8));
      const scale = 0.8 + t * 0.22;
      const bus = this.createBus(ctx, panX, 0.26);

      const usedSample = this.playFloorSampleClip(
        ctx,
        now,
        bus,
        0.78 * scale,
        1.02 * pitchJitter,
        null,
        2.5
      );

      if (!usedSample) {
        const snap = ctx.createBufferSource();
        snap.buffer = this.pinkBuffer;
        const snapBp = ctx.createBiquadFilter();
        snapBp.type = 'bandpass';
        snapBp.frequency.setValueAtTime((1260 + t * 300) * pitchJitter, now);
        snapBp.Q.value = 1.15;
        const snapGain = ctx.createGain();
        snapGain.gain.setValueAtTime(0.46 * scale, now);
        snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
        snap.connect(snapBp).connect(snapGain).connect(bus);
        snap.start(now, Math.random() * 1.5);
        snap.stop(now + 0.022);
      }

      // Medium wood floor punch + warm court resonance
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(142 * pitchJitter, now);
      sub.frequency.exponentialRampToValueAtTime(48 * pitchJitter, now + 0.19);
      subGain.gain.setValueAtTime(0.48 * scale, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      sub.connect(subGain).connect(bus);
      sub.start(now);
      sub.stop(now + 0.21);

      const harmLp = ctx.createBiquadFilter();
      harmLp.type = 'lowpass';
      harmLp.frequency.value = 260;
      const harm = ctx.createOscillator();
      const harmGain = ctx.createGain();
      harm.type = 'triangle';
      harm.frequency.setValueAtTime(175 * pitchJitter, now);
      harm.frequency.exponentialRampToValueAtTime(72 * pitchJitter, now + 0.175);
      harmGain.gain.setValueAtTime(0.3 * scale, now);
      harmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.185);
      harm.connect(harmLp).connect(harmGain).connect(bus);
      harm.start(now);
      harm.stop(now + 0.195);
      return;
    }

    // 4. Strong Court-Slam & Arena Roar (forceLoud === true || impactSpeed >= 22.8 m/s, scaling to 34 m/s)
    const hardProgress = Math.max(0, Math.min(1, (Math.max(impactSpeed, 22.8) - 22.8) / 11.2));
    const scale = 1.04 + hardProgress * 0.24;
    const subDur = 0.34 + hardProgress * 0.08; // 0.34s – 0.42s
    const bus = this.createBus(ctx, panX, 0.42);

    // (a) Real floor-impact sample pitched slightly down for heavyweight slam authority
    const sampleRate = (0.94 - hardProgress * 0.04) * pitchJitter;
    const usedSample = this.playFloorSampleClip(
      ctx,
      now,
      bus,
      1.04 * scale,
      sampleRate,
      null,
      4.5
    );

    if (!usedSample) {
      const snap = ctx.createBufferSource();
      snap.buffer = this.pinkBuffer;
      const snapBp = ctx.createBiquadFilter();
      snapBp.type = 'bandpass';
      snapBp.frequency.setValueAtTime(1380 * pitchJitter, now);
      snapBp.Q.value = 1.1;
      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(0.58 * scale, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);
      snap.connect(snapBp).connect(snapGain).connect(bus);
      snap.start(now, Math.random() * 1.5);
      snap.stop(now + 0.022);
    }

    // (b) Deep Chest-Punch Sub-Boom (sine 150Hz -> 38Hz over 0.34s–0.42s)
    const subPunch = ctx.createOscillator();
    const subGain = ctx.createGain();
    subPunch.type = 'sine';
    subPunch.frequency.setValueAtTime(150 * pitchJitter, now);
    subPunch.frequency.exponentialRampToValueAtTime(38 * pitchJitter, now + subDur * 0.92);
    subGain.gain.setValueAtTime(0.78 * scale, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + subDur);
    subPunch.connect(subGain).connect(bus);
    subPunch.start(now);
    subPunch.stop(now + subDur + 0.01);

    // (c) Warm Wooden Court Roar (dominant triangle + gentle lowpassed sawtooth, 0.30s)
    const harmLp = ctx.createBiquadFilter();
    harmLp.type = 'lowpass';
    harmLp.frequency.value = 235;
    const shaper = ctx.createWaveShaper();
    if (this.softClipCurve) shaper.curve = this.softClipCurve;
    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.001, now);
    harmGain.gain.linearRampToValueAtTime(0.62 * scale, now + 0.006);
    harmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    harmLp.connect(shaper).connect(harmGain).connect(bus);

    const harmTri = ctx.createOscillator();
    const triMix = ctx.createGain();
    triMix.gain.value = 0.85;
    harmTri.type = 'triangle';
    harmTri.frequency.setValueAtTime(115 * pitchJitter, now);
    harmTri.frequency.exponentialRampToValueAtTime(44 * pitchJitter, now + 0.28);
    harmTri.connect(triMix).connect(harmLp);
    harmTri.start(now);
    harmTri.stop(now + 0.31);

    const harmSaw = ctx.createOscillator();
    const sawMix = ctx.createGain();
    sawMix.gain.value = 0.35;
    harmSaw.type = 'sawtooth';
    harmSaw.frequency.setValueAtTime(114.5 * pitchJitter, now);
    harmSaw.frequency.exponentialRampToValueAtTime(44 * pitchJitter, now + 0.28);
    harmSaw.connect(sawMix).connect(harmLp);
    harmSaw.start(now);
    harmSaw.stop(now + 0.31);

    // (d) Gymnasium Floor Shockwave (pink noise -> bandpass 340Hz -> 95Hz, Q=1.25 over 0.25s)
    const quake = ctx.createBufferSource();
    quake.buffer = this.pinkBuffer;
    const quakeBp = ctx.createBiquadFilter();
    quakeBp.type = 'bandpass';
    quakeBp.Q.value = 1.25;
    quakeBp.frequency.setValueAtTime(340 * pitchJitter, now);
    quakeBp.frequency.exponentialRampToValueAtTime(95 * pitchJitter, now + 0.24);
    const quakeGain = ctx.createGain();
    quakeGain.gain.setValueAtTime(0.001, now);
    quakeGain.gain.linearRampToValueAtTime(0.45 * scale, now + 0.008);
    quakeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    quake.connect(quakeBp).connect(quakeGain).connect(bus);
    quake.start(now, Math.random() * 1.5);
    quake.stop(now + 0.26);
  }

  public playMonsterFloorSlam(speedKmh: number, panX = 0): void {
    this.playFloorBounce(Math.max(12.5, speedKmh / 6.5), true, panX);
  }

  public playBump(hardDeflect = false, panX = 0): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;
    const bus = this.createBus(ctx, panX, hardDeflect ? 0.18 : 0.13);

    // Elastic rubber body (195Hz -> 82Hz in 0.055s)
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(195, now);
    body.frequency.exponentialRampToValueAtTime(82, now + 0.055);
    bodyGain.gain.setValueAtTime(hardDeflect ? 0.42 : 0.32, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.062);
    body.connect(bodyGain).connect(bus);
    body.start(now);
    body.stop(now + 0.068);

    // Very short forearm skin/fabric impact (15ms bandpass 950Hz)
    const contact = ctx.createBufferSource();
    contact.buffer = this.pinkBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 950;
    bp.Q.value = 1.2;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.22, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);
    contact.connect(bp).connect(cGain).connect(bus);
    contact.start(now, Math.random() * 1.5);
    contact.stop(now + 0.022);

    if (hardDeflect) {
      // Extra low-mid weight & crisp slap when absorbing a heavy spike
      const weight = ctx.createOscillator();
      const wGain = ctx.createGain();
      weight.type = 'sine';
      weight.frequency.setValueAtTime(140, now);
      weight.frequency.exponentialRampToValueAtTime(58, now + 0.085);
      wGain.gain.setValueAtTime(0.36, now);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      weight.connect(wGain).connect(bus);
      weight.start(now);
      weight.stop(now + 0.095);

      const slap = ctx.createBufferSource();
      slap.buffer = this.pinkBuffer;
      const slapBp = ctx.createBiquadFilter();
      slapBp.type = 'bandpass';
      slapBp.frequency.value = 1450;
      slapBp.Q.value = 1.1;
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.28, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
      slap.connect(slapBp).connect(sGain).connect(bus);
      slap.start(now, Math.random() * 1.5);
      slap.stop(now + 0.028);
    }
  }

  public playSet(panX = 0): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;
    const bus = this.createBus(ctx, panX, 0.12);

    // Crisp 10-fingertip tap (16ms bandpass 1550Hz)
    const tip = ctx.createBufferSource();
    tip.buffer = this.pinkBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1550;
    bp.Q.value = 1.25;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.18, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.017);
    tip.connect(bp).connect(nGain).connect(bus);
    tip.start(now, Math.random() * 1.5);
    tip.stop(now + 0.022);

    // Very light short membrane lift (230Hz -> 165Hz, 32ms at low gain 0.12)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(230, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.032);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.034);
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playBlock(panX = 0): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;
    const bus = this.createBus(ctx, panX, 0.22);

    // Double-transient (~10ms apart: firm hand stop + shell rebound)
    const hits = [
      { offset: 0, f0: 240, f1: 78, dur: 0.07, bodyGain: 0.44, slapGain: 0.36 },
      { offset: 0.01, f0: 205, f1: 86, dur: 0.055, bodyGain: 0.25, slapGain: 0.2 },
    ];

    hits.forEach((h) => {
      const t = now + h.offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(h.f0, t);
      osc.frequency.exponentialRampToValueAtTime(h.f1, t + h.dur);
      gain.gain.setValueAtTime(h.bodyGain, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + h.dur + 0.005);
      osc.connect(gain).connect(bus);
      osc.start(t);
      osc.stop(t + h.dur + 0.01);

      const slap = ctx.createBufferSource();
      slap.buffer = this.pinkBuffer!;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1750;
      bp.Q.value = 1.1;
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(h.slapGain, t);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
      slap.connect(bp).connect(sGain).connect(bus);
      slap.start(t, Math.random() * 1.5);
      slap.stop(t + 0.032);
    });
  }

  public playNetHit(intensity = 1, isTape = false, panX = 0): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;
    const vol = Math.min(1, Math.max(0.22, intensity));
    const bus = this.createBus(ctx, panX, isTape ? 0.18 : 0.14);

    if (isTape) {
      // Top cable tape tension twang (165Hz -> 72Hz, 0.11s) + 1300Hz crisp transient (20ms)
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.11);
      g.gain.setValueAtTime(0.28 * vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.115);
      osc.connect(g).connect(bus);
      osc.start(now);
      osc.stop(now + 0.125);

      const snap = ctx.createBufferSource();
      snap.buffer = this.pinkBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1300;
      bp.Q.value = 1.3;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.22 * vol, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
      snap.connect(bp).connect(nGain).connect(bus);
      snap.start(now, Math.random() * 1.5);
      snap.stop(now + 0.028);
    } else {
      // Nylon mesh rustle (bandpass 1850Hz & 850Hz, 0.085s, minimal low end)
      const bands = [
        { freq: 1850, q: 1.8, gain: 0.18 },
        { freq: 850, q: 1.5, gain: 0.14 },
      ];
      bands.forEach((b) => {
        const noise = ctx.createBufferSource();
        noise.buffer = this.pinkBuffer!;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = b.freq;
        bp.Q.value = b.q;
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(b.gain * vol, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        noise.connect(bp).connect(nGain).connect(bus);
        noise.start(now, Math.random() * 1.5);
        noise.stop(now + 0.095);
      });
    }
  }

  public playDiveSlide(panX = 0): void {
    const ctx = this.ready();
    if (!ctx || !this.pinkBuffer) return;
    const now = ctx.currentTime;
    const bus = this.createBus(ctx, panX, 0.16);

    // 1. Rubber sneaker squeak: Pink noise -> resonant bandpass (Q=20) sweeping 2350 -> 2950 -> 2100Hz
    const squeak = ctx.createBufferSource();
    squeak.buffer = this.pinkBuffer;
    const resBp = ctx.createBiquadFilter();
    resBp.type = 'bandpass';
    resBp.Q.value = 20;
    resBp.frequency.setValueAtTime(2350, now);
    resBp.frequency.exponentialRampToValueAtTime(2950, now + 0.036);
    resBp.frequency.exponentialRampToValueAtTime(2100, now + 0.085);

    const sqGain = ctx.createGain();
    sqGain.gain.setValueAtTime(0.001, now);
    sqGain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    sqGain.gain.exponentialRampToValueAtTime(0.001, now + 0.088);
    squeak.connect(resBp).connect(sqGain).connect(bus);
    squeak.start(now, Math.random() * 1.5);
    squeak.stop(now + 0.095);

    // 2. Body floor slide (lowpass 380Hz noise, 0.18s)
    const slide = ctx.createBufferSource();
    slide.buffer = this.pinkBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(380, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 0.18);

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.005, now);
    sGain.gain.linearRampToValueAtTime(0.2, now + 0.025);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.185);
    slide.connect(lp).connect(sGain).connect(bus);
    slide.start(now, Math.random() * 1.5);
    slide.stop(now + 0.195);

    // 3. Soft chest/hip floor thump (95Hz -> 48Hz, 0.07s)
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(95, now + 0.015);
    thump.frequency.exponentialRampToValueAtTime(48, now + 0.085);
    tGain.gain.setValueAtTime(0.24, now + 0.015);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    thump.connect(tGain).connect(bus);
    thump.start(now + 0.015);
    thump.stop(now + 0.096);
  }

  private triggerWhistleBlast(ctx: AudioContext, startTime: number, dur: number): void {
    const bus = this.createBus(ctx, 0, 0.28);

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.001, startTime);
    envGain.gain.linearRampToValueAtTime(0.11, startTime + 0.018);
    envGain.gain.setValueAtTime(0.11, startTime + Math.max(0.03, dur - 0.04));
    envGain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    // AM modulation stage for realistic pea-whistle warble
    const amGain = ctx.createGain();
    amGain.gain.value = 0.85;
    amGain.connect(envGain).connect(bus);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(2780, startTime);
    osc2.frequency.setValueAtTime(2910, startTime);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(36, startTime);

    const fmDepth1 = ctx.createGain();
    fmDepth1.gain.value = 82;
    const fmDepth2 = ctx.createGain();
    fmDepth2.gain.value = 76;
    const amDepth = ctx.createGain();
    amDepth.gain.value = 0.18;

    lfo.connect(fmDepth1).connect(osc1.frequency);
    lfo.connect(fmDepth2).connect(osc2.frequency);
    lfo.connect(amDepth).connect(amGain.gain);

    osc1.connect(amGain);
    osc2.connect(amGain);

    // Air breath layer (pink noise -> bandpass 3400Hz Q=1.5)
    if (this.pinkBuffer) {
      const air = ctx.createBufferSource();
      air.buffer = this.pinkBuffer;
      const airBp = ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.value = 3400;
      airBp.Q.value = 1.5;
      const airGain = ctx.createGain();
      airGain.gain.value = 0.42;
      air.connect(airBp).connect(airGain).connect(envGain);
      air.start(startTime, Math.random() * 1.2);
      air.stop(startTime + dur + 0.01);
    }

    lfo.start(startTime);
    osc1.start(startTime);
    osc2.start(startTime);
    lfo.stop(startTime + dur + 0.015);
    osc1.stop(startTime + dur + 0.015);
    osc2.stop(startTime + dur + 0.015);
  }

  public playWhistle(kind: 'point' | 'set_win', delaySec = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime + Math.max(0, delaySec);

    if (kind === 'set_win') {
      // Standard referee double-blast: short 0.16s + 0.08s gap + long 0.48s
      this.triggerWhistleBlast(ctx, now, 0.16);
      this.triggerWhistleBlast(ctx, now + 0.24, 0.48);
    } else {
      this.triggerWhistleBlast(ctx, now, 0.24);
    }
  }

  /**
   * Real Human Vocal Formant "OOOOH!" gasp (crowd murmur + subtle collective glottal hum)
   */
  public playCrowdOoh(): void {
    const ctx = this.ready();
    if (!ctx || !this.crowdBedBuffer) return;
    const now = ctx.currentTime;
    const bus = this.createBus(ctx, 0, 0.18);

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

      const airLp = ctx.createBiquadFilter();
      airLp.type = 'lowpass';
      airLp.frequency.value = 2100;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(fm.gain, now + 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

      src.connect(bp).connect(airLp).connect(g).connect(bus);
      src.start(now, Math.random() * 2.0);
      src.stop(now + 0.46);

      // Gentle collective glottal hum (145Hz, 195Hz, 255Hz sawtooths at very low gain)
      if (idx === 0) {
        [145, 195, 255].forEach((f) => {
          const hum = ctx.createOscillator();
          hum.type = 'sawtooth';
          hum.frequency.setValueAtTime(f * (0.98 + Math.random() * 0.04), now);
          hum.frequency.linearRampToValueAtTime(f * 1.06, now + 0.22);
          const hGain = ctx.createGain();
          hGain.gain.value = 0.015;
          hum.connect(hGain).connect(bp);
          hum.start(now);
          hum.stop(now + 0.45);
        });
      }
    });
  }

  /**
   * Authentic Stadium Crowd Cheer: Multi-Formant Human Vocal Choir + Glottal Hum
   * + Background & Burst Applause + Team Cadence (Claps vs Felt-Mallet Bass Drum).
   */
  public playTeamFanCheer(
    team: TeamId,
    intensity: CheerIntensity,
    delaySec = 0
  ): void {
    const ctx = this.ready();
    if (!ctx || !this.crowdBedBuffer || !this.pinkBuffer) return;
    const now = ctx.currentTime + Math.max(0, delaySec);
    const bus = this.createBus(ctx, 0, 0.18);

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

    // 1. Multi-Formant Human Vocal Crowd Swell ("YAAAAY / HOOO!") + Collective Glottal Hum
    const vocalFormants = [
      { fStart: team === 'A' ? 460 : 410, fPeak: team === 'A' ? 640 : 570, q: 2.0, gain: 0.24, rate: 1.04 },
      { fStart: team === 'A' ? 980 : 860, fPeak: team === 'A' ? 1280 : 1140, q: 2.3, gain: 0.16, rate: 0.91 },
      { fStart: 1750, fPeak: 2050, q: 2.6, gain: 0.08, rate: 1.12 },
    ];

    vocalFormants.forEach((fm, idx) => {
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
      airDamp.frequency.value = 2100;

      const g = ctx.createGain();
      const targetGain = fm.gain * peakScale;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(targetGain, now + 0.12);
      g.gain.setValueAtTime(targetGain * 0.88, now + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(bp).connect(airDamp).connect(g).connect(bus);
      src.start(now, Math.random() * 2.5);
      src.stop(now + dur + 0.05);

      // Subtle collective glottal hum routed through the same formant chain
      if (idx < 2) {
        [145, 195, 255].forEach((f) => {
          const hum = ctx.createOscillator();
          hum.type = 'sawtooth';
          const detune = (team === 'A' ? 1.03 : 0.97) * (0.985 + Math.random() * 0.03);
          hum.frequency.setValueAtTime(f * detune, now);
          hum.frequency.linearRampToValueAtTime(f * detune * 1.05, now + 0.25);
          const hGain = ctx.createGain();
          hGain.gain.value = 0.014;
          hum.connect(hGain).connect(bp);
          hum.start(now);
          hum.stop(now + dur + 0.04);
        });
      }
    });

    // 2. Dense Underlying Applause Bed + Compact Individual Claps
    const clapBed = ctx.createBufferSource();
    clapBed.buffer = this.pinkBuffer;
    clapBed.loop = true;
    const bedBp = ctx.createBiquadFilter();
    bedBp.type = 'bandpass';
    bedBp.frequency.value = 1350;
    bedBp.Q.value = 0.75;
    const bedLp = ctx.createBiquadFilter();
    bedLp.type = 'lowpass';
    bedLp.frequency.value = 2400;
    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.001, now);
    bedGain.gain.linearRampToValueAtTime(0.065 * peakScale, now + 0.14);
    bedGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.95);
    clapBed.connect(bedBp).connect(bedLp).connect(bedGain).connect(bus);
    clapBed.start(now, Math.random() * 1.5);
    clapBed.stop(now + dur);

    const clapCount =
      intensity === 'match_win'
        ? 22
        : intensity === 'set_win'
          ? 16
          : intensity === 'impressive'
            ? 12
            : 8;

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
      const amp = (0.048 + Math.random() * 0.04) * peakScale * (1 - progress * 0.45);
      cg.gain.setValueAtTime(0.001, t);
      cg.gain.linearRampToValueAtTime(amp, t + 0.004);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.032);

      clap.connect(bp).connect(airLp).connect(cg).connect(bus);
      clap.start(t, Math.random() * 1.5);
      clap.stop(t + 0.038);
    }

    // 3. Team Fan Signature (Synchronized Claps for Team A / Felt-Mallet Drum for Team B)
    if (team === 'A') {
      const cadence =
        intensity === 'match_win' || intensity === 'set_win'
          ? [0.15, 0.34, 0.52, 0.62, 0.72]
          : [0.15, 0.35, 0.54];
      cadence.forEach((offset) => {
        for (let h = 0; h < 3; h++) {
          const t = now + offset + (Math.random() - 0.5) * 0.016;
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
          src.connect(bp).connect(g).connect(bus);
          src.start(t, Math.random());
          src.stop(t + 0.04);
        }
      });
    } else {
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
        membrane.connect(mGain).connect(bus);
        membrane.start(t);
        membrane.stop(t + 0.19);

        const felt = ctx.createBufferSource();
        felt.buffer = this.pinkBuffer!;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 380;
        const fGain = ctx.createGain();
        fGain.gain.setValueAtTime(0.16 * peakScale, t);
        fGain.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
        felt.connect(lp).connect(fGain).connect(bus);
        felt.start(t, Math.random());
        felt.stop(t + 0.03);
      });
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.ambientSources.forEach((src) => {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already-stopped source errors
      }
    });
    this.ambientSources = [];
    this.ambientStarted = false;

    [this.ambientGain, this.reverbBus, this.convolver, this.masterGain, this.compressor].forEach(
      (node) => {
        if (node) {
          try {
            node.disconnect();
          } catch {
            // Ignore disconnect errors during teardown
          }
        }
      }
    );
    this.ambientGain = null;
    this.reverbBus = null;
    this.convolver = null;
    this.masterGain = null;
    this.compressor = null;
    this.pinkBuffer = null;
    this.crowdBedBuffer = null;
    this.floorSampleBuffer = null;
    this.floorSampleLoading = false;
    this.softClipCurve = null;

    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
