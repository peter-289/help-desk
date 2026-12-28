# HelpDesk Design System

This document records the design-system rules for the signed-in shell. Shell tokens live in
`src/styles/tokens.css` and shell layout/animation rules live in `src/styles/shell.css`. Use semantic
tokens only: no raw colors, font literals or z-index literals in components.

## Shell

- Every signed-in route uses one `AppShell` (`src/app/layouts/AppShell.tsx`) for every role. There is
  no Light/Workspace shell split and no persistent or collapsible sidebar.
- The shell renders, in order: a skip link to `#main-content`, the optional demo banner, `AppHeader`,
  the `NavDrawer`, `main#main-content` (`tabIndex={-1}`) and the `SearchPalette`.
- Page content uses the full width with 16 px inline gutters on mobile and 24 px from the `sm`
  breakpoint. `html` sets `scrollbar-gutter: stable` and `scroll-padding-top: var(--header-height)` so
  focus targets are not hidden by the sticky header and opening the drawer does not shift the page.
- Print styles hide the drawer panel, scrim and header actions.

## Header

- `AppHeader` is 56 px (`--header-height`) tall, sticky at the top, with one 1 px subtle bottom border,
  no shadow, surface background and `--z-header`.
- Left side: a 40 px `MenuButton` (icon only, `aria-label="Open main menu"`, `aria-expanded`,
  `aria-controls="main-navigation-drawer"`) followed by the brand link. The brand shows its mark plus
  the `HelpDesk` wordmark from 480 px upward; below 480 px only the mark is visible. The accessible name
  stays `HelpDesk` and the link points to the role's home.
- Right side: exactly three 40 px controls, in this order: **Theme**, **Notifications**, **Account**,
  with 4 px (`gap-1`) between them, end-aligned to the header gutter. Each control must remain 40 × 40 px
  and fit at 320 px without wrapping.
- The header never contains a search box, breadcrumbs, extra links, or role/persona switching. The
  header is the `banner` landmark.
- Header menus are non-modal dropdowns/popovers that share one open state. Opening one closes the
  others; when a menu replaces another, the closing menu does not steal focus from the newly opened
  one. Each closes on Escape and outside press and returns focus to its trigger.

## Navigation drawer

- `NavDrawer` is built on the additive `ui/Drawer` primitive (Radix Dialog) and is a modal dialog named
  `Main menu` (`role="dialog"`, `aria-modal="true"`). It is closed by default on every viewport and is
  not in the tab order or accessibility tree while closed.
- Geometry: fixed to the inline start and block edges, `width: var(--drawer-width)` (280 px), capped at
  `calc(100vw - 48px)` so a tap area remains below 328 px, `height: 100dvh`, `overflow-y: auto`,
  `overscroll-behavior: contain`, 12 px padding plus `env(safe-area-inset-bottom)` on the bottom, a 1 px
  inline-end border, surface background and the `--shadow-xl` elevation. Forced-colors mode keeps the
  inline-end edge visible with `CanvasText`.
- Layering uses tokens only: `--z-header` (30) < `--z-scrim` (40) < `--z-drawer` (50) < `--z-popover`
  (60). The scrim (`--color-scrim`, light 40% and dark 60%) covers the whole viewport, including the
  header and demo banner, with no blur.
- Content: a small drawer header with the brand and a close icon button, then a `Search` button with a
  `Kbd` hint, then permission-gated items from `src/app/navigation.ts` in `<nav aria-label="Main">`.
  At most two lightly labelled sections are shown (`Quick actions` and `Navigation`). There are no
  accordions, counters or footer links.
- Requesters see `New ticket` first as the primary-styled item (`primary: true`). Each item has a
  20 px icon, label and a 44 px row (40 px with compact density). The active item uses a leading
  indicator bar, heavier weight, tint and `aria-current="page"`.
- Focus and dismissal: opening moves focus to the active item or first item and traps Tab inside the
  modal. Outside presses and the scrim close the drawer and are consumed (they do not activate the page
  underneath); a press on a non-interactive part of the panel does nothing; Escape, the close button
  and nav links close it. Dismissal without navigation returns focus to the menu button; navigation
  closes the drawer and moves focus to `#main-content`; the Search item closes the drawer and opens the
  command palette.
