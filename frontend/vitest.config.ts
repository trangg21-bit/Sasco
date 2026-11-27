import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    // Địa chỉ API tuyệt đối để các test dùng được `new URL(url)` khi giả lập fetch (mặc định của ứng dụng là "/api" tương đối).
    env: { VITE_API_URL: "http://localhost/api" },
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
