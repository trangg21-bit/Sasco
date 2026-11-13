import { request } from "@playwright/test";
import { TestOrigin } from "../playwright.config";
import { ApiRoute } from "../../frontend/src/lib/admin-api";

export default async function preflight() {
  const api = await request.newContext({ timeout: 10_000 });
  try {
    for (const url of [TestOrigin.Frontend, `${TestOrigin.Backend}/health`]) {
      const response = await api.get(url).catch(() => null);
      if (!response?.ok())
        throw new Error(
          `Không truy cập được ${url}. Chạy F5 trước khi chạy E2E; test không tự khởi động BE/FE.`,
        );
    }
    const response = await api.get(`${TestOrigin.Backend}${ApiRoute.AuthStatus}`);
    if (!response.ok()) throw new Error(`Auth API trả ${response.status()}`);
    if ((await response.json()).needsSetup)
      throw new Error("Cần khởi tạo quản trị viên đầu tiên trong ứng dụng trước khi chạy E2E.");
  } finally {
    await api.dispose();
  }
}