- Motion: the panel animates only `transform` from `translateX(-100%)` to `0` (mirrored for RTL),
  280 ms with the decelerate easing `cubic-bezier(0, 0, 0, 1)` on enter and 200 ms with the accelerate
  easing `cubic-bezier(0.3, 0, 1, 1)` on exit. The scrim animates only `opacity` for 200 ms. Animations
  are keyed on Radix `data-state` so exit finishes before unmount. Width, inset and box-shadow are never
  animated. With `prefers-reduced-motion: reduce`, the panel and scrim use a 120 ms linear opacity-only
  fade (no slide).

## Theme menu

- One 40 px icon button in the header, `aria-label="Theme"`, opens a menu radio group with `Light`,
  `Dark` and `System` (`menuitemradio` with a check on the selected option). The button icon reflects
  the selected preference: sun, moon or monitor.
- Choosing an option applies `data-theme` immediately through the existing `ThemeProvider`, persists
  `helpdesk-theme` and works with arrow keys and Escape. `public/theme-init.js` applies the stored
  preference before paint so there is no flash.
- The account menu has no theme item: there is one theme control in one place.

## Account menu

- Trigger: a 40 px avatar button with initials and `aria-label="Account menu"`. The menu is 256 px
  (`w-64`), opens aligned to the end of the trigger, closes on outside press and Escape, and is mutually
  exclusive with the other header menus.
- Identity block: display name, email and read-only role badges (not interactive menu items).
- Preserved items: Profile (`/account/profile`), Security (`/account/security`), Notification
  preferences (`/account/notifications`), demo links when demo mode is enabled (`/demo/stories` and
  `/demo`), Design system when enabled (`/design-system`), density radio (`Comfortable` / `Compact`
  persisted as `helpdesk-density`) and Sign out.
- The account menu contains no role, persona or "view as" switch and no theme switcher. Persona
  switching lives only on `/demo`, the login quick sign-in buttons and `?persona=` deep links.

## Notifications

- Trigger: 40 px bell button with `aria-label="Notifications, N unread"` and `aria-haspopup="dialog"`.
  When unread count is above zero, a badge shows the count capped at `9+` and never communicates state
  by color alone.
- Popover (`role="dialog"` named `Notifications`) lists the latest five notifications with title, body,
  relative time and an `Unread` marker, plus loading, error/retry and empty states. It offers
  `Mark all as read` while unread items exist and a `View all notifications` link to `/notifications`.
  Selecting an unread notification marks it read and opens its ticket (or `/notifications` when it has
  no ticket). Failed mutations surface a toast error.
- Badge and avatar text are rendered through CSS pseudo-content (`data-badge`, `data-initials`) so the
  trigger's accessible name remains exact without an axe label/content mismatch.

## Command palette

- `Ctrl/Cmd+K` toggles the search palette; the drawer's `Search` item closes the drawer and opens it.
  The palette is a dialog named `Search` with an input that opens focused, routes from the navigation
  registry plus Profile, Security, Notifications and Notification settings, and a no-results message.
- Selecting a route navigates, closes the palette and focuses `#main-content`; dismissing it returns
  focus to the menu button.

## Accessibility and verification

- Targets are at least 24 px; header controls and the menu trigger are 40 px. Focus is always visible.
- Automated checks: `npm run style-rules` rejects raw colors/fonts in TSX/CSS-in-TS styling, boundary
  rules enforce layering, and `e2e/shell-a11y.spec.ts` runs axe with the drawer closed/open and each
  header menu open in both themes (zero serious or critical findings).
- Baseline note: the FE-2 `npm run design:check` script and contrast-check script referenced by the FIX
  prompt are not present in this repository baseline; token usage and axe are enforced by the checks
  that do exist.

## Related

- ADR 0002: `docs/adr/0002-single-shell-off-canvas-drawer.md`
- Tokens: `src/styles/tokens.css`
- Shell rules: `src/styles/shell.css`
