import * as crypto from "crypto";
import * as http from "http";
import type { Response } from "express";

function md5(str: string): string {
  return crypto.createHash("md5").update(str).digest("hex");
}

export function streamCameraMjpeg(
  ip: string,
  port: number,
  user: string,
  pass: string,
  clientRes: Response,
): void {
  const uri = "/axis-cgi/mjpg/video.cgi";
  const targetPort = port || 80;

  // Bước 1: Gửi request thăm dò để lấy WWW-Authenticate header
  const initialReq = http.get(
    {
      host: ip,
      port: targetPort,
      path: uri,
      timeout: 5000,
    },
    (probeRes) => {
      const authHeader = probeRes.headers["www-authenticate"] || "";
      probeRes.resume();

      if (probeRes.statusCode === 200) {
        // Không yêu cầu xác thực
        pipeDirect(ip, targetPort, uri, "", clientRes);
        return;
      }

      if (probeRes.statusCode === 401 && authHeader.toLowerCase().startsWith("digest")) {
        // Thực hiện Digest Authentication chuẩn RFC 2617
        const realmMatch = authHeader.match(/realm="([^"]+)"/);
        const nonceMatch = authHeader.match(/nonce="([^"]+)"/);
        const qopMatch = authHeader.match(/qop="([^"]+)"/);

        const realm = realmMatch ? realmMatch[1] : "";
        const nonce = nonceMatch ? nonceMatch[1] : "";
        const qop = qopMatch ? qopMatch[1] : "auth";

        const method = "GET";
        const cnonce = crypto.randomBytes(8).toString("hex");
        const nc = "00000001";

        const ha1 = md5(`${user}:${realm}:${pass}`);
        const ha2 = md5(`${method}:${uri}`);
        const responseHash = md5(
          `${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`,
        );

        const digestHeader = `Digest username="${user}", realm="${realm}", nonce="${nonce}", uri="${uri}", qop=${qop}, nc=${nc}, cnonce="${cnonce}", response="${responseHash}"`;

        pipeDirect(ip, targetPort, uri, digestHeader, clientRes);
      } else if (probeRes.statusCode === 401 && user) {
        // Fallback sang Basic Authentication
        const basicAuth = `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`;
        pipeDirect(ip, targetPort, uri, basicAuth, clientRes);
      } else {
        clientRes.status(probeRes.statusCode || 502).end();
      }
    },
  );

  initialReq.on("error", () => {
    if (!clientRes.headersSent) {
      clientRes.status(502).json({ message: "Không thể kết nối đến camera IP." });
    }
  });

  initialReq.on("timeout", () => {
    initialReq.destroy();
    if (!clientRes.headersSent) {
      clientRes.status(504).json({ message: "Kết nối camera quá thời gian chờ." });
    }
  });
}

function pipeDirect(
  host: string,
  port: number,
  path: string,
  authHeader: string,
  clientRes: Response,
): void {
  const headers: Record<string, string> = {
    Connection: "keep-alive",
  };
  if (authHeader) {
    headers["Authorization"] = authHeader;
  }

  const streamReq = http.get(
    {
      host,
      port,
      path,
      headers,
    },
    (streamRes) => {
      if (streamRes.statusCode !== 200) {
        if (!clientRes.headersSent) {
          clientRes.status(streamRes.statusCode || 502).end();
        }
        return;
      }

      // Thiết lập header luồng MJPEG chuẩn trình duyệt
      const contentType = streamRes.headers["content-type"] || "multipart/x-mixed-replace; boundary=myboundary";
      clientRes.writeHead(200, {
        "Content-Type": contentType,
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Pragma: "no-cache",
        Expires: "0",
        Connection: "close",
      });

      streamRes.pipe(clientRes);

      clientRes.on("close", () => {
        streamRes.destroy();
        streamReq.destroy();
      });
    },
  );

  streamReq.on("error", () => {
    if (!clientRes.headersSent) {
      clientRes.status(502).end();
    }
  });
}
