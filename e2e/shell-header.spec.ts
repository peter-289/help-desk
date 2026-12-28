import { test, expect } from '@playwright/test';
import {
  accountButton,
  drawer,
  ensureSignedIn,
  getHeaderMetrics,
  menuButton,
  notificationsButton,
  openDrawer,
  personas,
  signIn,
  themeButton,
  waitForDrawerGone,
  waitForDrawerSettled,
} from './helpers';

test.use({ channel: 'chrome' });

const requester = personas[0]!;

const identities: Record<string, { name: string; email: string }> = {
  requester: { name: 'Wanjiru Mwangi', email: 'wanjiru.mwangi@demo.example' },
  helper: { name: 'Kevin Kiptoo', email: 'kevin.kiptoo@demo.example' },
  admin: { name: 'Faith Wambui', email: 'faith.wambui@demo.example' },
};

test.describe('header audit', () => {
  for (const persona of personas) {
    test(`${persona.id} header and account menu`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, persona);

      const metrics = await getHeaderMetrics(page);
      expect(metrics).not.toBeNull();
      if (!metrics) {
        return;
      }

      expect(metrics.box.height).toBeCloseTo(56, 1);
      expect(metrics.box.y).toBeGreaterThanOrEqual(0);
      expect(metrics.position).toBe('sticky');
      expect(metrics.top).toBe('0px');
      expect(metrics.borderBottomWidth).toBe('1px');
      expect(metrics.boxShadow).toBe('none');
      expect(metrics.paddingLeft).toBe(24);
      expect(metrics.paddingRight).toBe(24);
      expect(metrics.box.width).toBeCloseTo(metrics.bodyWidth, 1);
      expect(metrics.nonControlNodes).toBe(0);

      // Left side: only menu button + brand link.
      expect(metrics.links).toHaveLength(1);
      expect(metrics.links[0]!.label).toBe('HelpDesk');
      expect(metrics.links[0]!.box.x).toBeGreaterThan(metrics.box.x + metrics.paddingLeft + 40);
      const brandHref = await page.getByRole('link', { name: 'HelpDesk' }).getAttribute('href');
      expect(brandHref).toBe(persona.home);

      // Right side: exactly Theme, Notifications, Account in that order.
      expect(metrics.buttons).toHaveLength(4);
      const menu = metrics.buttons[0]!;
      expect(menu.label).toBe('Open main menu');
      expect(menu.box.x).toBeCloseTo(metrics.box.x + metrics.paddingLeft, 1);
      expect(menu.box.width).toBeCloseTo(40, 1);
      expect(menu.box.height).toBeCloseTo(40, 1);

      const right = metrics.buttons.slice(1);
      expect(right[0]!.label).toBe('Theme');
      expect(right[1]!.label).toMatch(/^Notifications, \d+ unread$/);
      expect(right[2]!.label).toBe('Account menu');
      for (const control of right) {
        expect(control.box.width).toBeCloseTo(40, 1);
        expect(control.box.height).toBeCloseTo(40, 1);
        expect(control.box.y).toBeCloseTo(right[0]!.box.y, 1);
      }
      expect(right[1]!.box.x - right[0]!.box.right).toBeCloseTo(4, 1);
      expect(right[2]!.box.x - right[1]!.box.right).toBeCloseTo(4, 1);
      expect(right[2]!.box.right).toBeCloseTo(metrics.box.right - metrics.paddingRight, 1);

      const headerText = (await page.getByRole('banner').innerText()).toLowerCase();
      expect(headerText).not.toMatch(/persona|view as|switch role|switch persona/);

      // Account menu contents preserve identity, routes, density, sign-out and demo links.
      await accountButton(page).click();
      const accountMenu = page.getByRole('menu');
      await expect(accountMenu).toBeVisible();
      const identity = identities[persona.id]!;
      await expect(accountMenu.getByText(identity.name, { exact: true })).toBeVisible();
      await expect(accountMenu.getByText(identity.email, { exact: true })).toBeVisible();
      const badge = accountMenu.getByText(persona.roleLabel, { exact: true });
      await expect(badge).toBeVisible();
      expect(
        await badge.evaluate(
          (element) =>
            element.closest('button, a, [role="menuitem"], [role="menuitemradio"]') === null,
        ),
      ).toBe(true);
      await expect(accountMenu.getByText('Roles:', { exact: true })).toBeVisible();

      await expect(accountMenu.getByRole('menuitem', { name: 'Profile' })).toHaveAttribute(
        'href',
        '/account/profile',
      );
      await expect(accountMenu.getByRole('menuitem', { name: 'Security' })).toHaveAttribute(
        'href',
        '/account/security',
      );
      await expect(
        accountMenu.getByRole('menuitem', { name: 'Notification preferences' }),
      ).toHaveAttribute('href', '/account/notifications');
      await expect(accountMenu.getByRole('menuitem', { name: 'Demo stories' })).toHaveAttribute(
        'href',
        '/demo/stories',
      );
      await expect(accountMenu.getByRole('menuitem', { name: 'Demo landing' })).toHaveAttribute(
        'href',
        '/demo',
      );
      await expect(accountMenu.getByRole('menuitem', { name: 'Design system' })).toHaveAttribute(
        'href',
        '/design-system',
      );
      await expect(accountMenu.getByRole('menuitemradio', { name: 'Comfortable' })).toHaveAttribute(
        'aria-checked',
        'true',
      );
      await expect(accountMenu.getByRole('menuitemradio', { name: 'Compact' })).toHaveAttribute(
        'aria-checked',
        'false',
      );
      await expect(accountMenu.getByRole('menuitem', { name: 'Sign out' })).toBeVisible();

      // No role/persona switch or theme item in the account menu.
      await expect(accountMenu.getByRole('combobox')).toHaveCount(0);
      await expect(
        accountMenu.getByRole('menuitemradio', { name: /light|dark|system/i }),
      ).toHaveCount(0);
      await expect(accountMenu.getByRole('option')).toHaveCount(0);
      const accountText = (await accountMenu.innerText()).toLowerCase();
      expect(accountText).not.toMatch(/persona|view as|switch role|switch persona/);
      expect(accountText).not.toMatch(/\btheme\b/);

      // Opens aligned to the end of its trigger.
      const triggerBox = await accountButton(page).boundingBox();
      const menuBox = await accountMenu.boundingBox();
      expect(triggerBox).not.toBeNull();
      expect(menuBox).not.toBeNull();
      if (triggerBox && menuBox) {
        expect(menuBox.x + menuBox.width).toBeCloseTo(triggerBox.x + triggerBox.width, 0);
        expect(menuBox.width).toBeCloseTo(256, 0);
      }

      await page.keyboard.press('Escape');
      await expect(accountMenu).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Account menu' })).toBeFocused();

      // Closes on outside press.
      await page.getByRole('button', { name: 'Account menu' }).click();
      await expect(accountMenu).toBeVisible();
      await page.mouse.click(4, 500);
      await expect(accountMenu).toHaveCount(0);
    });
  }
});

