# SASCO

- `frontend/` contains the existing React/TanStack Start application. Follow `frontend/AGENTS.md` for frontend conventions.
- `backend/` contains the NestJS API. API routes use the `/api` prefix; the default port is 3001.
- Each app owns its dependencies and configuration. Root npm scripts delegate to each app.
- Frontend sample data stays in `frontend/src/data/mock.ts` until API integration is requested.
- Business keys and identifiers (permissions, statuses, resource types, warehouse types, error codes, storage keys and API route keys) must be declared as named `const` objects or `enum` and reused. Do not scatter hardcoded key strings in conditions, mappings or requests. Display labels and explanatory text may remain inline.
- Database changes belong in new numbered SQL files under `backend/database/migrations/`. Never edit an applied migration; run `npm run db:migrate` to discover and apply all pending scripts.
- App startup automatically applies pending local migrations. Applied migrations whose files are absent from the current checkout are ignored without changing database history; checksum validation still applies to files present locally.
