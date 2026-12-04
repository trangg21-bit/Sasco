const { ReaderCode, ReaderError } = require("./reader.cjs");

const LoopbackHost = "127.0.0.1";
const ProtocolVersion = "4";
const ReaderRoute = { Health: "/health", Connect: "/connect", Scan: "/scan" };
const HttpMethod = { Get: "GET", Post: "POST", Options: "OPTIONS" };

function sendJson(response, status, payload) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

function handleRequest(getReader, { port, origins }) {
  const allowedOrigins = new Set(origins);
  return async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    const { origin, host } = request.headers;
    if (host !== `${LoopbackHost}:${port}` || !allowedOrigins.has(origin)) {
      response.writeHead(403).end();
      return;
    }
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");

    const method = request.url === ReaderRoute.Health ? HttpMethod.Get :
      request.url === ReaderRoute.Scan || request.url === ReaderRoute.Connect ? HttpMethod.Post : undefined;
    if (!method) {
      response.writeHead(404).end();
      return;
    }
    if (request.method === HttpMethod.Options) {
      response.writeHead(204, {
        "Access-Control-Allow-Methods": method,
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Private-Network": "true",
      }).end();
      return;
    }
    if (request.method !== method) {
      response.writeHead(405, { Allow: method }).end();
      return;
    }

    const reader = getReader();
    const contentType = request.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase();
    if (method === HttpMethod.Post && contentType !== "application/json") {
      response.writeHead(415).end();
      return;
    }
    if (method === HttpMethod.Post) request.resume();
    if (request.url === ReaderRoute.Connect) {
      try {
        reader?.connect();
      } catch {
        sendJson(response, 503, { code: ReaderCode.Unexpected, message: "Không thể dò thiết bị đọc hộ chiếu." });
        return;
      }
    }
    if (request.url === ReaderRoute.Health || request.url === ReaderRoute.Connect) {
      sendJson(response, 200, {
        version: ProtocolVersion,
        available: reader?.available ?? false,
        busy: reader?.busy ?? false,
        timing: reader?.timing ?? null,
      });
      return;
    }
    if (!reader || !reader.available) {
      sendJson(response, 503, { code: ReaderCode.NotConnected, message: "Chưa nhận máy đọc hộ chiếu." });
      return;
    }
    const cancellation = new AbortController();
    const abortCapture = () => {
      if (!response.writableFinished) cancellation.abort();
    };
    response.once("close", abortCapture);
    try {
      await reader.scan(cancellation.signal, ({ mrz, issueDate, portraitImage, readyMs, mrzMs }) => {
        if (cancellation.signal.aborted) return;
        response.setHeader("Server-Timing", `ready;dur=${readyMs}, mrz;dur=${mrzMs}`);
        sendJson(response, 200, {
          mrz,
          ...(issueDate ? { issueDate } : {}),
          ...(portraitImage ? { portraitImage } : {}),
        });
      });
    } catch (error) {
      if (cancellation.signal.aborted || response.headersSent) return;
      if (error instanceof ReaderError) {
        sendJson(response, error.code === ReaderCode.Busy ? 409 : 503, {
          code: error.code, message: error.message,
        });
      } else {
        sendJson(response, 503, { code: ReaderCode.Unexpected, message: "Đầu đọc gặp lỗi. Hãy thử lại." });
      }
    } finally {
      response.off("close", abortCapture);
    }
  };
}

module.exports = { handleRequest, LoopbackHost };