test.describe('header across viewports', () => {
  for (const viewport of [
    { width: 390, height: 844, padding: 16 },
    { width: 820, height: 1180, padding: 24 },
    { width: 1440, height: 900, padding: 24 },
  ]) {
    test(`right cluster aligned to gutter at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await signIn(page, requester);
      const metrics = await getHeaderMetrics(page);
      expect(metrics).not.toBeNull();
      if (!metrics) {
        return;
      }
      expect(metrics.paddingLeft).toBe(viewport.padding);
      expect(metrics.paddingRight).toBe(viewport.padding);
      expect(metrics.buttons).toHaveLength(4);
      expect(metrics.links).toHaveLength(1);
      const account = metrics.buttons.find((button) => button.label === 'Account menu');
      expect(account).toBeTruthy();
      expect(account!.box.right).toBeCloseTo(metrics.box.right - viewport.padding, 1);
      expect(metrics.box.right).toBeLessThanOrEqual(viewport.width);
      const headerText = await page.getByRole('banner').innerText();
      expect(headerText).not.toMatch(/persona|view as|switch role/i);
    });
  }
});

test.describe('header menu exclusivity', () => {
  test('opening one header menu closes the others in one click', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);

    const signOutItem = page.getByRole('menuitem', { name: 'Sign out' });
    const lightItem = page.getByRole('menuitemradio', { name: 'Light' });
    const notificationsDialog = page.getByRole('dialog', { name: 'Notifications' });

    await page.getByRole('button', { name: 'Account menu' }).click();
    await expect(signOutItem).toBeVisible();

    await page.getByRole('button', { name: 'Theme' }).click();
    await expect(signOutItem).toBeHidden();
    await expect(lightItem).toBeVisible();

    await notificationsButton(page).click();
    await expect(lightItem).toBeHidden();
    await expect(notificationsDialog).toBeVisible();

    await page.getByRole('button', { name: 'Theme' }).click();
    await expect(notificationsDialog).toBeHidden();
    await expect(lightItem).toBeVisible();

    await page.getByRole('button', { name: 'Account menu' }).click();
    await expect(lightItem).toBeHidden();
    await expect(signOutItem).toBeVisible();

    await notificationsButton(page).click();
    await expect(signOutItem).toBeHidden();
    await expect(notificationsDialog).toBeVisible();

    await page.getByRole('button', { name: 'Account menu' }).click();
    await expect(notificationsDialog).toBeHidden();
    await expect(signOutItem).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(signOutItem).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Account menu' })).toBeFocused();
  });
});

test.describe('theme menu', () => {
  test('applies and persists Light, Dark and System with no flash', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);

    await expect(page.locator('html')).toHaveAttribute('data-theme', /light|dark/);
    await page.getByRole('button', { name: 'Theme' }).click();
    const options = page.getByRole('menuitemradio');
    await expect(options).toHaveCount(3);
    expect((await options.allTextContents()).map((text) => text.trim())).toEqual([
      'Light',
      'Dark',
      'System',
    ]);
    await expect(page.getByRole('menuitemradio', { name: 'System' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await page.getByRole('menuitemradio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => localStorage.getItem('helpdesk-theme'))).toBe('dark');
    await expect(themeButton(page).locator('svg')).toHaveClass(/lucide-moon/);

    await page.addInitScript(() => {
      window.addEventListener('DOMContentLoaded', () => {
        (window as Window & { __themeAtDcl?: string | null }).__themeAtDcl =
          document.documentElement.getAttribute('data-theme');
      });
    });
    await page.reload({ waitUntil: 'networkidle' });
    await ensureSignedIn(page, requester);
    expect(
      await page.evaluate(() => (window as Window & { __themeAtDcl?: string | null }).__themeAtDcl),
    ).toBe('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(themeButton(page).locator('svg')).toHaveClass(/lucide-moon/);

    await page.getByRole('button', { name: 'Theme' }).click();
    await page.getByRole('menuitemradio', { name: 'Light' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => localStorage.getItem('helpdesk-theme'))).toBe('light');
    await expect(themeButton(page).locator('svg')).toHaveClass(/lucide-sun/);

    await page.emulateMedia({ colorScheme: 'dark' });
    await page.getByRole('button', { name: 'Theme' }).click();
    await page.getByRole('menuitemradio', { name: 'System' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => localStorage.getItem('helpdesk-theme'))).toBe('system');
    await expect(themeButton(page).locator('svg')).toHaveClass(/lucide-monitor/);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'no-preference' });

    // Keyboard: arrow keys move within the radio menu and Escape closes it.
    await themeButton(page).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toBeVisible();
    await expect(page.getByRole('menuitemradio').first()).toBeVisible();
    await page.waitForTimeout(80);
    const before = await page.evaluate(() => ({
      role: document.activeElement?.getAttribute('role'),
      text: document.activeElement?.textContent?.trim(),
    }));
    expect(before.role).toBe('menuitemradio');
    await page.keyboard.press('ArrowDown');
    const after = await page.evaluate(() => ({
      role: document.activeElement?.getAttribute('role'),
      text: document.activeElement?.textContent?.trim(),
    }));
    expect(after.role).toBe('menuitemradio');
    expect(after.text).not.toBe(before.text);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(themeButton(page)).toBeFocused();

    // Selecting with the keyboard changes the preference too.
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.waitForTimeout(80);
    for (let step = 0; step < 3; step += 1) {
      const activeText = await page.evaluate(() => document.activeElement?.textContent?.trim());
      if (activeText === 'Light') {
        break;
      }
      await page.keyboard.press('ArrowDown');
    }
    expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Light');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('helpdesk-theme'))).toBe('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // The account menu has no theme entry.
    await accountButton(page).click();
    const accountMenu = page.getByRole('menu');
    await expect(accountMenu).toBeVisible();
    await expect(
      accountMenu.getByRole('menuitemradio', { name: /light|dark|system/i }),
    ).toHaveCount(0);
    await expect(accountMenu.getByText(/theme/i)).toHaveCount(0);
    await page.keyboard.press('Escape');
  });
});

test.describe('account menu behavior', () => {
  test('density persists and controls drawer row height, then signs out', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);

    await accountButton(page).click();
    await page.getByRole('menuitemradio', { name: 'Compact' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
    expect(await page.evaluate(() => localStorage.getItem('helpdesk-density'))).toBe('compact');

    await page.reload({ waitUntil: 'networkidle' });
    await ensureSignedIn(page, requester);
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');

    await openDrawer(page);
    await waitForDrawerSettled(page);
    const activeRowHeight = await drawer(page)
      .getByRole('link', { name: 'Home', exact: true })
      .evaluate((element) => element.getBoundingClientRect().height);
    expect(activeRowHeight).toBeCloseTo(40, 1);
    await page.keyboard.press('Escape');
    await waitForDrawerGone(page);

    // Restores comfortable density and checks a preserved account link.
    await accountButton(page).click();
    await page.getByRole('menuitemradio', { name: 'Comfortable' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-density', 'comfortable');
    await accountButton(page).click();
    await page.getByRole('menuitem', { name: 'Profile' }).click();
    await page.waitForURL((url) => url.pathname === '/account/profile');

    await accountButton(page).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await page.waitForURL((url) => url.pathname === '/login');
  });
});

test.describe('notifications menu', () => {
  test('shows unread count, latest items, mark all read and full-list link', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);
    const unreadTrigger = page.getByRole('button', { name: 'Notifications, 3 unread' });
    await expect(unreadTrigger).toBeVisible({ timeout: 10_000 });
    const badge = page.locator('.notifications-badge');
    await expect(badge).toHaveAttribute('data-badge', '3');
    expect(await badge.evaluate((element) => getComputedStyle(element, '::before').content)).toBe(
      '"3"',
    );

    await unreadTrigger.click();
    const dialog = page.getByRole('dialog', { name: 'Notifications' });
    await expect(dialog).toBeVisible();
    const items = dialog.locator('ul li button');
    await expect(items.first()).toBeVisible({ timeout: 10_000 });
    const itemCount = await items.count();
    expect(itemCount).toBeGreaterThanOrEqual(1);
    expect(itemCount).toBeLessThanOrEqual(5);
    await expect(dialog.getByRole('button', { name: 'Mark all as read' })).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'View all notifications' })).toHaveAttribute(
      'href',
      '/notifications',
    );

    await dialog.getByRole('button', { name: 'Mark all as read' }).click();
    await expect(page.getByRole('button', { name: 'Notifications, 0 unread' })).toBeVisible({
      timeout: 10_000,
    });
    await expect(dialog.getByText('Unread', { exact: true })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Mark all as read' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.notifications-badge')).toHaveCount(0);

    await page.getByRole('button', { name: 'Notifications, 0 unread' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('link', { name: 'View all notifications' }).click();
    await page.waitForURL((url) => url.pathname === '/notifications');
    await expect(dialog).toHaveCount(0);
  });

  test('opening an unread notification marks it read and opens its ticket', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);
    const unreadTrigger = page.getByRole('button', { name: 'Notifications, 3 unread' });
    await expect(unreadTrigger).toBeVisible({ timeout: 10_000 });
    await unreadTrigger.click();
    const dialog = page.getByRole('dialog', { name: 'Notifications' });
    const firstItem = dialog.locator('ul li button').first();
    await expect(firstItem).toBeVisible({ timeout: 10_000 });
    await firstItem.click();
    await page.waitForURL((url) => /^\/tickets\/.+/.test(url.pathname));
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Notifications, 2 unread' })).toBeVisible({
      timeout: 10_000,
    });
  });
});

test.describe('persona capability preserved outside the shell', () => {
  test('login quick buttons, /demo quick sign-in and ?persona= deep links work', async ({
    page,
  }) => {
    await page.goto('/login');
    for (const persona of personas) {
      await expect(page.getByRole('button', { name: persona.quickLabel })).toBeVisible();
    }

    await page.goto('/demo?persona=helper');
    await page.waitForURL((url) => url.pathname === '/queue', { timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'Open main menu' })).toBeVisible({
      timeout: 15_000,
    });

    await page.goto('/demo');
    await expect(page.getByRole('heading', { name: 'Persona quick sign-in' })).toBeVisible();
    await page.getByRole('button', { name: 'Sign in as Admin' }).click();
    await page.waitForURL((url) => url.pathname === '/admin', { timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'Open main menu' })).toBeVisible({
      timeout: 15_000,
    });

    await page.goto('/demo?persona=requester');
    await page.waitForURL((url) => url.pathname === '/', { timeout: 20_000 });
    await expect(menuButton(page)).toBeVisible();
  });
});
