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

## Build và kiểm tra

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
