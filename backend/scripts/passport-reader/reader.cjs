const { setTimeout: delay } = require("node:timers/promises");

const ReaderEvent = { Mrz: 1, BadDecode: 2, ProcessingComplete: 4 };
const ReaderTone = { Success: 1, Failed: 2 };
const ReaderCode = {
  Busy: "READER_BUSY",
  Decode: "MRZ_DECODE_FAILED",
  Initialisation: "READER_INITIALISATION_FAILED",
  NotConnected: "READER_NOT_CONNECTED",
  Timeout: "SCAN_TIMEOUT",
  Unexpected: "READER_ERROR",
};
const POLL_MS = 25;
const READY_TIMEOUT_MS = 20000;
const SCAN_TIMEOUT_MS = 60000;
const CLEANUP_TIMEOUT_MS = 3000;
const HEALTH_INTERVAL_MS = 250;
const INIT_RETRY_MS = 2000;
const MAX_AUTO_CONNECT_ATTEMPTS = 3;

class ReaderError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

class PassportReader {
  #nextHealthCheck = 0;
  #nextInitAttempt = 0;
  #autoConnectAttempts = 0;
  #pollBuffer = Buffer.alloc(512); // Native callback buffer holds 256 UTF-16 code units.
  #native;
  #stopping = new AbortController();
  #timer;
  #activeScan;
  available = false;
  timing = null;

  constructor(native) {
    this.#native = native;
    this.#timer = setInterval(() => this.#tick(), POLL_MS);
  }

  get busy() {
    return Boolean(this.#activeScan);
  }

  #tick() {
    if (this.busy) return;
    const now = performance.now();
    if (now >= this.#nextHealthCheck) {
      this.#nextHealthCheck = now + HEALTH_INTERVAL_MS;
      this.#checkHardware(now);
    } else {
      this.#native.poll(this.#pollBuffer);
      this.#pollBuffer.fill(0);
    }
  }

  connect() {
    if (!this.busy) this.#checkHardware(performance.now(), true);
  }

  #checkHardware(now, retryNow = false) {
    const canAutoConnect = this.#autoConnectAttempts < MAX_AUTO_CONNECT_ATTEMPTS
      && now >= this.#nextInitAttempt;
    if (!this.available && (retryNow || canAutoConnect)) {
      if (!retryNow) this.#autoConnectAttempts++;
      this.#nextInitAttempt = now + INIT_RETRY_MS;
      this.#native.initialise();
    }
    this.available = this.#native.isPresent();
    if (this.available) this.#autoConnectAttempts = 0;
    return this.available;
  }

  async scan(requestSignal, onResult) {
    if (this.busy)
      throw new ReaderError(ReaderCode.Busy, "Đầu đọc đang xử lý lượt quét trước.");
    const signal = AbortSignal.any([requestSignal, this.#stopping.signal]);
    signal.throwIfAborted();
    this.#activeScan = this.#scan(signal, onResult);
    try {
      await this.#activeScan;
    } finally {
      this.#activeScan = undefined;
    }
  }

  async #scan(signal, onResult) {
    const startedAt = performance.now();
    let capturing = false;
    let readyMs = 0;
    let mrzMs = 0;
    let soundMs = 0;
    let soundAccepted = null;
    let cleanupAt;
    try {
      while (!this.#checkHardware(performance.now())) {
        if (performance.now() - startedAt >= READY_TIMEOUT_MS)
          throw new ReaderError(ReaderCode.NotConnected, "Không tìm thấy máy đọc hộ chiếu. Kiểm tra cổng USB.");
        await delay(POLL_MS, undefined, { signal });
      }
      readyMs = Math.round(performance.now() - startedAt);
      capturing = this.#native.start();
      if (!capturing)
        throw new ReaderError(ReaderCode.Initialisation, "Đầu đọc chưa sẵn sàng quét.");

      const captureAt = performance.now();
      let nextHealthCheck = captureAt + HEALTH_INTERVAL_MS;
      while (true) {
        signal.throwIfAborted();
        const events = this.#native.poll(this.#pollBuffer);
        if (events & ReaderEvent.Mrz) {
          const mrz = this.#pollBuffer.toString("utf16le").split("\0", 1)[0];
          this.#pollBuffer.fill(0);
          if (!mrz.trim())
            throw new ReaderError(ReaderCode.Decode, "Không đọc được dữ liệu hộ chiếu. Hãy quét lại.");
          mrzMs = Math.round(performance.now() - captureAt);
          const soundAt = performance.now();
          soundAccepted = this.#native.beep(ReaderTone.Success);
          soundMs = Math.round(performance.now() - soundAt);
          cleanupAt = performance.now();

          const cleanupDeadline = performance.now() + CLEANUP_TIMEOUT_MS;
          if (!(events & ReaderEvent.ProcessingComplete)) {
            do {
              await delay(POLL_MS, undefined, { signal });
            } while (
              !(this.#native.poll(this.#pollBuffer) & ReaderEvent.ProcessingComplete) &&
              performance.now() < cleanupDeadline
            );
          }
          const issueDate = this.#native.getIssueDate?.() || undefined;
          const rawPortrait = this.#native.getPortraitImage?.();
          const portraitImage = rawPortrait?.data?.length
            ? `data:${rawPortrait.mimeType};base64,${Buffer.from(rawPortrait.data).toString("base64")}`
            : undefined;
          onResult({
            mrz,
            ...(issueDate ? { issueDate } : {}),
            ...(portraitImage ? { portraitImage } : {}),
            readyMs,
            mrzMs,
          });
          return;
        }
        if (events & ReaderEvent.BadDecode) this.#native.beep(ReaderTone.Failed);
        const now = performance.now();
        if (now - captureAt >= SCAN_TIMEOUT_MS)
          throw new ReaderError(ReaderCode.Timeout, "Chưa đọc được hộ chiếu. Đặt lại trang thông tin và quét lại.");
        if (now >= nextHealthCheck) {
          nextHealthCheck = now + HEALTH_INTERVAL_MS;
          if (!this.#checkHardware(now))
            throw new ReaderError(ReaderCode.NotConnected, "Đầu đọc đã mất kết nối USB.");
        }
        await delay(POLL_MS, undefined, { signal });
      }
    } finally {
      cleanupAt ??= performance.now();
      if (capturing) this.#native.stop();
      this.#pollBuffer.fill(0);
      this.timing = {
        readyMs, mrzMs, cleanupMs: Math.round(performance.now() - cleanupAt), soundMs, soundAccepted,
      };
    }
  }

  async close() {
    clearInterval(this.#timer);
    this.#stopping.abort();
    await this.#activeScan?.catch(() => {});
    this.#native.close();
  }
}

module.exports = { PassportReader, ReaderCode, ReaderError };
