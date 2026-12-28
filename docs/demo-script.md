# Demo Script

> Baseline note: the FE-1 repository snapshot used for FIX-1 does not contain the full demo
> walkthrough. This section documents the shell navigation and persona access that the demo uses and
> replaces any older instruction to switch personas from the signed-in header.

## Persona access

Persona switching is intentionally **not** available from the signed-in header or account menu. Use one
of the three supported entry points:

1. **Login quick buttons:** open `/login` and press `Sign in as Requester`, `Sign in as Helper` or
   `Sign in as Admin` in the `Quick sign-in` panel.
2. **Demo landing (`/demo`):** open `/demo` and use the `Persona quick sign-in` buttons. This page stays
   available from the account menu's `Demo landing` link while demo mode is enabled.
3. **Deep link:** open `/demo?persona=requester`, `/demo?persona=helper` or `/demo?persona=admin`. The
   deep link signs in and lands on that persona's home (`/`, `/queue` or `/admin`). An invalid value
   shows the invalid-persona message on `/demo`.

To change persona during a demo, sign out from the account menu (`Account menu` → `Sign out`), then use
`/demo`, `/login` or another `?persona=` deep link. The demo banner's `Reset demo data` and
`Simulate session expiry` controls remain available in demo mode.

## Shell walkthrough

1. Sign in as any persona. The header shows the menu button and `HelpDesk` brand on the left, and
   `Theme`, `Notifications` and the avatar account menu on the right. No sidebar, header search, top
   navigation or persona switcher is shown.
2. Open the main menu with the menu button (`Open main menu`). The modal drawer slides in from the left
   with the role-appropriate items: requesters see `New ticket` first, helpers see `My tickets`,
   `Queue`, `Schedule`, and admins see `Overview`, `All tickets`, `Users`, `Categories`, `Audit`.
3. Use the drawer's `Search` item or press `Ctrl/Cmd+K` to open the command palette and jump to a page.
4. Press `Escape`, click the close button or click anywhere outside the panel to dismiss the drawer;
   focus returns to the menu button. Choose a navigation item to navigate; the drawer closes and focus
   moves to the page's `main` region.
5. Open the `Theme` menu and choose `Light`, `Dark` or `System`; the icon reflects the choice and the
   preference persists across reloads. The account menu contains identity/role badges, account links,
   density (`Comfortable`/`Compact`) and `Sign out`, but no theme or role/persona switch.
6. Open `Notifications` to see the latest notifications, mark items or all items read, and use
   `View all notifications` to open `/notifications`.
