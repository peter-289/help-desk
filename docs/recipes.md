# Recipes

Short, exact steps for common changes in this repository. The navigation recipe below reflects the
single-shell / off-canvas drawer architecture (see `docs/adr/0002-single-shell-off-canvas-drawer.md`).

## Add a navigation item

Navigation has one data source: the permission-gated registry in `src/app/navigation.ts`. The header,
drawer, command palette and tests all read from it, so there is no sidebar or per-shell list to edit.

1. **Add the item to `navItems`** in `src/app/navigation.ts`:

   ```ts
   {
     label: 'Reports',
     icon: 'scroll-text', // pick an existing NavIcon or add one below
     route: '/reports',
     roles: ['helper', 'admin'], // use roles already defined in src/domain
     permission: 'metrics:read', // or anyOf: ['ticket:read:any', 'ticket:read:assigned']; optional feature
     // primary: true, // only for a role's primary call-to-action (requesters use this for New ticket)
   }
   ```

   Items are filtered by the principal's primary role (`admin` > `helper` > `requester`), the matching
   `permission`/`anyOf` entries, and any `feature` flag; `primary` items sort first. Use only existing
   permissions/feature flags unless you are intentionally changing permissions (outside the shell
   scope).

2. **Add any new icon mapping.** `NavIcon` is a string union in `src/app/navigation.ts`. If the item
   needs a new icon, add the union member there, import the `lucide-react` icon in
   `src/app/layouts/NavDrawer.tsx`, and add it to `navIcons`. The drawer renders icons at 20 px (`size-5`).

3. **Make sure the route exists and is guarded.** Add the route in `src/app/router.tsx` (if it does
   not already exist) with the same permission/role guard as the navigation item. Routes and guards
   are outside the shell layer; the item's `roles`/`permission`/`anyOf` must match the guard so the
   drawer never offers a dead or forbidden link.

4. **Update the expected lists in tests.**
   - `src/app/navigation.test.ts`: add the label to the relevant role and permission-filter
     assertions.
   - `src/app/layouts/NavDrawer.test.tsx`: add it to the expected labels in the persona `it.each`
     table.
   - `e2e/helpers.ts`: add it to the `navLabels` array for each affected persona; the drawer E2E specs
     (`e2e/shell-drawer.spec.ts`) use those lists for item count/order assertions.

5. **Run the gates:** `npm run check` and, with the dev server running, `npx playwright test`. There is
   no shell-specific change needed: `SearchPalette` receives all filtered nav items automatically and
   `New ticket` stays first for requesters because of `primary: true` and the sort in
   `getNavItems`.

## Related shell conventions

- Header composition lives in `src/app/layouts/AppHeader.tsx`; keep it to the menu button + brand on
  the left and Theme, Notifications, Account on the right.
- Drawer content is built in `src/app/layouts/NavDrawer.tsx` on top of `src/ui/Drawer.tsx`. Add
  primitives/components under `src/ui` (additive) and tokens/rules under `src/styles` only.
- Persona switching is not a navigation item or header control. Use `/demo`, the login quick buttons or
  `/demo?persona=requester|helper|admin`.
