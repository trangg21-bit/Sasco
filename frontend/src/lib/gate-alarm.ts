/**
 * Trình phát âm thanh cảnh báo còi/hú tại cổng kiểm soát RFID qua Web Audio API.
 * Chạy trực tiếp trên trình duyệt, không phụ thuộc file âm thanh ngoài, độ trễ 0ms.
 */
class GateAlarmAudio {
  private ctx: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;
  private timer: number | null = null;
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

  /**
   * Bắt đầu phát âm thanh báo động còi hú biến điệu (siren)
   */
  start() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    if (this.oscillator) return; // Đang kêu

    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(800, ctx.currentTime);

    gain.gain.setValueAtTime(0.18, ctx.currentTime);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    this.oscillator = osc;
    this.gainNode = gain;

    // Biến điệu tần số 800Hz <-> 1200Hz tạo hiệu ứng còi hú cấp cứu
    let high = false;
    this.timer = window.setInterval(() => {
      if (!this.oscillator || !this.ctx) return;
      high = !high;
      const freq = high ? 1200 : 750;
      this.oscillator.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.05);
    }, 250);
  }

  /**
   * Ngắt báo động
   */
  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.oscillator) {
      try {
        this.oscillator.stop();
        this.oscillator.disconnect();
      } catch {}
      this.oscillator = null;
    }
    if (this.gainNode) {
      try {
        this.gainNode.disconnect();
      } catch {}
      this.gainNode = null;
    }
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
