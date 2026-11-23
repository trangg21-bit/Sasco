# CLAUDE.md

Guidance for Claude Code. Follow [AGENTS.md](AGENTS.md) for shared rules, context efficiency, migrations and user confirmation before starting any server. Follow [frontend/AGENTS.md](frontend/AGENTS.md) for frontend conventions.

## Start here

- [docs/README.md](docs/README.md) maps modules to implementation, business documentation and targeted checks. Read only relevant entries.
- `frontend/`: React 19, TanStack Start/Router, React Query, Tailwind v4 and Radix UI. Vietnamese UI; routes in `src/routes/`, implementations in `src/features/`.
- `backend/`: NestJS 11 with PostgreSQL, administration/authentication and business modules registered in `src/app.module.ts`. API and database integration already exist; this is not a health-only skeleton.
- Each app owns dependencies and configuration. Root npm scripts delegate; consult the relevant `package.json` for commands.

## Implementation pointers

- API transport/contracts: `frontend/src/lib/admin-api.ts`; data hooks: `frontend/src/hooks/`. Preserve existing integrations; keep remaining sample data in `src/data/mock.ts` under the shared rules.
- App shell: `frontend/src/routes/__root.tsx`. Reuse `frontend/src/components/common/` (see its README), `components/app/` and `components/ui/`; retain the shell's providers and Outlet.
- Do not hand-edit `frontend/src/routeTree.gen.ts`. Route conventions: `frontend/src/routes/README.md`.
- Build configuration: `frontend/vite.config.ts`. Its wrapper supplies React, TanStack, Tailwind, aliases and Nitro; do not duplicate plugins. Preserve the server entry, API proxy and current Nitro preset. Follow its comments about externalization and compression.
- Database connection/startup: `backend/src/database.service.ts`; SQL: `backend/database/migrations/`. Migration rules live in `AGENTS.md`.

## Verification

- Targeted frontend test from root: `npm --prefix frontend test -- src/test/inventory-audits.test.tsx` (replace the path; optionally add `-t "test name"`).
- Backend static check: `npm --prefix backend run typecheck`. Integration tests require database configuration; see `docs/README.md` for selecting a test after compiling.
- E2E: `e2e/README.md`. Tests use existing running services; do not start servers without confirmation.
- Frontend dependency setup: `frontend/bun.lock` and `frontend/bunfig.toml` are present. If npm hits the arborist `edgesOut` issue, use Bun or `npm install --legacy-peer-deps` inside `frontend/`.
