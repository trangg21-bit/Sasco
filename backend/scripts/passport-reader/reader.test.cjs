const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { test } = require("node:test");
const { setTimeout: delay } = require("node:timers/promises");
const { handleRequest } = require("./http.cjs");
const { PassportReader, ReaderCode } = require("./reader.cjs");

function mockSdk() {
  return {
    present: true,
    stopCount: 0,
    tones: [],
    initialise: () => true,
    isPresent() { return this.present; },
    start: () => true,
    poll: () => 0,
    beep(tone) { this.tones.push(tone); return true; },
    stop() { this.stopCount++; },
    close() {},
  };
}

test("reader beeps and returns MRZ, DG12 issueDate, and DG2 portraitImage after processing completes, rejecting a concurrent scan", async (t) => {
  const sdk = mockSdk();
  sdk.getIssueDate = () => "20230728";
  sdk.getPortraitImage = () => ({ mimeType: "image/jpeg", data: Buffer.from("jpeg-bytes") });
  const reader = new PassportReader(sdk);
  t.after(() => reader.close());
  let complete = false;
  sdk.poll = (buffer) => {
    if (sdk.tones.length) return complete ? 4 : 0;
    buffer.write("TEST MRZ", "utf16le");
    return 1;
  };
  const signal = new AbortController().signal;
  let result;
  const scan = reader.scan(signal, (value) => { result = value; });
  assert.deepEqual(sdk.tones, [1]);
  assert.equal(sdk.stopCount, 0);
  await assert.rejects(reader.scan(signal, () => {}), { code: ReaderCode.Busy });
  complete = true;
  await scan;
  assert.equal(result.mrz, "TEST MRZ");
  assert.equal(result.issueDate, "20230728");
  assert.equal(result.portraitImage, `data:image/jpeg;base64,${Buffer.from("jpeg-bytes").toString("base64")}`);
  assert.equal(sdk.stopCount, 1);
  assert.equal(reader.busy, false);
});

test("cancel stops the capture and releases the reader", async (t) => {
  const sdk = mockSdk();
  const reader = new PassportReader(sdk);
  t.after(() => reader.close());
  const request = new AbortController();
  const scan = reader.scan(request.signal, () => assert.fail("Cancelled scan returned data"));
  request.abort();
  await assert.rejects(scan, { name: "AbortError" });
  assert.equal(sdk.stopCount, 1);
  assert.equal(reader.busy, false);
});

test("manual connect retries initialization without waiting for the scheduled retry", async (t) => {
  const sdk = mockSdk();
  sdk.present = false;
  let attempts = 0;
  sdk.initialise = () => {
    attempts++;
    return sdk.present;
  };
  const reader = new PassportReader(sdk);
  t.after(() => reader.close());
  reader.connect();
  assert.equal(reader.available, false);
  sdk.present = true;
  reader.connect();
  assert.equal(attempts, 2);
  assert.equal(reader.available, true);
});

test("stops after three automatic connection attempts and permits one manual attempt per click", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let now = 0;
  t.mock.method(globalThis.performance, "now", () => now);
  const sdk = mockSdk();
  sdk.present = false;
  let attempts = 0;
  sdk.initialise = () => { attempts++; return sdk.present; };
  const reader = new PassportReader(sdk);
  t.after(() => reader.close());

  function nextAttemptWindow() {
    now += 2000;
    t.mock.timers.tick(250);
  }

  for (let index = 0; index < 5; index++) nextAttemptWindow();
  assert.equal(attempts, 3);
  assert.equal(reader.available, false);

  reader.connect();
  nextAttemptWindow();
  assert.equal(attempts, 4);
  assert.equal(reader.available, false);

  sdk.present = true;
  reader.connect();
  assert.equal(attempts, 5);
  assert.equal(reader.available, true);

  sdk.present = false;
  for (let index = 0; index < 5; index++) nextAttemptWindow();
  assert.equal(attempts, 8);
  assert.equal(reader.available, false);
});

test("health changes with the reader attachment, independently of whether the service is alive", async (t) => {
  const sdk = mockSdk();
  sdk.present = false;
  const reader = new PassportReader(sdk);
  t.after(() => reader.close());
  assert.equal(reader.available, false);
  sdk.present = true;
  await delay(400);
  assert.equal(reader.available, true);
  sdk.present = false;
  await delay(400);
  assert.equal(reader.available, false);
});

test("HTTP verifies configured origin and Host before exposing reader state", async () => {
  const origin = "https://sasco.example";
  const port = 19000;
  const handle = handleRequest(() => ({ available: false, busy: false }), { port, origins: [origin] });
  async function check(headers) {
    const response = Object.assign(new EventEmitter(), {
      setHeader() {},
      writeHead(status) { this.status = status; return this; },
      end(body) { this.body = body; },
    });
    await handle({ url: "/health", method: "GET", headers }, response);
    return response;
  }
  const host = `127.0.0.1:${port}`;
  assert.equal((await check({ host, origin: "https://other.example" })).status, 403);
  assert.equal((await check({ host: `localhost:${port}`, origin })).status, 403);
  const response = await check({ host, origin });
  assert.equal(response.status, 200);
  assert.equal(JSON.parse(response.body).available, false);
});

test("POST /connect triggers the hardware check after validating Origin and content type", async () => {
  const origin = "https://sasco.example";
  const port = 19000;
  const reader = {
    available: false,
    connect() { this.available = true; },
  };
  const handle = handleRequest(() => reader, { port, origins: [origin] });
  async function connect(requestOrigin, contentType) {
    const response = {
      setHeader() {},
      writeHead(status) { this.status = status; return this; },
      end(body) { this.body = body; },
    };
    await handle({
      url: "/connect",
      method: "POST",
      headers: { host: `127.0.0.1:${port}`, origin: requestOrigin, "content-type": contentType },
      resume() {},
    }, response);
    return response;
  }
  assert.equal((await connect("https://other.example", "application/json")).status, 403);
  assert.equal((await connect(origin, "text/plain")).status, 415);
  assert.equal(reader.available, false);
  const response = await connect(origin, "application/json");
  assert.equal(response.status, 200);
  assert.equal(JSON.parse(response.body).available, true);
});
