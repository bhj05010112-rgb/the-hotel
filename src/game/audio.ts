class ShaftAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private cartOsc: OscillatorNode | null = null;
  private cartGain: GainNode | null = null;
  private chopperSource: AudioBufferSourceNode | null = null;
  private chopperGain: GainNode | null = null;
  private chopperFilter: BiquadFilterNode | null = null;
  private blizzardSource: AudioBufferSourceNode | null = null;
  private blizzardGain: GainNode | null = null;

  constructor() {
    try {
      if (localStorage.getItem('deepshaft_muted') === 'true') {
        this.muted = true;
      }
    } catch {
      // ignore
    }
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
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

  public unlock(): void {
    this.ensureCtx();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopRainLoop();
      this.stopCartLoop();
      this.stopChopperLoop();
      this.stopBlizzardLoop();
    }
    try {
      localStorage.setItem('deepshaft_muted', String(this.muted));
    } catch {
      // ignore
    }
    if (!this.muted) this.playUpgrade();
    return this.muted;
  }

  public playDescentStart(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const clank = ctx.createOscillator();
    const cGain = ctx.createGain();
    clank.type = 'sawtooth';
    clank.frequency.setValueAtTime(125, now);
    clank.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    cGain.gain.setValueAtTime(0.18, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    clank.connect(cGain);
    cGain.connect(ctx.destination);
    clank.start(now);
    clank.stop(now + 0.23);

    const hum = ctx.createOscillator();
    const hGain = ctx.createGain();
    hum.type = 'triangle';
    hum.frequency.setValueAtTime(75, now + 0.12);
    hum.frequency.linearRampToValueAtTime(52, now + 2.2);
    hGain.gain.setValueAtTime(0.001, now + 0.1);
    hGain.gain.linearRampToValueAtTime(0.09, now + 0.45);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
    hum.connect(hGain);
    hGain.connect(ctx.destination);
    hum.start(now + 0.1);
    hum.stop(now + 2.45);
  }

  public playElevatorArrive(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(110, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    tGain.gain.setValueAtTime(0.24, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    thud.connect(tGain);
    tGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.28);

    [587.33, 880].forEach((freq, i) => {
      const bell = ctx.createOscillator();
      const bGain = ctx.createGain();
      bell.type = 'sine';
      const t = now + 0.16 + i * 0.11;
      bell.frequency.setValueAtTime(freq, t);
      bGain.gain.setValueAtTime(0.09, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      bell.connect(bGain);
      bGain.connect(ctx.destination);
      bell.start(t);
      bell.stop(t + 0.38);
    });
  }

  public playPickup(value: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const base = value >= 180 ? 640 : value >= 100 ? 500 : 390;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.1);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playDeposit(quotaMetNow: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = quotaMetNow
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [523.25, 659.25, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      const t = now + i * 0.05;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playScannerPing(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.32);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playUpgrade(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playGameOver(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 165, 110].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + i * 0.16;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  public playVictory(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playAlarmBeep(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.setValueAtTime(480, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playCableSnap(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Metallic snap + screeching fall
    const snap = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snap.type = 'square';
    snap.frequency.setValueAtTime(920, now);
    snap.frequency.exponentialRampToValueAtTime(110, now + 0.24);
    snapGain.gain.setValueAtTime(0.18, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    snap.connect(snapGain);
    snapGain.connect(ctx.destination);
    snap.start(now);
    snap.stop(now + 0.28);

    const whistle = ctx.createOscillator();
    const whistleGain = ctx.createGain();
    whistle.type = 'sawtooth';
    whistle.frequency.setValueAtTime(420, now + 0.18);
    whistle.frequency.exponentialRampToValueAtTime(140, now + 2.4);
    whistleGain.gain.setValueAtTime(0.001, now);
    whistleGain.gain.linearRampToValueAtTime(0.08, now + 0.35);
    whistleGain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
    whistle.connect(whistleGain);
    whistleGain.connect(ctx.destination);
    whistle.start(now + 0.16);
    whistle.stop(now + 2.55);
  }

  public playElevatorCrash(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sub-bass crash impact + noise burst
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(135, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.65);
    boomGain.gain.setValueAtTime(0.28, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    boom.connect(boomGain);
    boomGain.connect(ctx.destination);
    boom.start(now);
    boom.stop(now + 0.75);

    const bufferSize = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  public playHeartbeat(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.24].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + offset;
      osc.frequency.setValueAtTime(idx === 0 ? 68 : 56, t);
      osc.frequency.exponentialRampToValueAtTime(30, t + 0.16);
      gain.gain.setValueAtTime(idx === 0 ? 0.22 : 0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playBodyCollapse(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(95, now);
    thud.frequency.exponentialRampToValueAtTime(26, now + 0.42);
    tGain.gain.setValueAtTime(0.28, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    thud.connect(tGain);
    tGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.48);

    // Subtle ear-ringing tone as player loses consciousness
    const ring = ctx.createOscillator();
    const rGain = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(1480, now + 0.1);
    rGain.gain.setValueAtTime(0.001, now + 0.1);
    rGain.gain.linearRampToValueAtTime(0.035, now + 0.5);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
    ring.connect(rGain);
    rGain.connect(ctx.destination);
    ring.start(now + 0.1);
    ring.stop(now + 2.25);
  }

  public playDoorToggle(opening: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 140 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 210 : 95, now + 0.14);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playDrawerOpen(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.linearRampToValueAtTime(260, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playKeyFound(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1174.66, 1567.98].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playUnlock(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [330, 523.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.05;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playLadderRung(stepIdx: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220 + (stepIdx % 2) * 35, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.09);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playDistantThunder(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufLen = Math.floor(ctx.sampleRate * 1.8);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.45));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(180, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.75);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public startRainLoop(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.rainSource) return;
    const now = ctx.currentTime;
    const bufLen = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.06 * white) / 1.06;
      data[i] = lastOut * 2.2 + white * 0.25;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.Q.setValueAtTime(0.65, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 1.8);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    this.rainSource = src;
    this.rainGain = gain;
  }

  public stopRainLoop(): void {
    if (this.rainSource && this.ctx && this.rainGain) {
      try {
        const now = this.ctx.currentTime;
        this.rainGain.gain.cancelScheduledValues(now);
        this.rainGain.gain.setValueAtTime(this.rainGain.gain.value, now);
        this.rainGain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
        const src = this.rainSource;
        setTimeout(() => {
          try {
            src.stop();
            src.disconnect();
          } catch {
            // ignore
          }
        }, 400);
      } catch {
        // ignore
      }
    }
    this.rainSource = null;
    this.rainGain = null;
  }

  public playClassCoinPickup(amount: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = amount >= 3 ? [880, 1174.66, 1567.98, 2093] : [783.99, 1174.66, 1567.98];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public startCartLoop(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.cartOsc) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(54, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(190, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.35);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    this.cartOsc = osc;
    this.cartGain = gain;
  }

  public updateCartLoop(speedRatio: number): void {
    if (!this.ctx || !this.cartOsc || !this.cartGain) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1.5, speedRatio));
    this.cartOsc.frequency.setTargetAtTime(48 + clamped * 68, now, 0.08);
    this.cartGain.gain.setTargetAtTime(0.025 + clamped * 0.045, now, 0.08);
  }

  public stopCartLoop(): void {
    if (this.cartOsc && this.ctx && this.cartGain) {
      try {
        const now = this.ctx.currentTime;
        this.cartGain.gain.cancelScheduledValues(now);
        this.cartGain.gain.setValueAtTime(this.cartGain.gain.value, now);
        this.cartGain.gain.linearRampToValueAtTime(0.0001, now + 0.2);
        const osc = this.cartOsc;
        setTimeout(() => {
          try {
            osc.stop();
            osc.disconnect();
          } catch {
            // ignore
          }
        }, 250);
      } catch {
        // ignore
      }
    }
    this.cartOsc = null;
    this.cartGain = null;
  }

  public playCartBump(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.2);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playAirfieldArrive(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playPlaneTakeoff(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const eng = ctx.createOscillator();
    const eGain = ctx.createGain();
    eng.type = 'sawtooth';
    eng.frequency.setValueAtTime(62, now);
    eng.frequency.exponentialRampToValueAtTime(175, now + 3.4);
    eng.frequency.exponentialRampToValueAtTime(125, now + 7.0);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, now);
    lp.frequency.linearRampToValueAtTime(620, now + 3.0);

    eGain.gain.setValueAtTime(0.001, now);
    eGain.gain.linearRampToValueAtTime(0.14, now + 1.2);
    eGain.gain.linearRampToValueAtTime(0.08, now + 5.5);
    eGain.gain.exponentialRampToValueAtTime(0.001, now + 7.5);

    eng.connect(lp);
    lp.connect(eGain);
    eGain.connect(ctx.destination);
    eng.start(now);
    eng.stop(now + 7.6);
  }

  public playCallerSignal(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Brief radio static squelch burst
    const bufLen = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.55;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.Q.setValueAtTime(1.4, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.08, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    // Three-tone rescue beacon confirmation chirp
    [880, 1174.66, 1567.98].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + 0.1 + i * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public startChopperLoop(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.chopperSource) return;
    const now = ctx.currentTime;

    // 1.2s periodic rotor thump buffer (11.5 Hz main blade chop + airy wash)
    const duration = 1.2;
    const bufLen = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    const bladeHz = 11.5;
    for (let i = 0; i < bufLen; i++) {
      const t = i / ctx.sampleRate;
      const chop = Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 2 * bladeHz), 2.4);
      const sub = Math.sin(t * Math.PI * 2 * bladeHz) * 0.42;
      const white = Math.random() * 2 - 1;
      data[i] = sub + white * (0.18 + 0.82 * chop);
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.9);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);

    this.chopperSource = src;
    this.chopperFilter = lp;
    this.chopperGain = gain;
  }

  public updateChopperLoop(intensity: number): void {
    if (!this.ctx || !this.chopperGain || !this.chopperFilter) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.05, Math.min(1.2, intensity));
    this.chopperGain.gain.setTargetAtTime(0.04 + clamped * 0.14, now, 0.12);
    this.chopperFilter.frequency.setTargetAtTime(180 + clamped * 360, now, 0.12);
  }

  public stopChopperLoop(): void {
    if (this.chopperSource && this.ctx && this.chopperGain) {
      try {
        const now = this.ctx.currentTime;
        this.chopperGain.gain.cancelScheduledValues(now);
        this.chopperGain.gain.setValueAtTime(this.chopperGain.gain.value, now);
        this.chopperGain.gain.linearRampToValueAtTime(0.0001, now + 0.4);
        const src = this.chopperSource;
        setTimeout(() => {
          try {
            src.stop();
            src.disconnect();
          } catch {
            // ignore
          }
        }, 460);
      } catch {
        // ignore
      }
    }
    this.chopperSource = null;
    this.chopperFilter = null;
    this.chopperGain = null;
  }

  public playError(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.1);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playBreakerThrow(pulledCount: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Mechanical heavy lever clunk
    const clunk = ctx.createOscillator();
    const cGain = ctx.createGain();
    clunk.type = 'triangle';
    clunk.frequency.setValueAtTime(160, now);
    clunk.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    cGain.gain.setValueAtTime(0.24, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    clunk.connect(cGain);
    cGain.connect(ctx.destination);
    clunk.start(now);
    clunk.stop(now + 0.18);

    // Rising electrical chime feedback
    const tone = ctx.createOscillator();
    const tGain = ctx.createGain();
    tone.type = 'sine';
    const baseFreq = 330 + pulledCount * 110;
    tone.frequency.setValueAtTime(baseFreq, now + 0.08);
    tone.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.34);
    tGain.gain.setValueAtTime(0.11, now + 0.08);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    tone.connect(tGain);
    tGain.connect(ctx.destination);
    tone.start(now + 0.08);
    tone.stop(now + 0.4);
  }

  public playPowerRestore(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep transformer hum surge + celebratory triad
    const hum = ctx.createOscillator();
    const hGain = ctx.createGain();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(55, now);
    hum.frequency.exponentialRampToValueAtTime(110, now + 0.55);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, now);
    hGain.gain.setValueAtTime(0.12, now);
    hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    hum.connect(lp);
    lp.connect(hGain);
    hGain.connect(ctx.destination);
    hum.start(now);
    hum.stop(now + 0.9);

    [261.63, 329.63, 392.0, 523.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + 0.14 + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }

  public playPartyCelebration(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    melody.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playElevatorKnock(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.34, 0.68].forEach((offset, idx) => {
      const t = now + offset;
      const thud = ctx.createOscillator();
      const gain = ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(165 - idx * 10, t);
      thud.frequency.exponentialRampToValueAtTime(52, t + 0.11);
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      thud.connect(gain);
      gain.connect(ctx.destination);
      thud.start(t);
      thud.stop(t + 0.14);

      const click = ctx.createOscillator();
      const cGain = ctx.createGain();
      click.type = 'sine';
      click.frequency.setValueAtTime(520, t);
      click.frequency.exponentialRampToValueAtTime(240, t + 0.05);
      cGain.gain.setValueAtTime(0.09, t);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      click.connect(cGain);
      cGain.connect(ctx.destination);
      click.start(t);
      click.stop(t + 0.07);
    });
  }

  public playGearInstall(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 330, 440, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i < 2 ? 'sawtooth' : 'triangle';
      const t = now + i * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playFuelPour(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [340, 460, 620].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t + 0.14);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public startBlizzardLoop(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.blizzardSource) return;
    const now = ctx.currentTime;
    const bufLen = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufLen; i++) {
      const t = i / ctx.sampleRate;
      const gust = 0.55 + 0.45 * Math.sin(t * Math.PI * 2 * 0.35);
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.035 * white) / 1.035;
      data[i] = (lastOut * 2.8 + white * 0.14) * gust;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.Q.setValueAtTime(0.95, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 1.6);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    this.blizzardSource = src;
    this.blizzardGain = gain;
  }

  public stopBlizzardLoop(): void {
    if (this.blizzardSource && this.ctx && this.blizzardGain) {
      try {
        const now = this.ctx.currentTime;
        this.blizzardGain.gain.cancelScheduledValues(now);
        this.blizzardGain.gain.setValueAtTime(this.blizzardGain.gain.value, now);
        this.blizzardGain.gain.linearRampToValueAtTime(0.0001, now + 0.4);
        const src = this.blizzardSource;
        setTimeout(() => {
          try {
            src.stop();
            src.disconnect();
          } catch {
            // ignore
          }
        }, 460);
      } catch {
        // ignore
      }
    }
    this.blizzardSource = null;
    this.blizzardGain = null;
  }

  public playGeneratorStart(activeCount: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const crank = ctx.createOscillator();
    const cGain = ctx.createGain();
    crank.type = 'sawtooth';
    crank.frequency.setValueAtTime(58, now);
    crank.frequency.exponentialRampToValueAtTime(145, now + 0.55);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    cGain.gain.setValueAtTime(0.14, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    crank.connect(lp);
    lp.connect(cGain);
    cGain.connect(ctx.destination);
    crank.start(now);
    crank.stop(now + 0.75);

    const base = 392 + activeCount * 95;
    [base, base * 1.25, base * 1.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t = now + 0.16 + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playCableCarDepart(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    [659.25, 880, 1046.5].forEach((freq, i) => {
      const bell = ctx.createOscillator();
      const bGain = ctx.createGain();
      bell.type = 'sine';
      const t = now + i * 0.12;
      bell.frequency.setValueAtTime(freq, t);
      bGain.gain.setValueAtTime(0.12, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
      bell.connect(bGain);
      bGain.connect(ctx.destination);
      bell.start(t);
      bell.stop(t + 0.55);
    });

    const motor = ctx.createOscillator();
    const mGain = ctx.createGain();
    motor.type = 'triangle';
    motor.frequency.setValueAtTime(72, now + 0.4);
    motor.frequency.linearRampToValueAtTime(128, now + 3.8);
    mGain.gain.setValueAtTime(0.001, now + 0.4);
    mGain.gain.linearRampToValueAtTime(0.1, now + 1.2);
    mGain.gain.exponentialRampToValueAtTime(0.001, now + 6.5);
    motor.connect(mGain);
    mGain.connect(ctx.destination);
    motor.start(now + 0.4);
    motor.stop(now + 6.6);
  }

  public playLightFlicker(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    [0, 0.16, 0.34, 0.72, 1.15, 1.62].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sawtooth' : 'square';
      const t = now + offset;
      osc.frequency.setValueAtTime(110 + (i % 3) * 65, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    });

    // Ominous distant rumble warning
    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(46, now);
    sub.frequency.linearRampToValueAtTime(64, now + 2.4);
    sGain.gain.setValueAtTime(0.01, now);
    sGain.gain.linearRampToValueAtTime(0.14, now + 1.8);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 2.55);
    sub.connect(sGain);
    sGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 2.6);
  }

  public playFlyrusRush(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Filtered wind noise roar + eerie doppler shriek
    const bufSize = Math.floor(ctx.sampleRate * 2.6);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.9;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(220, now);
    bp.frequency.exponentialRampToValueAtTime(1150, now + 1.15);
    bp.frequency.exponentialRampToValueAtTime(180, now + 2.55);
    bp.Q.value = 1.8;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.02, now);
    nGain.gain.linearRampToValueAtTime(0.28, now + 1.1);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 2.55);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 2.6);

    const shriek = ctx.createOscillator();
    const shGain = ctx.createGain();
    shriek.type = 'sawtooth';
    shriek.frequency.setValueAtTime(195, now);
    shriek.frequency.exponentialRampToValueAtTime(640, now + 1.05);
    shriek.frequency.exponentialRampToValueAtTime(115, now + 2.45);
    shGain.gain.setValueAtTime(0.008, now);
    shGain.gain.linearRampToValueAtTime(0.11, now + 1.05);
    shGain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
    shriek.connect(shGain);
    shGain.connect(ctx.destination);
    shriek.start(now);
    shriek.stop(now + 2.55);
  }

  public playHideCabinet(entering: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(entering ? 165 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(entering ? 78 : 190, now + 0.14);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playChaseStart(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep abyssal impact + ominous rising dread tone
    const bass = ctx.createOscillator();
    const bGain = ctx.createGain();
    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(92, now);
    bass.frequency.exponentialRampToValueAtTime(34, now + 0.85);
    bGain.gain.setValueAtTime(0.24, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    bass.connect(bGain);
    bGain.connect(ctx.destination);
    bass.start(now);
    bass.stop(now + 0.92);

    [185, 233.08, 277.18].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.12;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 0.94, t + 0.45);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }

  public playChaseStep(proximity: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.02, Math.min(0.22, proximity * 0.2));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(74, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.16);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playFootstep(heavy = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Low heel thud
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 102 : 122, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.085);
    oGain.gain.setValueAtTime(heavy ? 0.14 : 0.08, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);

    // Subtle grit / sole scrape noise
    const len = Math.floor(ctx.sampleRate * 0.065);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(heavy ? 640 : 920, now);
    filt.Q.value = 1.4;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(heavy ? 0.085 : 0.045, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    src.connect(filt);
    filt.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(now);
  }

  public playVentCreakSteam(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Metallic latch clank + rusted hinge grind
    const clank = ctx.createOscillator();
    const cGain = ctx.createGain();
    clank.type = 'sawtooth';
    clank.frequency.setValueAtTime(240, now);
    clank.frequency.exponentialRampToValueAtTime(92, now + 0.22);
    cGain.gain.setValueAtTime(0.14, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    clank.connect(cGain);
    cGain.connect(ctx.destination);
    clank.start(now);
    clank.stop(now + 0.26);

    const creak = ctx.createOscillator();
    const kGain = ctx.createGain();
    creak.type = 'triangle';
    creak.frequency.setValueAtTime(310, now + 0.12);
    creak.frequency.linearRampToValueAtTime(425, now + 0.48);
    creak.frequency.exponentialRampToValueAtTime(165, now + 0.72);
    kGain.gain.setValueAtTime(0.001, now + 0.12);
    kGain.gain.linearRampToValueAtTime(0.065, now + 0.22);
    kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.74);
    creak.connect(kGain);
    kGain.connect(ctx.destination);
    creak.start(now + 0.12);
    creak.stop(now + 0.75);

    // Pressurized steam hiss rushing out of the shaft
    const dur = 0.85;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.setValueAtTime(1400, now + 0.2);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now + 0.2);
    sGain.gain.linearRampToValueAtTime(0.12, now + 0.34);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.98);
    src.connect(filt);
    filt.connect(sGain);
    sGain.connect(ctx.destination);
    src.start(now + 0.2);
  }

  public playFreefallWind(durationSec = 1.65): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = Math.max(0.5, durationSec);

    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(280, now);
    filt.frequency.exponentialRampToValueAtTime(1250, now + dur * 0.78);
    filt.frequency.exponentialRampToValueAtTime(420, now + dur);
    filt.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.24, now + dur * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.03, now + dur);

    src.connect(filt);
    filt.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);

    // Metallic duct slip ping at moment of slip
    const slip = ctx.createOscillator();
    const sGain = ctx.createGain();
    slip.type = 'sawtooth';
    slip.frequency.setValueAtTime(520, now);
    slip.frequency.exponentialRampToValueAtTime(140, now + 0.22);
    sGain.gain.setValueAtTime(0.11, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    slip.connect(sGain);
    sGain.connect(ctx.destination);
    slip.start(now);
    slip.stop(now + 0.25);
  }

  public playVentCrash(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep sub-bass floor impact
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.55);
    subGain.gain.setValueAtTime(0.36, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.62);

    // Steel grate clatter & crunch burst
    const dur = 0.75;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.5);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(2200, now);
    filt.frequency.exponentialRampToValueAtTime(380, now + dur);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt);
    filt.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(now);

    // Metallic grate ring overtones
    [320, 485].forEach((freq, idx) => {
      const m = ctx.createOscillator();
      const mg = ctx.createGain();
      m.type = 'triangle';
      m.frequency.setValueAtTime(freq, now + idx * 0.06);
      m.frequency.exponentialRampToValueAtTime(freq * 0.52, now + 0.45);
      mg.gain.setValueAtTime(0.09, now + idx * 0.06);
      mg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      m.connect(mg);
      mg.connect(ctx.destination);
      m.start(now + idx * 0.06);
      m.stop(now + 0.5);
    });

    // Subtle concussed ear-ringing fade
    const ring = ctx.createOscillator();
    const rGain = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(1620, now + 0.15);
    rGain.gain.setValueAtTime(0.001, now + 0.15);
    rGain.gain.linearRampToValueAtTime(0.032, now + 0.55);
    rGain.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
    ring.connect(rGain);
    rGain.connect(ctx.destination);
    ring.start(now + 0.15);
    ring.stop(now + 2.45);
  }

  public playVissionWarning(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Electric cyan-violet resonance sweep + rapid telemetry shimmer
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(190, now);
    osc1.frequency.exponentialRampToValueAtTime(980, now + 0.72);
    osc1.frequency.exponentialRampToValueAtTime(260, now + 1.5);
    osc2.frequency.setValueAtTime(1420, now);
    osc2.frequency.exponentialRampToValueAtTime(520, now + 1.5);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(780, now);
    filter.Q.setValueAtTime(3.2, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.55);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.58);
    osc2.stop(now + 1.58);
  }

  public playVissionPass(passIdx: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchMult = 1 + Math.min(2, Math.max(0, passIdx)) * 0.22;

    // Doppler spectral whoosh + metallic shriek
    const dur = 0.68;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      const env = Math.sin(t * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280 * pitchMult, now);
    filter.frequency.exponentialRampToValueAtTime(2600 * pitchMult, now + 0.28);
    filter.frequency.exponentialRampToValueAtTime(360 * pitchMult, now + dur);
    filter.Q.setValueAtTime(2.6, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    const shriek = ctx.createOscillator();
    const sGain = ctx.createGain();
    shriek.type = 'sawtooth';
    shriek.frequency.setValueAtTime(520 * pitchMult, now);
    shriek.frequency.exponentialRampToValueAtTime(1180 * pitchMult, now + 0.22);
    shriek.frequency.exponentialRampToValueAtTime(340 * pitchMult, now + dur);
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.22, now + 0.14);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    shriek.connect(sGain);
    sGain.connect(ctx.destination);
    shriek.start(now);
    shriek.stop(now + dur + 0.02);
  }

  public playJumpscare(kind: 'flyrus' | 'chaser' | 'vission'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Massive distorted noise transient
    const dur = 0.92;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 0.72);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = Math.tanh(x * 5.2);
    }
    shaper.curve = curve;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.42, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(shaper);
    shaper.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    // 2. Monster-specific dissonant shriek chord
    const freqs =
      kind === 'vission'
        ? [720, 990, 1480]
        : kind === 'chaser'
          ? [145, 215, 620]
          : [430, 610, 1120];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(
        f * (kind === 'chaser' ? 0.52 : 1.45),
        now + 0.18,
      );
      osc.frequency.exponentialRampToValueAtTime(f * 0.68, now + 0.85);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.9);
    });

    // 3. Sub-bass slam punch
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    subGain.gain.setValueAtTime(0.5, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.48);
  }

  public playUfoWarpCue(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.95);
    osc.frequency.exponentialRampToValueAtTime(320, now + 1.65);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(14, now);
    lfoGain.gain.setValueAtTime(42, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.7);

    osc.connect(gain);
    gain.connect(ctx.destination);
    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 1.72);
    osc.stop(now + 1.72);
  }

  public playCrucifixBlock(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Deep angelic shockwave thump
    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(195, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.62);
    sGain.gain.setValueAtTime(0.36, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    sub.connect(sGain);
    sGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.72);

    // 2. Luminous ascending sanctuary bell chord (C5 - E5 - G5 - B5 - D6)
    [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      const t0 = now + idx * 0.05;
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.035, t0 + 0.95);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.15, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 1.08);
    });

    // 3. Ethereal high purification shimmer burst at apex (~0.85s)
    const sweep = ctx.createOscillator();
    const swGain = ctx.createGain();
    sweep.type = 'sine';
    sweep.frequency.setValueAtTime(420, now + 0.2);
    sweep.frequency.exponentialRampToValueAtTime(1560, now + 1.15);
    swGain.gain.setValueAtTime(0.001, now + 0.2);
    swGain.gain.linearRampToValueAtTime(0.08, now + 0.75);
    swGain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    sweep.connect(swGain);
    swGain.connect(ctx.destination);
    sweep.start(now + 0.2);
    sweep.stop(now + 1.28);
  }

  public playBandageHeal(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    [440, 554.37, 659.25, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.1, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });
  }

  public playDeathEncroach(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Power-down blackout drop followed by encroaching sub-bass abyss throb
    const drop = ctx.createOscillator();
    const dGain = ctx.createGain();
    drop.type = 'sine';
    drop.frequency.setValueAtTime(190, now);
    drop.frequency.exponentialRampToValueAtTime(36, now + 0.65);
    dGain.gain.setValueAtTime(0.28, now);
    dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    drop.connect(dGain);
    dGain.connect(ctx.destination);
    drop.start(now);
    drop.stop(now + 0.78);

    const drone = ctx.createOscillator();
    const drGain = ctx.createGain();
    drone.type = 'sawtooth';
    drone.frequency.setValueAtTime(54, now + 0.5);
    drone.frequency.linearRampToValueAtTime(34, now + 2.2);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(120, now + 0.5);
    lp.frequency.linearRampToValueAtTime(480, now + 1.9);

    drGain.gain.setValueAtTime(0.001, now + 0.5);
    drGain.gain.linearRampToValueAtTime(0.24, now + 1.2);
    drGain.gain.exponentialRampToValueAtTime(0.001, now + 2.35);

    drone.connect(lp);
    lp.connect(drGain);
    drGain.connect(ctx.destination);
    drone.start(now + 0.5);
    drone.stop(now + 2.38);
  }

  public playDoorsSkullReveal(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(110, now);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.45);
    thudGain.gain.setValueAtTime(0.32, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.52);

    [392.0, 523.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.04;
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, t0 + 0.85);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.09, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.92);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.95);
    });
  }

  public playJump(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(285, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playLand(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(105, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.085);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }
}

export const shaftAudio = new ShaftAudio();
