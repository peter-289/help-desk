# Architecture

This document is the reference for the HelpDesk Frontend architecture. It expands the overview in the
[root README](../README.md) and should be read with the decision records in
[docs/adr/0001-stack-and-architecture.md](adr/0001-stack-and-architecture.md) and
[docs/adr/0002-single-shell-off-canvas-drawer.md](adr/0002-single-shell-off-canvas-drawer.md).

## System context

HelpDesk Frontend is a static React single-page application built by Vite. It talks to the outside world
through one typed port, `HelpdeskApi` in `src/api/ports/index.ts`. Two interchangeable adapters implement
that port:

- `src/api/mock` is a deterministic, browser-resident backend used for demos and tests. It keeps its
  database in `localStorage` and its session in `sessionStorage`.
- `src/api/http` is the real HTTP adapter for a backend that implements [the API contract](api-contract.md).

The adapter is selected at startup from `VITE_API_MODE` (`mock` or `http`). Feature code, pages and styles
do not know which adapter is active.

```mermaid
flowchart TD
    Browser["Browser UI<br/>app/ · pages/ · features/ · ui/"] --> ApiContext["api/context.tsx<br/>useApi()"]
    ApiContext --> Port["api/ports<br/>HelpdeskApi interface"]
    Mock["api/mock<br/>in-browser backend + seeded store"] --> Port
    Http["api/http<br/>fetch adapter + DTO mappers"] --> Port
    Http --> Backend["External HelpDesk backend /v1<br/>(outside this repository)"]
    Mock --> Domain["domain/<br/>pure types, roles, permissions, lifecycle, schemas"]
    Http --> Domain
    Browser --> Domain
    Browser --> Lib["lib/<br/>format, dates, storage, logger, url, ids"]
    Styles["styles/<br/>tokens, themes, base and shell CSS"] -.-> Browser
```

## Layers and dependency rules

Dependency direction is enforced by dependency-cruiser (`.dependency-cruiser.cjs`) and runs as part of
`npm run check`. There are no circular dependencies.

| Layer            | Responsibility                                                                                                                                                                                                   | Allowed project imports                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `src/domain/`    | Pure domain types, roles, permission catalogue, ticket status/action rules, Zod schemas. No React, browser APIs or project state.                                                                                | `domain` only                                             |
| `src/lib/`       | Generic helpers: formatting, dates, ids, storage, URL safety, logger, accessibility utilities.                                                                                                                   | `domain`, `lib`                                           |
| `src/ui/`        | Generic, domain-agnostic design-system primitives (`Button`, `Dialog`, `Drawer`, `Menu`, etc.). Styling uses semantic tokens.                                                                                    | `lib`, `ui`                                               |
| `src/api/ports/` | `HelpdeskApi` interface and input/result types expressed in domain types. Adapters never expose DTOs through it.                                                                                                 | `domain`, `api/ports`                                     |
| `src/api/mock/`  | Mock backend: seeded store, lifecycle and permission enforcement, latency scenarios, persistence and reset.                                                                                                      | `domain`, `lib`, `api/ports`, `api/mock`, `api/errors.ts` |
| `src/api/http/`  | HTTP transport, session/refresh handling, RFC 9457 problem-details parsing, snake_case DTOs and mappers.                                                                                                         | `domain`, `lib`, `api/ports`, `api/http`, `api/errors.ts` |
| `src/features/`  | Domain-facing UI, hooks, copy and validation for auth, tickets, solutions, comments, scheduling, dashboard, admin, account, notifications, demo and common composites. Each feature exposes a public `index.ts`. | `domain`, `lib`, `ui`, `api`, `features`                  |
| `src/pages/`     | Thin route components that compose features for public, requester, staff, admin, account, demo and system screens.                                                                                               | `domain`, `lib`, `ui`, `features`, `pages`                |
| `src/app/`       | Composition root: environment/config, providers, data router, guards, navigation registry, layouts and the single signed-in shell.                                                                               | `domain`, `lib`, `ui`, `api`, `features`, `pages`, `app`  |
| `src/styles/`    | Primitive/semantic tokens, light/dark themes, base styles and shell motion/z-index tokens.                                                                                                                       | CSS imported from `src/main.tsx`                          |
| `src/main.tsx`   | Entry point: mounts `RouterProvider` and loads global styles.                                                                                                                                                    | `app`, `styles`                                           |

