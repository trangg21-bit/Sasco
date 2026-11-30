/** Âm báo cổng RFID qua Web Audio API. */
class GateAlarmAudio {
  private ctx: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;
  private muted = false;

  private init() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }

  isMuted() {
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stop();
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  isPlaying() {
    return !!this.oscillator;
  }

  start() {
    if (this.muted || this.oscillator) return;
    this.init();
    if (!this.ctx) return;

    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const startAt = ctx.currentTime;
    const pairCount = 8;
    const pairIntervalSeconds = 1.08;
    const secondBeepOffsetSeconds = 0.25;
    const beepDurationSeconds = 0.18;
    osc.type = "square";
    osc.frequency.setValueAtTime(1150, startAt);
    for (let pair = 0; pair < pairCount; pair++) {
      const pairAt = startAt + pair * pairIntervalSeconds;
      for (const offset of [0, secondBeepOffsetSeconds]) {
        const beepAt = pairAt + offset;
        gain.gain.setValueAtTime(0, beepAt);
        gain.gain.linearRampToValueAtTime(0.09, beepAt + 0.008);
        gain.gain.setValueAtTime(0.09, beepAt + beepDurationSeconds - 0.012);
        gain.gain.linearRampToValueAtTime(0, beepAt + beepDurationSeconds);
      }
    }

    osc.connect(gain);
    gain.connect(ctx.destination);
    this.oscillator = osc;
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      if (this.oscillator === osc) this.oscillator = null;
    };
    osc.start(startAt);
    const lastBeepAt = startAt + (pairCount - 1) * pairIntervalSeconds + secondBeepOffsetSeconds;
    osc.stop(lastBeepAt + beepDurationSeconds);
  }

  /**
   * Ngắt báo động
   */
  stop() {
    this.oscillator?.stop();
    this.oscillator = null;
  }

  /**
   * Kêu một tiếng "bíp" ngắn (báo nhận thẻ hợp lệ)
   */
  beep(freq = 600, durationMs = 100) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  }
}

export const gateAlarm = new GateAlarmAudio();
