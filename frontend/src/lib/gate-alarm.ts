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
    const beepCount = 3;
    const intervalSeconds = 0.18;
    const durationSeconds = 0.09;
    osc.type = "sine";
    osc.frequency.setValueAtTime(700, startAt);
    gain.gain.setValueAtTime(0, startAt);
    for (let index = 0; index < beepCount; index++) {
      const beepAt = startAt + index * intervalSeconds;
      gain.gain.setValueAtTime(0, beepAt);
      gain.gain.linearRampToValueAtTime(0.07, beepAt + 0.012);
      gain.gain.linearRampToValueAtTime(0, beepAt + durationSeconds);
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
    osc.stop(startAt + (beepCount - 1) * intervalSeconds + durationSeconds);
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
