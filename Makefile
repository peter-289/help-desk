.DEFAULT_GOAL := help

.PHONY: help install dev build preview check lint typecheck format boundaries style-rules test test-e2e size verify-gates stories

help:
	@echo "HelpDesk Frontend targets:"
	@echo "  install       Install dependencies with npm ci"
	@echo "  dev           Start the Vite development server"
	@echo "  build         Run the production config guard and build to dist/"
	@echo "  preview       Preview the production build"
	@echo "  check         Run lint, typecheck, boundary rules, style rules and unit tests"
	@echo "  lint          Run ESLint"
	@echo "  typecheck     Run TypeScript with no emit"
	@echo "  format        Format files with Prettier"
	@echo "  boundaries    Check dependency-cruiser layer rules"
	@echo "  style-rules   Check token-only styling rules"
	@echo "  test          Run Vitest unit and component tests"
	@echo "  test-e2e      Run Playwright tests (dev server must be running)"
	@echo "  size          Check bundle budgets after a build"
	@echo "  verify-gates  Verify boundary, style and prod-config guards reject bad input"
	@echo "  stories       Run the user-stories documentation generator"

install:
	npm ci

dev:
	npm run dev

build:
	npm run build

preview:
	npm run preview

check:
	npm run check

lint:
	npm run lint

typecheck:
	npm run typecheck

format:
	npm run format

boundaries:
	npm run boundaries

style-rules:
	npm run style-rules

test:
	npm test

test-e2e:
	npm run test:e2e

size:
	npm run size

verify-gates:
	npm run verify-gates

stories:
	npm run stories
