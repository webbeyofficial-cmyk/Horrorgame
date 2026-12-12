export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private radioGain: GainNode | null = null;
  private radioFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;

  private muted: boolean;
  private initialized = false;
  private heartbeatAccum = 0;
  private bellTimer = 22;
  private crankSoundTimer = 0;
  private stalkerBreathTimer = 1.6;
  private stalkerStepTimer = 0.8;
  private injuredBreathTimer = 1.4;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.74;
    this.masterGain.connect(this.ctx.destination);

    // Pre-build brown/pink noise buffer (wind, footsteps, thunder, breath)
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const brown = this.noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      brown[i] = lastOut * 3.4;
    }

    // Pre-build crisp white noise buffer (heavy rain, radio static, glass shatter)
    this.whiteNoiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const whiteData = this.whiteNoiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }

    // 1. Continuous nocturnal wind bed
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 300;
    this.windFilter.Q.value = 2.4;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.12;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();

    // 2. Continuous heavy rainfall bed (muffles dynamically indoors!)
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.whiteNoiseBuffer;
    rainSrc.loop = true;
    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'bandpass';
    this.rainFilter.frequency.value = 2200;
    this.rainFilter.Q.value = 0.65;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.08;
    rainSrc.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();

    // 3. Handheld Emergency Radio Static bed (ramps up as Stalker nears within 34m)
    const radioSrc = this.ctx.createBufferSource();
    radioSrc.buffer = this.whiteNoiseBuffer;
    radioSrc.loop = true;
    this.radioFilter = this.ctx.createBiquadFilter();
    this.radioFilter.type = 'bandpass';
    this.radioFilter.frequency.value = 1850;
    this.radioFilter.Q.value = 3.2;
    this.radioGain = this.ctx.createGain();
    this.radioGain.gain.value = 0.0001;
    radioSrc.connect(this.radioFilter);
    this.radioFilter.connect(this.radioGain);
    this.radioGain.connect(this.masterGain);
    radioSrc.start();

    // 4. Subtle sub-bass tension drone
    const droneOsc = this.ctx.createOscillator();
    droneOsc.type = 'sawtooth';
    droneOsc.frequency.value = 44;
    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 90;
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.025;
    droneOsc.connect(droneFilter);
    droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);
    droneOsc.start();

    this.initialized = true;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.74, this.ctx.currentTime, 0.04);
    }
  }

  public setPaused(paused: boolean): void {
    if (!this.ctx) return;
    if (paused && this.ctx.state === 'running') {
      void this.ctx.suspend();
    } else if (!paused && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public updateAmbience(
    dt: number,
    elapsed: number,
    dangerIntensity: number,
    radioSignal: number,
    isIndoors: boolean,
    bleeding: boolean,
    holdingBreath: boolean,
    stalkerDist: number,
    stalkerPan: number,
    stalkerMoving: boolean,
    stalkerChasing: boolean,
    cranking: boolean,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Wind gust modulation (muffled indoors)
    if (this.windFilter && this.windGain) {
      const gust = 0.5 + 0.5 * Math.sin(elapsed * 0.27) * Math.cos(elapsed * 0.13);
      this.windFilter.frequency.setTargetAtTime(isIndoors ? 170 + gust * 90 : 240 + gust * 320, now, 0.25);
      this.windGain.gain.setTargetAtTime(isIndoors ? 0.055 : 0.1 + gust * 0.08, now, 0.25);
    }

    // Rainstorm bed (crisp outside, deep roof-patter muffle inside houses/chapel)
    if (this.rainFilter && this.rainGain) {
      this.rainFilter.frequency.setTargetAtTime(isIndoors ? 560 : 2100, now, 0.18);
      this.rainGain.gain.setTargetAtTime(isIndoors ? 0.036 : 0.09, now, 0.18);
    }

    // Emergency Radio Static crackle when Stalker approaches
    if (this.radioGain && this.radioFilter) {
      const stutter =
        radioSignal > 0.05
          ? (Math.sin(elapsed * 37) * Math.cos(elapsed * 13) > -0.35 ? 1 : 0.22)
          : 0;
      const targetRadio = radioSignal * radioSignal * 0.11 * stutter;
      this.radioGain.gain.setTargetAtTime(Math.max(0.0001, targetRadio), now, 0.05);
      this.radioFilter.frequency.setTargetAtTime(1400 + radioSignal * 1200, now, 0.08);
    }

    // Sub-drone swells with Stalker proximity
    if (this.droneGain) {
      this.droneGain.gain.setTargetAtTime(0.02 + dangerIntensity * 0.15, now, 0.18);
    }

    // Distant haunted chapel bell toll
    this.bellTimer -= dt;
    if (this.bellTimer <= 0) {
      this.bellTimer = 36 + Math.random() * 26;
      this.playChapelBell();
    }

    // Dynamic player heartbeat
    if (dangerIntensity > 0.12 || bleeding) {
      const intensity = Math.max(dangerIntensity, bleeding ? 0.35 : 0);
      const interval = 1.05 - intensity * 0.62;
      this.heartbeatAccum += dt;
      if (this.heartbeatAccum >= interval) {
        this.heartbeatAccum = 0;
        this.playHeartbeat(0.14 + intensity * 0.52);
      }
    } else {
      this.heartbeatAccum = 0;
    }

    // Audible ragged player breathing when injured (silenced if holding breath!)
    if (bleeding && !holdingBreath) {
      this.injuredBreathTimer -= dt;
      if (this.injuredBreathTimer <= 0) {
        this.injuredBreathTimer = 1.55 + Math.random() * 0.45;
        this.playPlayerRaggedBreath();
      }
    }

    // Relay manual crank clanks
    if (cranking) {
      this.crankSoundTimer -= dt;
      if (this.crankSoundTimer <= 0) {
        this.crankSoundTimer = 0.42;
        this.playCrankClank();
      }
    } else {
      this.crankSoundTimer = 0;
    }

    // Spatial Stalker footsteps & raspy breathing
    if (stalkerDist < 42) {
      const atten = Math.max(0, 1 - stalkerDist / 42);
      const gain = atten * atten;

      if (stalkerMoving) {
        this.stalkerStepTimer -= dt;
        if (this.stalkerStepTimer <= 0) {
          this.stalkerStepTimer = stalkerChasing ? 0.33 : 0.76;
          this.playStalkerFootstep(gain * (stalkerChasing ? 0.88 : 0.56), stalkerPan);
        }
      }

      this.stalkerBreathTimer -= dt;
      if (this.stalkerBreathTimer <= 0) {
        this.stalkerBreathTimer = stalkerChasing ? 1.05 : 2.35 + Math.random() * 1.25;
        this.playStalkerBreath(gain * 0.5, stalkerPan);
      }
    }
  }

  public playThunder(intensity = 0.85): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(62, now + 3.2);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.55 * intensity, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.18 * intensity, now + 0.75);
    gain.gain.linearRampToValueAtTime(0.28 * intensity, now + 1.15);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 3.6);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 3.7);
  }

  public playDoorCreak(open: boolean, violent = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(open ? 145 : 195, now);
    osc.frequency.linearRampToValueAtTime(open ? 235 : 112, now + (violent ? 0.24 : 0.45));

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = violent ? 420 : 620;
    filter.Q.value = violent ? 2.0 : 6.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(violent ? 0.36 : 0.14, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (violent ? 0.32 : 0.48));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.52);

    // Wood latch thump
    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(violent ? 120 : 92, now + (violent ? 0.02 : 0.22));
    thump.frequency.exponentialRampToValueAtTime(34, now + (violent ? 0.18 : 0.34));
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(violent ? 0.42 : 0.14, now + (violent ? 0.02 : 0.22));
    tg.gain.exponentialRampToValueAtTime(0.001, now + (violent ? 0.2 : 0.36));
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now + (violent ? 0.02 : 0.22));
    thump.stop(now + 0.38);
  }

  public playBottleShatter(distance = 8): void {
    if (!this.ctx || !this.masterGain || !this.whiteNoiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const atten = Math.max(0.1, 1 - distance / 55);

    // High crystalline burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3400;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.45 * atten, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, 0, 0.38);

    // Scattering glass tinks
    [2950, 3820, 4640, 5210].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq + Math.random() * 450;
      const g = this.ctx.createGain();
      const t0 = now + i * 0.045;
      g.gain.setValueAtTime(0.11 * atten, t0);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.14);
    });
  }

  public playBandageWrap(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1250;
    filter.Q.value = 1.5;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.18);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.55);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.9);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, 0.2, 1.5);
  }

  public playBreathGasp(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.linearRampToValueAtTime(980, now + 0.25);
    filter.Q.value = 2.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, 0.1, 0.45);
  }

  public playPaperRustle(): void {
    if (!this.ctx || !this.masterGain || !this.whiteNoiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600;
    filter.Q.value = 2.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random(), 0.24);
  }

  public playLandThud(intensity = 0.7): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(96, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playFootstep(surface: 'dirt' | 'asphalt' | 'stone' | 'wood', intensity: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    if (surface === 'asphalt' || surface === 'stone') {
      filter.frequency.value = 980 + Math.random() * 280;
      filter.Q.value = 1.6;
    } else if (surface === 'wood') {
      filter.frequency.value = 410 + Math.random() * 140;
      filter.Q.value = 2.6;
    } else {
      filter.frequency.value = 540 + Math.random() * 220;
      filter.Q.value = 1.2;
    }

    const gain = this.ctx.createGain();
    const peak = Math.min(0.34, 0.07 + intensity * 0.22);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.2, 0.15);
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 1480 : 1020, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.035);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public playFlareIgnite(): void {
    if (!this.ctx || !this.masterGain || !this.whiteNoiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1750, now);
    filter.frequency.exponentialRampToValueAtTime(920, now + 0.55);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.35, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, 0, 1.25);
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.09);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playRelayPowered(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(75, now);
    osc.frequency.exponentialRampToValueAtTime(185, now + 0.65);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.45);
  }

  public playExtractionSiren(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.linearRampToValueAtTime(156, now + 1.4);
    osc.frequency.linearRampToValueAtTime(112, now + 3.1);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.5);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 3.4);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 3.5);
  }

  public playStalkerAlert(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(215, now);
    osc1.frequency.exponentialRampToValueAtTime(76, now + 0.72);
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(222, now);
    osc2.frequency.exponentialRampToValueAtTime(62, now + 0.72);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 460;
    filter.Q.value = 2.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.38, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.88);
    osc2.stop(now + 0.88);
  }

  public playStalkerRecoil(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.5);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 680;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  public playCaughtImpact(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(148, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.85);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  private playPlayerRaggedBreath(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 720;
    filter.Q.value = 3.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random(), 0.7);
  }

  private playCrankClank(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(190 + Math.random() * 55, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.08);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  private playHeartbeat(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const beat = (offset: number, amp: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(62, now + offset);
      osc.frequency.exponentialRampToValueAtTime(32, now + offset + 0.14);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(amp, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    };
    beat(0, volume);
    beat(0.18, volume * 0.65);
  }

  private playChapelBell(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const partials = [164.8, 329.6, 402.0, 523.0];
    partials.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      const amp = 0.042 / (idx + 1);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.2 - idx * 0.5);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 4.4);
    });
  }

  private playStalkerFootstep(volume: number, pan: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.masterGain);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(86, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
    const gOsc = this.ctx.createGain();
    gOsc.gain.setValueAtTime(volume * 0.62, now);
    gOsc.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gOsc);
    gOsc.connect(panner);
    osc.start(now);
    osc.stop(now + 0.18);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 640;
    const gNoise = this.ctx.createGain();
    gNoise.gain.setValueAtTime(volume * 0.35, now);
    gNoise.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(filter);
    filter.connect(gNoise);
    gNoise.connect(panner);
    src.start(now, Math.random(), 0.16);
  }

  private playStalkerBreath(volume: number, pan: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.masterGain);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(380, now);
    filter.frequency.linearRampToValueAtTime(240, now + 0.7);
    filter.Q.value = 4.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    src.start(now, Math.random() * 0.8, 0.9);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}
