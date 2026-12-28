# ADR 0002: Single Shell with an Off-Canvas Navigation Drawer and a Minimal Header

- Status: Accepted
- Date: 2026-12-28

## Context

The FE-1 shell split signed-in pages into Light and Workspace shells, with a persistent sidebar (and a
persisted collapsed preference), requester top-navigation links, a header search control and a header
persona switcher. The account menu also repeated theme control. The demo needs one clean, consistent
shell for all roles that keeps navigation discoverable without adding header clutter, while preserving
all persona capability outside the signed-in shell (`/demo`, login quick buttons and `?persona=` deep
links).

## Decision

1. Use one `AppShell` for every signed-in route and every role. Remove the Light/Workspace split, the
   persistent sidebar, its collapsed state/storage key, requester top-navigation and header search.
2. Make navigation a modal off-canvas drawer built on the existing Radix Dialog primitive: closed by
   default on every viewport, 280 px wide (`100vw - 48px` below 328 px), full `100dvh`, opened by a
   40 px menu button in the sticky 56 px header. Items come from the existing permission-gated
   `src/app/navigation.ts` registry. Requester `New ticket` is the first primary-styled item.
3. Reduce the header to: left, menu button + brand link to the role home; right, Theme, Notifications
   and Account, in that order, as 40 px controls with 4 px gaps, end-aligned to the gutter.
4. Move global search rather than dropping it: keep the `Ctrl/Cmd+K` command palette and add a
   `Search` item with a `Kbd` hint at the top of the drawer.
5. Give theme one control: a header icon button opening a three-option radio menu (`Light`, `Dark`,
   `System`) and remove the theme item from the account menu. Keep identity, profile/security/
   notification links, density, demo/design links and sign out in the account menu; remove all
   role/persona switching from the shell and account menu.
6. Keep persona switching on `/demo`, login quick buttons and `?persona=` deep links, and keep
   notifications behavior unchanged (unread badge capped at `9+`, latest five, mark read, full-list
   link).

## Alternatives considered

- **Keep a persistent sidebar (with collapse).** It gives one-click access to top-level routes on
  desktop, but it competes with page content, needs a separate collapsed mode and stored preference,
  behaves differently across breakpoints and still hides most navigation on mobile. It also preserves
  the shell split the fix is meant to remove.
- **Requester top-navigation / tabs.** This works for four requester links but does not generalize to
  helper or admin navigation, duplicates the drawer/header responsibilities and still needs a mobile
  drawer.
- **Keep header search and persona switcher.** The search input crowds the header and the persona
  switcher blurs the distinction between the signed-in session and the demo entry point; the command
  palette shortcut plus the drawer Search item covers search without occupying header space.
- **Theme radio inside the account menu.** One fewer header control, but theme is a frequent display
  preference and belongs at the top level; a single icon button also makes the active preference
  visible at a glance.

## Trade-off

Top-level navigation now takes one extra click compared with a persistent sidebar; there is no
one-click nav list on desktop. The cost is mitigated by:

- the always-available `Ctrl/Cmd+K` palette (also reachable from the drawer's `Search` item with its
  `Kbd` hint);
- the brand link in the header, which returns directly to the role's home page;
- page-level context/breadcrumbs where pages provide them;
- the drawer focusing the active item on open, so keyboard users can start from their current page;
- consistent, predictable behavior across mobile, tablet and desktop with one shell to maintain.

## Consequences

- Header and shell render a single composition for all personas; navigation visibility is controlled
  solely by the permission-gated registry.
- Drawer motion, z-index layering, focus restoration and route-close behavior are centralized in
  `AppShell`/`NavDrawer`/`ui/Drawer` and covered by unit tests and Playwright geometry/motion/a11y
  tests.
- Profile menus and account actions no longer mix with role/persona switching or theme selection.
- The removed sidebar/collapse/top-nav/search/persona code and tokens must not be reintroduced; adding
  a navigation item is a registry + icon-map change only (see `docs/recipes.md`).
- The shell is the first place to check on tight viewports: the header must stay at 320 px with no
  wrapping, and below 480 px the brand shows only its mark.

## References

- FIX-1: single shell, slide-in navigation drawer and simplified header
- `docs/design/design-system.md`
- `src/app/layouts/AppShell.tsx`, `src/app/layouts/AppHeader.tsx`, `src/app/layouts/NavDrawer.tsx`
- `src/app/navigation.ts`, `src/ui/Drawer.tsx`, `src/styles/shell.css`, `src/styles/tokens.css`
