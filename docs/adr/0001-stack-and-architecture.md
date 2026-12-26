# ADR 0001: Stack and Architecture Boundaries

- Status: Accepted
- Date: 2026-12-26

## Context

FE-1 establishes the product shell, a typed integration layer with mock and HTTP adapters, and the demo tooling. The scaffold must enforce the architecture and styling seams that FE-2 and FE-3 will replace later without rewriting feature code.

## Decision

1. Use Vite 8 with React 19 and TypeScript 6 (strict, plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, and `verbatimModuleSyntax`).
2. Use React Router 7's data router (`createBrowserRouter`) with route definitions kept in data.
3. Use Tailwind CSS v4 via `@tailwindcss/vite`. Tokens live in `src/styles/tokens.css`; a small legacy JS config is loaded with `@config` so semantic token families map cleanly to Tailwind utilities.
4. Use ESLint 9 with flat config, `typescript-eslint`, `eslint-plugin-react-hooks`, and `eslint-plugin-jsx-a11y`. ESLint 10 is not used because `eslint-plugin-jsx-a11y` currently declares support only through ESLint 9.
5. Enforce layer dependencies with `dependency-cruiser` in `npm run check`.
6. Use Vitest, Testing Library, MSW, and Playwright for tests.
7. Use Node 26 (the active LTS in this environment), recorded in `.nvmrc`, `package.json#engines`, and CI.

## Consequences

- Feature code can depend on `ui`, `domain`, `lib`, and `api` ports without depending on adapter internals.
- HTTP and mock adapters remain isolated behind `api/ports`.
- Replacing the placeholder theme in FE-2 is a token-value change.
- The ESLint major is temporarily one behind latest until `eslint-plugin-jsx-a11y` supports ESLint 10.
