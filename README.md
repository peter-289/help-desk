# HelpDesk Frontend

[![CI](https://github.com/peter-289/help-desk/actions/workflows/ci.yml/badge.svg)](https://github.com/peter-289/help-desk/actions/workflows/ci.yml)
[![Status: MVP demo](https://img.shields.io/badge/status-MVP%20demo-blue)](#scope--non-goals)
[![License: UNLICENSED](https://img.shields.io/badge/license-UNLICENSED-lightgrey)](package.json)

HelpDesk Frontend is a role-aware help desk web client that lets requesters raise and track tickets, helpers
resolve them through step-by-step solutions and on-site visits, and admins monitor and manage the service —
backed by either a realistic in-browser mock backend or a real HTTP API.

## Architecture

The app is a static React + Vite single-page application. `src/app` is the composition root (environment,
providers, router, guards and the single signed-in shell); `src/pages` hosts thin route screens; and
`src/features` contains domain-facing UI and logic built on `src/ui` primitives, pure `src/domain` rules and
`src/lib` helpers. All server access goes through the typed `HelpdeskApi` port in `src/api/ports`; the adapter
chosen by `VITE_API_MODE` is either `src/api/mock` (seeded, browser-persisted mock backend) or `src/api/http`
(real `fetch` adapter with DTO mapping and session refresh).

```mermaid
flowchart TD
    UI["Browser UI<br/>app/ · pages/ · features/ · ui/"] --> Api["api/context · useApi()"]
    Api --> Port["api/ports · HelpdeskApi"]
    Mock["api/mock · in-browser backend"] --> Port
    Http["api/http · fetch adapter"] --> Port
    Http --> Backend["External HelpDesk backend /v1<br/>(not in this repository)"]
    Mock --> Domain["domain/ · pure types, permissions, lifecycle, schemas"]
    Http --> Domain
    UI --> Domain
    UI --> Lib["lib/ · formatting, storage, logger, URL, ids"]
    Styles["styles/ · design tokens, themes, shell CSS"] -.-> UI
```

See **[docs/architecture.md](docs/architecture.md)** for the full layer and dependency rules, runtime
composition, data flow, auth/session handling, and build/hosting details.

## Prerequisites & Quickstart

### Option A — Docker Compose

Prerequisite: Docker Desktop or Docker Engine with Compose v2.

```powershell
docker compose up
```

Open <http://localhost:3000>. The `app` service uses `node:26-bookworm-slim`, runs `npm ci` inside the
container, and starts Vite bound to `0.0.0.0:3000` with the mock API defaults. Demo mode is on: use the quick
sign-in buttons on `/login` or the persona links on `/demo`.

### Option B — Local Node.js + Make

Prerequisites:

- Node.js 26.x (`.nvmrc`; also enforced by `package.json#engines`)
- npm (bundled with Node.js)
- GNU Make (or run the equivalent `npm` scripts listed below)
- Optional for end-to-end tests: Playwright Chromium (`npx playwright install chromium`)

```powershell
make install
make dev
```

Vite starts at <http://localhost:3000> and opens your browser. Defaults from `.env.example` are built into
the app, so a `.env` file is optional. To override them, copy the example first:

```powershell
Copy-Item .env.example .env
```

Command Prompt equivalent: `copy .env.example .env`.

## Configuration

`src/app/config/env.ts` validates configuration with Zod at startup; invalid values show a full-screen
configuration error instead of a broken app. Vite loads variables from `.env` at dev/build time. Every
`VITE_*` value is public in the browser bundle — never put secrets in them.

| Variable                    | Default in `.env.example` | Purpose                                                                                  |
| --------------------------- | ------------------------- | ---------------------------------------------------------------------------------------- |
| `VITE_API_MODE`             | `mock`                    | Selects the API adapter: `mock` for the in-browser backend or `http` for a real backend. |
| `VITE_API_BASE_URL`         | `/v1`                     | Base URL of the backend API used in `http` mode.                                         |
| `VITE_API_TIMEOUT_MS`       | `15000`                   | Default request deadline in milliseconds.                                                |
| `VITE_DEMO_MODE`            | `true`                    | Enables demo tooling, the demo banner and persona quick sign-in.                         |
| `VITE_ENABLE_DESIGN_SYSTEM` | `true`                    | Enables the `/design-system` gallery route.                                              |
| `VITE_BASE_PATH`            | `/`                       | Deploy sub-path setting (for example GitHub Pages); `/` by default.                      |
| `VITE_MOCK_LATENCY`         | `realistic`               | Mock adapter latency profile: `off`, `fast`, `realistic` or `slow`.                      |
| `VITE_APP_VERSION`          | `0.0.0`                   | Version label shown in the public/auth layouts.                                          |

Production builds with `VITE_API_MODE=http` and `VITE_DEMO_MODE=true` are rejected by
`scripts/guard-prod-config.mjs` before Vite builds.

## Development, Migrations & Testing

### Development

Make targets are thin wrappers around npm scripts; every command works in PowerShell and Command Prompt.

| Task                 | Make                        | npm                               | Notes                                                               |
| -------------------- | --------------------------- | --------------------------------- | ------------------------------------------------------------------- |
| Install dependencies | `make install`              | `npm ci`                          | Reproducible install from `package-lock.json`.                      |
| Dev server           | `make dev`                  | `npm run dev`                     | Vite on <http://localhost:3000>.                                    |
| Production build     | `make build`                | `npm run build`                   | Prebuild config guard, then static output in `dist/`.               |
| Preview build        | `make preview`              | `npm run preview`                 | Serve `dist/` locally.                                              |
| Full check           | `make check`                | `npm run check`                   | `lint` + `typecheck` + `boundaries` + `style-rules` + `test`.       |
| Lint / format        | `make lint` / `make format` | `npm run lint` / `npm run format` | ESLint / Prettier.                                                  |
| Typecheck            | `make typecheck`            | `npm run typecheck`               | `tsc --noEmit`.                                                     |
| Architecture rules   | `make boundaries`           | `npm run boundaries`              | dependency-cruiser layer rules.                                     |
| Token styling rules  | `make style-rules`          | `npm run style-rules`             | Rejects raw colors and forbidden styling patterns.                  |
| Bundle budget        | `make size`                 | `npm run size`                    | `size-limit` check against `dist/` (build first).                   |
| Guard self-test      | `make verify-gates`         | `npm run verify-gates`            | Proves boundary, style and prod-config guards reject violations.    |
| Story generator      | `make stories`              | `npm run stories`                 | Runs `scripts/gen-user-stories.mjs` (placeholder in this snapshot). |

`netlify.toml` and `vercel.json` configure static SPA hosting with fallback to `index.html`. CI
(`.github/workflows/ci.yml`) runs lint, typecheck, boundaries, style-rules, unit tests, build and size on
Node 26.

### Migrations

This repository contains no database or server schema, so there are **no database migrations** to run.

- **Mock persistence:** the demo database lives in `localStorage` under `helpdesk.mock.db`, and its mock
  session in `sessionStorage` under `helpdesk.mock.session`. The stored data is versioned; when the version
  does not match the current mock store, it reseeds automatically. To reset manually, use **Reset demo data**
  on `/demo` or in the demo banner.
- **API contract changes:** update the HTTP DTOs and mappers in `src/api/http/` and
  [docs/api-contract.md](docs/api-contract.md). Backend assumptions are tracked in
  [docs/backend-change-requests.md](docs/backend-change-requests.md).

### Testing

| Command                                      | What it runs                                                                                                                                                |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make test` / `npm test`                     | Vitest unit and component suites (`src/**/*.{test,spec}.{ts,tsx}`, jsdom).                                                                                  |
| `npm test -- --coverage`                     | Same suite with V8 coverage (`coverage/`).                                                                                                                  |
| `make test-e2e` / `npm run test:e2e`         | Playwright specs in `e2e/` against `http://localhost:3000`. Start the dev server in another terminal first, and run `npx playwright install chromium` once. |
| `make verify-gates` / `npm run verify-gates` | Negative checks that the boundary, style and production-config guards fail on violations.                                                                   |
| `make size` / `npm run size`                 | Initial JS bundle budget from `.size-limit.json`; run after `make build`.                                                                                   |
| `make check` / `npm run check`               | The local quality gate used before committing (also run in CI with build and size).                                                                         |

## Scope / Non-Goals

**In scope:** the browser SPA for requesters, helpers and admins; auth, ticket lifecycle, solutions,
scheduling, comments, notifications, admin views, audit, categories, demo tooling and the design-system
gallery; the mock backend used for demos/tests; and the real HTTP adapter behind the same typed port.

**Explicit non-goals — what this repository does not cover:**

- **No backend service, database, object storage or schema migrations.** Server-side business rules,
  authorization enforcement, persistence, email/SMS delivery, virus scanning, audit storage and refresh
  cookie issuance belong to the backend; UI permission checks are a usability aid only.
- **No production secrets or identity infrastructure.** MFA/TOTP, session issuance and email
  verification/reset are simulated in mock mode or delegated to the backend in HTTP mode.
- **No real-time push, WebSockets, SMS/push notifications or offline write queue.** Mocked in-app
  notifications and simulated emails are demo conveniences.
- **No native mobile or desktop apps, PWA install/offline mode, or i18n translations.** Copy is centralized
  in per-feature `copy.ts` files, but the UI ships in English only.
- **No production deployment/provisioning or cloud monitoring.** Only static build output and example
  Netlify/Vercel SPA configuration are provided.
- **No third-party error-reporting integration.** Errors are normalized and logged locally; wiring a vendor
  reporter is left to an integration point.
