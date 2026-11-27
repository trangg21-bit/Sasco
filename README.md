# SASCO warehouse admin

## Cấu trúc thư mục

```text
sasco/
├── frontend/       # Toàn bộ ứng dụng React/TanStack Start hiện tại
│   ├── src/        # Giao diện, routes, components và dữ liệu mẫu
│   ├── public/
│   └── package.json
├── backend/        # API NestJS
│   ├── src/
│   │   ├── main.ts
│   │   ├── app.module.ts
│   │   ├── app.controller.ts
│   │   └── app.service.ts
│   └── package.json
└── package.json    # Các lệnh chạy từ thư mục gốc
```

## Cài đặt và chạy

Yêu cầu Node.js 22.12+ hoặc 24 và npm.

Từ thư mục gốc, cài dependencies cho cả hai ứng dụng:

```sh
npm run setup
```

Chạy hai terminal riêng tại thư mục gốc:

```sh
# Terminal 1: frontend
npm run dev:frontend

# Terminal 2: backend (mặc định cổng 3001)
npm run dev:backend
```

`npm run dev` vẫn chạy frontend. Địa chỉ frontend được Vite in ra terminal.
Để thay đổi cổng backend, đặt biến môi trường `PORT` trước khi chạy.

Kiểm tra backend: `GET http://localhost:3001/api/health` trả về:

```json
{ "status": "ok", "service": "sasco-backend" }
```

## Chạy bằng F5 trong VS Code

Mở thư mục gốc `sasco/` trong VS Code và chạy `npm run setup` nếu chưa cài dependencies.
Trong **Run and Debug**, chọn **SASCO: Backend + Frontend** rồi nhấn **F5**.
Cấu hình này chạy đồng thời NestJS ở cổng `3001` và frontend ở
`http://localhost:5173`, tự mở trình duyệt khi Vite sẵn sàng.
Cả hai ứng dụng theo dõi thay đổi mã nguồn. Backend hỗ trợ breakpoint TypeScript.
Nhấn **Shift+F5** để dừng cả hai phiên chạy.

## Build và kiểm tra

Kiểm thử Playwright cho các màn quản trị của Huy nằm trong [e2e/README.md](e2e/README.md).
Sau khi cài dependencies/browser theo tài liệu và chạy F5, dùng `npm run test:e2e`.
Bộ test dùng BE/FE hiện có, tạo và tự dọn dữ liệu test riêng.

```sh
npm run build           # Build frontend và backend
npm run build:frontend
npm run build:backend
npm test                # Test frontend hiện có
npm run lint            # ESLint frontend
npm --prefix backend run typecheck
```

Chạy backend sau khi build:

```sh
npm --prefix backend run start:prod
```

Hai ứng dụng quản lý dependencies độc lập. Frontend giữ `bun.lock` hiện có;
có thể dùng `bun install --frozen-lockfile` trong `frontend/` nếu đã cài Bun.
Backend dùng `package-lock.json` và `npm ci` trong `backend/`.

Frontend hiện vẫn sử dụng dữ liệu mẫu tập trung tại `frontend/src/data/mock.ts`.
Backend mới có khung NestJS và endpoint health; chưa tích hợp API nghiệp vụ hay cơ sở dữ liệu.
Tài liệu giao diện hiện có được giữ tại [frontend/README.md](frontend/README.md).
