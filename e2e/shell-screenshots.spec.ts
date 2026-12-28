import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { test } from '@playwright/test';
import {
  ensureSignedIn,
  openDrawer,
  personas,
  setThemePreference,
  signIn,
  waitForDrawerGone,
  waitForDrawerSettled,
} from './helpers';

test.use({ channel: 'chrome' });

const outputDirectory = path.resolve('build/screenshots/shell-after');

test.describe('shell screenshot matrix', () => {
  test.describe.configure({ mode: 'serial' });

  for (const persona of personas) {
    test(`${persona.id} light/dark at 390 and 1440, closed and open`, async ({ page }) => {
      test.setTimeout(180_000);
      await mkdir(outputDirectory, { recursive: true });
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, persona);

      for (const theme of ['light', 'dark'] as const) {
        await setThemePreference(page, theme);
        await ensureSignedIn(page, persona);

        for (const viewport of [
          { width: 390, height: 844 },
          { width: 1440, height: 900 },
        ]) {
          await page.setViewportSize(viewport);
          await page.evaluate(() => {
            if (document.activeElement instanceof HTMLElement) {
              document.activeElement.blur();
            }
          });
          await page.waitForTimeout(250);
          await page.screenshot({
            path: path.join(outputDirectory, `${persona.id}-${theme}-${viewport.width}-closed.png`),
            animations: 'disabled',
          });

          await openDrawer(page);
          await waitForDrawerSettled(page);
          await page.screenshot({
            path: path.join(outputDirectory, `${persona.id}-${theme}-${viewport.width}-open.png`),
            animations: 'disabled',
          });
          await page.keyboard.press('Escape');
          await waitForDrawerGone(page);
        }
      }
    });
  }
});
