import { expect, type Page } from '@playwright/test';

export type PersonaId = 'requester' | 'helper' | 'admin';

export interface PersonaDefinition {
  id: PersonaId;
  quickLabel: string;
  home: string;
  roleLabel: string;
  navLabels: string[];
  activeAtHome: string;
}

export const personas: PersonaDefinition[] = [
  {
    id: 'requester',
    quickLabel: 'Sign in as Requester',
    home: '/',
    roleLabel: 'Requester',
    navLabels: ['New ticket', 'Home', 'My tickets', 'Appointments'],
    activeAtHome: 'Home',
  },
  {
    id: 'helper',
    quickLabel: 'Sign in as Helper',
    home: '/queue',
    roleLabel: 'Helper',
    navLabels: ['My tickets', 'Queue', 'Schedule'],
    activeAtHome: 'Queue',
  },
  {
    id: 'admin',
    quickLabel: 'Sign in as Admin',
    home: '/admin',
    roleLabel: 'Admin',
    navLabels: ['Overview', 'All tickets', 'Users', 'Categories', 'Audit'],
    activeAtHome: 'Overview',
  },
];

export const viewports = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

/** Uses a CSS locator so it still resolves while the modal drawer hides the header from the a11y tree. */
export const menuButton = (page: Page) => page.locator('button[aria-label="Open main menu"]');
export const drawer = (page: Page) => page.locator('#main-navigation-drawer');
export const scrim = (page: Page) => page.locator('.shell-drawer-overlay');
export const themeButton = (page: Page) => page.locator('header button[aria-label="Theme"]');
export const notificationsButton = (page: Page) =>
  page.locator('header button[aria-label^="Notifications,"]');
export const accountButton = (page: Page) =>
  page.locator('header button[aria-label="Account menu"]');

export async function signIn(page: Page, persona: PersonaDefinition): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: persona.quickLabel }).click();
  await page.waitForURL((url) => url.pathname === persona.home, { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Open main menu' })).toBeVisible({
    timeout: 15_000,
  });
}

/** Waits for session restoration after a reload and signs in again only if the app shows the login page. */
export async function ensureSignedIn(page: Page, persona: PersonaDefinition): Promise<void> {
  await page.waitForFunction(
    (quickLabel) => {
      if (document.querySelector('header')) {
        return true;
      }
      return Array.from(document.querySelectorAll('button')).some(
        (button) => button.textContent?.trim() === quickLabel,
      );
    },
    persona.quickLabel,
    { timeout: 15_000 },
  );
  if ((await page.locator('header').count()) === 0) {
    await page.getByRole('button', { name: persona.quickLabel }).click();
    await page.waitForURL((url) => url.pathname === persona.home, { timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'Open main menu' })).toBeVisible({
      timeout: 15_000,
    });
  }
}

export async function signOut(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await page.waitForURL((url) => url.pathname === '/login', { timeout: 15_000 });
}

export async function openDrawer(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Open main menu' }).click();
  await expect(drawer(page)).toBeVisible();
  await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'true');
}

export async function waitForDrawerSettled(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const panel = document.querySelector('#main-navigation-drawer');
    if (!panel) {
      return false;
    }
    const box = panel.getBoundingClientRect();
    return Math.abs(box.x) < 0.05 && box.height > 0;
  });
}

export async function waitForDrawerGone(page: Page): Promise<void> {
  await expect(drawer(page)).toHaveCount(0);
  await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(menuButton(page)).toHaveAttribute('aria-controls', 'main-navigation-drawer');
}

export async function closeDrawerWithEscape(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await waitForDrawerGone(page);
}

export async function setThemePreference(page: Page, theme: 'light' | 'dark' | 'system') {
  await page.evaluate((value) => {
    window.localStorage.setItem('helpdesk-theme', value);
  }, theme);
  await page.reload({ waitUntil: 'networkidle' });
}

