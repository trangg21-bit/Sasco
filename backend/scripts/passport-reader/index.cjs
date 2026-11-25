const { createServer } = require("node:http");
const { copyFileSync, constants, mkdirSync, readFileSync, readdirSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { PassportReader } = require("./reader.cjs");
const { handleRequest, LoopbackHost } = require("./http.cjs");

const sdkDirectory = join(__dirname, "sdk");
const sdkDataDirectories = ["Data", "DataHAAR", "certificates"];

function copyMissing(source, target) {
  mkdirSync(target, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const from = join(source, entry.name);
    const to = join(target, entry.name);
    if (entry.isDirectory()) copyMissing(from, to);
    else if (entry.isFile()) {
      try {
        copyFileSync(from, to, constants.COPYFILE_EXCL);
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
      }
    }
  }
}

function readConfig() {
  const managedConfig = process.env.SASCO_PASSPORT_MANAGED_CONFIG;
  const settingsFile = process.env.SASCO_PASSPORT_SETTINGS;
  const config = managedConfig && !settingsFile
    ? JSON.parse(managedConfig)
    : JSON.parse(readFileSync(resolve(settingsFile || join(__dirname, "settings.json")), "utf8").replace(/^\uFEFF/, ""));
  if (!Number.isInteger(config.port) || config.port < 1024 || config.port > 65535)
    throw new Error("Configure a passport reader port between 1024 and 65535.");
  if (!Array.isArray(config.origins) || !config.origins.length ||
    !config.origins.every((value) => {
      if (typeof value !== "string") return false;
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) && value === url.origin;
    })) {
    throw new Error("Configure the exact SASCO website origins.");
  }
  return config;
}

function main() {
  if (process.platform !== "win32" || process.arch !== "x64")
    throw new Error("Passport reader requires Windows x64.");
  const native = require("./passport_sdk.node");
  if (process.argv.length === 3 && process.argv[2] === "--probe") {
    if (!native.open(sdkDirectory)) throw new Error("Cannot load Access-IS SDK x64.");
    native.close();
    console.log("Access-IS SDK x64 loaded and native exports resolved.");
    return;
  }

  const config = readConfig();
  const dataRoot = join(process.env.ProgramData, "Access-IS", "DocumentReader");
  let reader;
  const server = createServer(handleRequest(() => reader, config));
  server.once("error", (error) => {
    console.error(error.code === "EADDRINUSE"
      ? "Passport reader port is in use. Check for an older reader or another process."
      : error.message);
    process.exitCode = 1;
    void stop();
  });
  server.listen(config.port, LoopbackHost, () => {
    try {
      for (const directory of sdkDataDirectories)
        copyMissing(join(sdkDirectory, directory), join(dataRoot, directory));
      process.chdir(sdkDirectory);
      if (!native.open(sdkDirectory)) throw new Error("Cannot load Access-IS SDK x64.");
      reader = new PassportReader(native);
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
      void stop();
    }
  });

  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    server.close();
    await reader?.close();
    if (process.connected) process.disconnect();
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  process.once("disconnect", stop);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