Additional conventions:

- `api/http` and `api/mock` never import each other. DTO shapes and mapping live only in `api/http`.
- Pages never call `api/` directly; they compose features, which obtain the adapter through `useApi()`.
- Shared cross-feature UI lives in `features/common`; pages compose feature public APIs.
- User-facing copy is kept in per-feature `copy.ts` files.
- Styling under `features/` and `pages/` is token-only. `scripts/check-style-rules.mjs` rejects raw color
  literals, arbitrary color utilities, Tailwind default palette classes and inline color/font styles.

## Runtime composition

1. `src/main.tsx` mounts `RouterProvider` with the route table from `src/app/router/routes.tsx`.
2. `App` validates environment variables with Zod (`src/app/config/env.ts`). If configuration is invalid,
   it renders `ConfigErrorPage` instead of the app.
3. `AppProviders` creates the selected API adapter once and installs providers in this order:
   `QueryProvider` -> `ApiProvider` -> `FeatureFlagsProvider` -> `ThemeProvider` -> `AuthProvider`.
4. Routes are lazy-loaded. Guards enforce access:
   - `RequireAuth` redirects unauthenticated users to `/login?next=<safe relative path>`.
   - `RequirePermission` redirects authenticated users without the required permission to `/forbidden`.
   - `RequireFeature` renders not-found for disabled demo or design-system routes.
5. All signed-in routes render inside one `AppShell`: a sticky header with a menu button, brand link,
   theme menu, notifications and account menu, plus a modal off-canvas navigation drawer. Drawer items
   come from the permission-filtered `src/app/navigation.ts` registry.

## Data flow and state ownership

- **Server state:** TanStack Query caches results returned by `HelpdeskApi`. Mutations and queries call
  the port through `useApi()`; invalidating keys refreshes dependent views.
- **Client state:** React context only. `AuthProvider` owns the principal/session UI state,
  `ThemeProvider` owns theme preference, `FeatureFlagsProvider` owns compile-time feature flags and
  `ApiProvider` owns the adapter instance. There is no Redux/Zustand/MobX store.
- **URL state:** Filters, tabs, cursors and view options are intended to live in URL search params so
  views are shareable and Back/Forward work.
- **Domain logic:** Permission checks, role mapping, `availableActions` and validation schemas are pure
  functions in `src/domain` and are unit-tested independently of React and adapters.
- **Mock persistence:** `api/mock` seeds a deterministic database and stores it under `helpdesk.mock.db`
  in `localStorage`; the mock session uses `helpdesk.mock.session` in `sessionStorage`. Loading checks
  the stored version and reseeds on a mismatch. `/demo` and the demo banner call `api.demo.reset()` to
  clear and reseed data.
- **HTTP persistence:** the HTTP adapter keeps the access token in memory only. Cookie-based refresh
  and session expiry are owned by the backend and coordinated in `api/http/session.ts`.

## Errors and authentication

- Both adapters throw `ApiError` (`src/api/errors.ts`) with normalized fields such as kind, status,
  problem type, request id, retry-after and field errors. `api/http/problem.ts` parses RFC 9457
  `application/problem+json` responses; the mock adapter returns equivalent problem types.
- The mock adapter simulates personas, MFA, session expiry, latency and failure scenarios. Demo
  personas are available from `/login` quick buttons, `/demo` and `?persona=` deep links.
- HTTP mode sends requests to `VITE_API_BASE_URL` with `X-Request-ID`, handles problem responses and
  single-flight refresh, and emits `signed_out` reasons back through `onSessionChange`. The input is
  provisional where noted in [docs/api-contract.md](api-contract.md) and
  [docs/backend-change-requests.md](backend-change-requests.md).

## Build and hosting

`npm run build` runs `scripts/guard-prod-config.mjs` first, then Vite writes a static site to `dist/`.
The guard rejects `VITE_API_MODE=http` together with `VITE_DEMO_MODE=true`. `netlify.toml` and
`vercel.json` provide SPA fallback routing for static hosts. `public/` contains security headers,
redirects and the pre-paint theme script (`theme-init.js`).

## Related documents

- [API contract](api-contract.md) and [backend change requests](backend-change-requests.md)
- [Design system](design/design-system.md)
- [Recipes](recipes.md) and [demo script](demo-script.md)
- [Root README](../README.md)
