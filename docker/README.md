# SASCO — một container cho FE + BE

```text
Browser → Nginx :80 ── /api/* → NestJS 127.0.0.1:3001
                    └─ /*     → TanStack/Nitro 127.0.0.1:3000
```

Build từ thư mục gốc, Dockerfile được CI/CD simple runner tự tìm thấy:

```sh
docker build -t sasco:local .
docker run --rm --name sasco -p 8080:80 sasco:local
```

Mở `http://localhost:8080`; kiểm tra BE tại `/api/health`.
Chỉ cần publish cổng 80; FE gọi `/api` cùng origin, Nginx giữ nguyên prefix `/api`.
Khi chạy F5, Vite proxy cùng đường dẫn này tới BE ở cổng 3001.

- Frontend build bằng lockfile Bun hiện có, preset Nitro `node-server` để giữ SSR.
- Backend dùng `npm ci`, runtime chỉ mang dependencies production, migrations và config cần thiết.
- `backend/.env` được đóng gói theo cấu hình dự án. Các biến môi trường truyền khi chạy container
  (`PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, `APP_ORIGINS`, `COOKIE_SECURE`) ghi đè giá trị trong file.
- Script chờ FE/BE sẵn sàng trước khi mở Nginx. Healthcheck kiểm tra cả hai qua Nginx.
- Tini quản lý PID 1; khi một tiến trình dừng, container dừng các tiến trình còn lại và trả mã lỗi.
  SIGTERM được chuyển tới cả ba tiến trình. Log ghi ra stdout/stderr.
- Khi dùng TLS qua proxy ngoài, khai báo origin HTTPS tương ứng trong `APP_ORIGINS` và đặt `COOKIE_SECURE=true`.

MongoDB CI/CD: project `sasco`, Git `https://git.etc.vn/huyna/sasco.git`, branch `main`,
image `registry.etc.vn/csdl/sasco`, containerPort `80`. NodePort để Kubernetes tự cấp khi deploy.