export async function getHeaderMetrics(page: Page) {
  return page.evaluate(() => {
    const headerEl = document.querySelector('header');
    if (!headerEl) {
      return null;
    }
    const rect = (element: Element) => {
      const box = element.getBoundingClientRect();
      return {
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        right: box.right,
        bottom: box.bottom,
      };
    };
    const style = getComputedStyle(headerEl);
    const buttons = Array.from(headerEl.querySelectorAll('button')).map((button) => ({
      label: button.getAttribute('aria-label') ?? '',
      box: rect(button),
    }));
    const links = Array.from(headerEl.querySelectorAll('a')).map((link) => ({
      label: link.getAttribute('aria-label') ?? link.textContent?.trim() ?? '',
      box: rect(link),
      text: link.textContent?.trim() ?? '',
    }));
    return {
      box: rect(headerEl),
      paddingLeft: Number.parseFloat(style.paddingLeft),
      paddingRight: Number.parseFloat(style.paddingRight),
      borderBottomWidth: style.borderBottomWidth,
      boxShadow: style.boxShadow,
      position: style.position,
      top: style.top,
      zIndex: Number(style.zIndex),
      buttons,
      links,
      nonControlNodes: headerEl.querySelectorAll('input, select, textarea, nav').length,
      viewportWidth: window.innerWidth,
      clientWidth: document.documentElement.clientWidth,
      bodyWidth: document.body.getBoundingClientRect().width,
    };
  });
}

export async function expectDrawerGeometry(page: Page, expectedWidth?: number): Promise<void> {
  const metrics = await page.evaluate(() => {
    const panel = document.querySelector('#main-navigation-drawer');
    if (!panel) {
      return null;
    }
    const box = panel.getBoundingClientRect();
    const overlay = document.querySelector('.shell-drawer-overlay');
    const overlayBox = overlay?.getBoundingClientRect();
    const style = getComputedStyle(panel);
    const header = document.querySelector('header');
    const rootStyle = getComputedStyle(document.documentElement);
    return {
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      clientWidth: document.documentElement.clientWidth,
      bodyWidth: document.body.getBoundingClientRect().width,
      overlay: overlayBox
        ? { x: overlayBox.x, y: overlayBox.y, width: overlayBox.width, height: overlayBox.height }
        : null,
      padding: style.padding,
      borderInlineEndWidth: style.borderInlineEndWidth,
      boxShadow: style.boxShadow,
      backgroundColor: style.backgroundColor,
      position: style.position,
      overflowY: style.overflowY,
      overscrollBehaviorY: style.overscrollBehaviorY,
      zIndex: Number(style.zIndex),
      overlayZIndex: overlay ? Number(getComputedStyle(overlay).zIndex) : null,
      headerZIndex: header ? Number(getComputedStyle(header).zIndex) : null,
      tokens: {
        header: Number(rootStyle.getPropertyValue('--z-header')),
        scrim: Number(rootStyle.getPropertyValue('--z-scrim')),
        drawer: Number(rootStyle.getPropertyValue('--z-drawer')),
        popover: Number(rootStyle.getPropertyValue('--z-popover')),
      },
      role: panel.getAttribute('role'),
      ariaModal: panel.getAttribute('aria-modal'),
      labelledBy: panel.getAttribute('aria-labelledby'),
    };
  });
  expect(metrics).not.toBeNull();
  if (!metrics) {
    return;
  }
  const width = expectedWidth ?? 280;
  expect(metrics.x).toBeCloseTo(0, 1);
  expect(metrics.y).toBeCloseTo(0, 1);
  expect(metrics.width).toBeCloseTo(width, 1);
  expect(metrics.height).toBeCloseTo(metrics.innerHeight, 1);
  expect(metrics.position).toBe('fixed');
  expect(metrics.overflowY).toBe('auto');
  expect(metrics.overscrollBehaviorY).toBe('contain');
  expect(metrics.padding).toBe('12px');
  expect(metrics.borderInlineEndWidth).toBe('1px');
  expect(metrics.boxShadow).not.toBe('none');
  expect(metrics.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
  expect(metrics.role).toBe('dialog');
  expect(metrics.ariaModal).toBe('true');
  expect(metrics.labelledBy).toBeTruthy();
  expect(metrics.overlay).not.toBeNull();
  if (metrics.overlay) {
    expect(metrics.overlay.x).toBeCloseTo(0, 1);
    expect(metrics.overlay.y).toBeCloseTo(0, 1);
    expect(metrics.overlay.width).toBeCloseTo(metrics.bodyWidth, 1);
    expect(metrics.overlay.width).toBeGreaterThanOrEqual(metrics.innerWidth - 20);
    expect(metrics.overlay.height).toBeCloseTo(metrics.innerHeight, 1);
  }
  expect(metrics.tokens.header).toBeLessThan(metrics.tokens.scrim);
  expect(metrics.tokens.scrim).toBeLessThan(metrics.tokens.drawer);
  expect(metrics.tokens.drawer).toBeLessThan(metrics.tokens.popover);
  expect(metrics.headerZIndex).toBe(metrics.tokens.header);
  expect(metrics.overlayZIndex).toBe(metrics.tokens.scrim);
  expect(metrics.zIndex).toBe(metrics.tokens.drawer);
}
