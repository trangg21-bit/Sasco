# SASCO

- `frontend/` contains the existing React/TanStack Start application. Follow `frontend/AGENTS.md` for frontend conventions.
- `backend/` contains the NestJS API. API routes use the `/api` prefix; the default port is 3001.
- Each app owns its dependencies and configuration. Root npm scripts delegate to each app.
- Frontend sample data stays in `frontend/src/data/mock.ts` until API integration is requested.
