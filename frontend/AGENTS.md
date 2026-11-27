## SASCO warehouse admin

- All sample data lives in `src/data/mock.ts`; pages import from it only, so it can be swapped for API calls in one place.
- App shell (sidebar, header, global warehouse selector via `WorkspaceProvider`) is in `src/routes/__root.tsx`; shared table/filter/status pieces live in `src/components/app/`.
- Status label colors are mapped centrally in `StatusBadge.tsx`; add new statuses there rather than styling inline.
- Shared UI pieces (KpiCard/KpiRow/Progress in `KpiCard.tsx`, NameCell/ProductCell in `Avatar.tsx`, DataTable `tr.total` row) live in `src/components/app/`; pages compose them instead of styling locally, so the look stays uniform.
- Reusable feature-level UI (CommonTable, FilterBar, FormSidebar, ViewSidebar, SubHeader, ComboSelect, DateField) lives in `src/components/common/` (see its README); new feature pages should compose these instead of re-building tables, filters or side panels.
