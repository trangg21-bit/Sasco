import { Injectable, Logger, OnApplicationShutdown } from "@nestjs/common";
import { fork, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { appOrigins } from "../../config";

const DEFAULT_PORT = 18765;
const RETRY_MS = 5000;
const SHUTDOWN_TIMEOUT_MS = 5000;

@Injectable()
export class PassportReaderSupervisor implements OnApplicationShutdown {
  private readonly logger = new Logger(PassportReaderSupervisor.name);
  private child?: ChildProcess;
  private retry?: NodeJS.Timeout;
  private stopping = false;
  private missingBundleLogged = false;

  start() {
    if (process.platform !== "win32" || process.arch !== "x64") return;
    if (process.env.SASCO_PASSPORT_AUTOSTART === "false") return;
    this.launch();
  }

  private launch() {
    if (this.stopping || this.child) return;
    const directory = process.env.SASCO_PASSPORT_READER_DIR
      ? resolve(process.env.SASCO_PASSPORT_READER_DIR)
      : resolve(__dirname, "../../../scripts/passport-reader/dist");
    const entry = join(directory, "index.cjs");
    const executable = join(directory, "node.exe");
    if (![entry, executable, join(directory, "passport_sdk.node")].every(existsSync)) {
      if (!this.missingBundleLogged) this.logger.warn(`Passport reader package missing at ${directory}`);
      this.missingBundleLogged = true;
      this.scheduleRetry();
      return;
    }
    this.missingBundleLogged = false;

    const localConfig = JSON.stringify({
      port: Number(process.env.SASCO_PASSPORT_PORT ?? DEFAULT_PORT),
      origins: appOrigins.map((origin) => origin.trim()).filter(Boolean),
    });
    try {
      const child = fork(entry, [], {
        cwd: directory,
        execPath: executable,
        execArgv: [],
        env: { ...process.env, SASCO_PASSPORT_MANAGED_CONFIG: localConfig },
        stdio: ["ignore", "inherit", "inherit", "ipc"],
        windowsHide: true,
      });
      this.child = child;
      child.on("error", (error) => this.logger.warn(`Passport reader process: ${error.message}`));
      child.once("close", (code, signal) => {
        if (this.child === child) this.child = undefined;
        if (!this.stopping) {
          this.logger.warn(`Passport reader stopped (${signal ?? code}). Retrying in ${RETRY_MS / 1000}s.`);
          this.scheduleRetry();
        }
      });
    } catch (error) {
      this.logger.warn(`Could not launch passport reader: ${error instanceof Error ? error.message : String(error)}`);
      this.scheduleRetry();
    }
  }

  private scheduleRetry() {
    if (this.stopping || this.retry) return;
    this.retry = setTimeout(() => {
      this.retry = undefined;
      this.launch();
    }, RETRY_MS);
    this.retry.unref();
  }

  async onApplicationShutdown() {
    this.stopping = true;
    clearTimeout(this.retry);
    const child = this.child;
    if (!child) return;
    await new Promise<void>((done) => {
      const timeout = setTimeout(() => {
        child.kill();
        done();
      }, SHUTDOWN_TIMEOUT_MS);
      child.once("close", () => {
        clearTimeout(timeout);
        done();
      });
      if (child.connected) child.disconnect();
    });
  }
}
