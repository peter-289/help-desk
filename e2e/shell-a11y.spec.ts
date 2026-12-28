import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import {
  accountButton,
  closeDrawerWithEscape,
  ensureSignedIn,
  notificationsButton,
  openDrawer,
  personas,
  setThemePreference,
  signIn,
  themeButton,
  waitForDrawerGone,
  waitForDrawerSettled,
} from './helpers';

test.use({ channel: 'chrome' });

const requester = personas[0]!;

test.describe('accessibility audit', () => {
  test('axe has zero serious or critical issues across states and themes', async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);

    const scan = async (label: string) => {
      const results = await new AxeBuilder({ page }).analyze();
      const serious = results.violations.filter(
        (violation) => violation.impact === 'serious' || violation.impact === 'critical',
      );
      expect(
        serious,
        `${label}: ${serious.map((violation) => `${violation.id} (${violation.nodes.length})`).join(', ')}`,
      ).toEqual([]);
    };

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      for (const theme of ['light', 'dark'] as const) {
        await setThemePreference(page, theme);
        await ensureSignedIn(page, requester);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

        const suffix = `${theme} ${viewport.width}px`;
        await scan(`closed ${suffix}`);

        await openDrawer(page);
        await waitForDrawerSettled(page);
        await scan(`drawer ${suffix}`);
        await closeDrawerWithEscape(page);

        await themeButton(page).click();
        await expect(page.getByRole('menu')).toBeVisible();
        await scan(`theme menu ${suffix}`);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu')).toHaveCount(0);

        await notificationsButton(page).click();
        const dialog = page.getByRole('dialog', { name: 'Notifications' });
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('ul li button').first()).toBeVisible({ timeout: 10_000 });
        await scan(`notifications ${suffix}`);
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);

        await accountButton(page).click();
        await expect(page.getByRole('menu')).toBeVisible();
        await scan(`account menu ${suffix}`);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu')).toHaveCount(0);
        await waitForDrawerGone(page);
      }
    }
  });
});
