# SASCO

- `frontend/` contains the existing React/TanStack Start application. Follow `frontend/AGENTS.md` for frontend conventions.
- `backend/` contains the NestJS API. API routes use the `/api` prefix; the default port is 3001.
- Each app owns its dependencies and configuration. Root npm scripts delegate to each app.
- Frontend sample data stays in `frontend/src/data/mock.ts` until API integration is requested.
- Business keys and identifiers (permissions, statuses, resource types, warehouse types, error codes, storage keys and API route keys) must be declared as named `const` objects or `enum` and reused. Do not scatter hardcoded key strings in conditions, mappings or requests. Display labels and explanatory text may remain inline.
- Database changes belong in new numbered SQL files under `backend/database/migrations/`. Never edit an applied migration; run `npm run db:migrate` to discover and apply all pending scripts.
- App startup automatically applies pending local migrations. Applied migrations whose files are absent from the current checkout are ignored without changing database history; checksum validation still applies to files present locally.
- **Server execution rule**: TUYỆT ĐỐI KHÔNG tự ý khởi động server (backend NestJS, frontend dev server, hay bất kỳ tiến trình daemon nào). Nếu cần khởi động server để kiểm tra hoặc phục vụ công việc, BẮT BUỘC phải hỏi và nhận được xác nhận (confirm) đồng ý từ người dùng trước khi chạy.

## Context efficiency

- Use the module map in `docs/README.md` to locate relevant code; read only documentation needed for the task.
- Find files and symbols with scoped `rg --files` / `rg -n` searches before reading implementation. Read relevant functions and surrounding context first; expand when dependencies or correctness require it.
- Avoid reading lockfiles, generated files, assets, build output or entire repository diffs unless directly relevant. Check changed filenames first, then inspect relevant diffs while preserving existing work.
- Bound search and command output. Narrow the query or read a specific range when output is truncated; retain useful failure details instead of dumping full logs.
- Reuse file contents already in context unless they changed or need verification. Do not reread instructions already supplied in the session.
- Run checks appropriate to the change; broaden testing when failures or shared behavior warrant it. Documentation-only changes need link/path and diff checks, not application builds or servers.
