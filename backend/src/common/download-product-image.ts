import { Resolver } from "node:dns/promises";
import { get as httpGet, type IncomingMessage } from "node:http";
import { get as httpsGet } from "node:https";
import { BlockList, isIP } from "node:net";
import type { UploadedFileDto } from "./storage.service";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);
const blockedAddresses = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) blockedAddresses.addSubnet(address, prefix);

async function openImage(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port)
    throw new Error("URL ảnh phải dùng HTTP hoặc HTTPS trên cổng mặc định.");
  const resolver = new Resolver({ timeout: 1500, tries: 1 });
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(hostname) ? [hostname] : await resolver.resolve4(hostname);
  const address = addresses.find(ip => isIP(ip) === 4 && !blockedAddresses.check(ip));
  if (!address) throw new Error("URL ảnh phải trỏ tới địa chỉ Internet công khai.");
  const get = url.protocol === "https:" ? httpsGet : httpGet;
  // Connect only to the validated address while preserving Host and TLS verification.
  return new Promise((resolve, reject) => {
    get(url, {
      agent: false,
      family: 4,
      signal,
      lookup: (_hostname, _options, callback) => callback(null, address, 4),
    }, resolve).once("error", reject);
  });
}

function imageMime(buffer: Buffer): string {
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) return "image/jpeg";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  throw new Error("URL không trả về ảnh PNG, JPG hoặc WebP hợp lệ.");
}

export async function downloadProductImage(source: string): Promise<UploadedFileDto> {
  let url = new URL(source);
  const signal = AbortSignal.timeout(8_000);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const response = await openImage(url, signal);
    if (response.headers.location && REDIRECT_CODES.has(response.statusCode ?? 0)) {
      response.destroy();
      url = new URL(response.headers.location, url);
      continue;
    }
    if (response.statusCode !== 200 || Number(response.headers["content-length"]) > MAX_BYTES) {
      response.destroy();
      throw new Error("Không tải được ảnh hoặc ảnh lớn hơn 5 MB.");
    }
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    for await (const chunk of response) {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BYTES) throw new Error("Ảnh tải về lớn hơn 5 MB.");
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);
    return { buffer, mimetype: imageMime(buffer), originalname: "product-image" };
  }
  throw new Error("URL ảnh chuyển hướng quá nhiều lần.");
}
