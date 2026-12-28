import { test, expect } from '@playwright/test';
import {
  closeDrawerWithEscape,
  drawer,
  expectDrawerGeometry,
  menuButton,
  openDrawer,
  personas,
  signIn,
  viewports,
  waitForDrawerGone,
  waitForDrawerSettled,
} from './helpers';

test.use({ channel: 'chrome' });

const requester = personas[0]!;

test.describe('drawer closed by default', () => {
  for (const persona of personas) {
    for (const viewport of viewports) {
      test(`${persona.id} at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await signIn(page, persona);

        await expect(drawer(page)).toHaveCount(0);
        await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
        await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');
        await expect(menuButton(page)).toHaveAttribute('aria-controls', 'main-navigation-drawer');

        // Tabbing from the menu button moves to the brand link, never into a closed drawer.
        await menuButton(page).focus();
        await page.keyboard.press('Tab');
        const focused = await page.evaluate(() => ({
          inDrawer: Boolean(document.activeElement?.closest('#main-navigation-drawer')),
          label: document.activeElement?.getAttribute('aria-label'),
        }));
        expect(focused.inDrawer).toBe(false);
        expect(focused.label).toBe('HelpDesk');
      });
    }
  }
});

test.describe('drawer geometry and content', () => {
  for (const persona of personas) {
    for (const viewport of viewports) {
      test(`${persona.id} at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await signIn(page, persona);
        await openDrawer(page);
        await waitForDrawerSettled(page);

        await expect(page.getByRole('dialog', { name: 'Main menu' })).toBeVisible();
        await expectDrawerGeometry(page, 280);

        const nav = drawer(page).getByRole('navigation', { name: 'Main' });
        const links = nav.getByRole('link');
        await expect(links).toHaveCount(persona.navLabels.length);
        expect((await links.allTextContents()).map((text) => text.trim())).toEqual(
          persona.navLabels,
        );

        const active = nav.getByRole('link', { name: persona.activeAtHome, exact: true });
        await expect(active).toHaveAttribute('aria-current', 'page');
        await expect(active).toBeFocused();

        // Requesters see New ticket first, primary-styled, ahead of Home.
        if (persona.id === 'requester') {
          await expect(links.first()).toHaveText('New ticket');
          const primary = await links.first().evaluate((element) => ({
            background: getComputedStyle(element).backgroundColor,
            weight: getComputedStyle(element).fontWeight,
          }));
          const activeStyle = await active.evaluate((element) => ({
            background: getComputedStyle(element).backgroundColor,
            weight: getComputedStyle(element).fontWeight,
          }));
          expect(primary.background).not.toBe('rgba(0, 0, 0, 0)');
          expect(Number(activeStyle.weight)).toBeGreaterThanOrEqual(600);
        }

        const styling = await active.evaluate((element) => {
          const style = getComputedStyle(element);
          const icon = element.querySelector('svg');
          const indicator = element.querySelector('span[aria-hidden="true"]');
          return {
            height: element.getBoundingClientRect().height,
            iconWidth: icon?.getBoundingClientRect().width ?? 0,
            iconHeight: icon?.getBoundingClientRect().height ?? 0,
            weight: Number(style.fontWeight),
            background: style.backgroundColor,
            indicatorOpacity: indicator ? Number(getComputedStyle(indicator).opacity) : 0,
          };
        });
        expect(styling.height).toBeCloseTo(44, 1);
        expect(styling.iconWidth).toBeCloseTo(20, 1);
        expect(styling.iconHeight).toBeCloseTo(20, 1);
        expect(styling.weight).toBeGreaterThanOrEqual(600);
        expect(styling.background).not.toBe('rgba(0, 0, 0, 0)');
        expect(styling.indicatorOpacity).toBe(1);

        // Search item sits before the nav sections with a keyboard hint.
        await expect(nav.getByRole('button', { name: /Search/ })).toContainText('Ctrl K');
        const sectionLabels = await nav.locator('p').allTextContents();
        expect(sectionLabels.length).toBeLessThanOrEqual(2);

        // No profile or sign-out clutter inside the drawer.
        await expect(nav.getByRole('link', { name: /profile/i })).toHaveCount(0);
        await expect(nav.getByRole('button', { name: /sign out/i })).toHaveCount(0);

        // Focus stays trapped in the dialog while tabbing both directions.
        for (let index = 0; index < 12; index += 1) {
          await page.keyboard.press('Tab');
          const inside = await page.evaluate(() =>
            Boolean(document.activeElement?.closest('#main-navigation-drawer')),
          );
          expect(inside).toBe(true);
        }
        for (let index = 0; index < 6; index += 1) {
          await page.keyboard.press('Shift+Tab');
          const inside = await page.evaluate(() =>
            Boolean(document.activeElement?.closest('#main-navigation-drawer')),
          );
          expect(inside).toBe(true);
        }

        await closeDrawerWithEscape(page);
      });
    }
  }

  test('various viewports keep the same panel height and width', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);
    for (const viewport of [...viewports].reverse()) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await openDrawer(page);
      await waitForDrawerSettled(page);
      await expectDrawerGeometry(page, 280);
      await closeDrawerWithEscape(page);
    }
  });
});

test.describe('drawer motion', () => {
  test('slides smoothly using only transform and opacity', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);

    const result = await page.evaluate(async () => {
      const button = document.querySelector<HTMLButtonElement>(
        'button[aria-label="Open main menu"]',
      );
      if (!button) {
        throw new Error('menu button missing');
      }
      const samples: Array<{ t: number; x: number }> = [];
      let animations: Array<{
        name: string;
        targetClass: string;
        properties: string[];
        duration: number;
        easing: string;
      }> = [];
      const start = performance.now();
      button.click();
      await new Promise<void>((resolve) => {
        const loop = () => {
          const panel = document.querySelector('#main-navigation-drawer');
          if (panel) {
            const rect = panel.getBoundingClientRect();
            samples.push({ t: performance.now() - start, x: rect.x });
            if (animations.length === 0) {
              animations = document.getAnimations().map((animation) => {
                const effect = animation.effect as KeyframeEffect | null;
                const target = effect?.target as Element | null;
                const properties = new Set<string>();
                for (const frame of effect?.getKeyframes() ?? []) {
                  for (const key of Object.keys(frame)) {
                    if (!['offset', 'computedOffset', 'easing', 'composite'].includes(key)) {
                      properties.add(key);
                    }
                  }
                }
                const timing = effect?.getComputedTiming();
                return {
                  name: (animation as CSSAnimation).animationName ?? '',
                  targetClass: target instanceof Element ? String(target.className) : '',
                  properties: [...properties],
                  duration: Number(timing?.duration ?? 0),
                  easing:
                    target instanceof Element
                      ? getComputedStyle(target).animationTimingFunction
                      : '',
                };
              });
            }
          }
          if (performance.now() - start < 1200) {
            requestAnimationFrame(loop);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(loop);
      });
      return { samples, animations };
    });

    expect(result.samples.length).toBeGreaterThan(5);
    const first = result.samples[0]!;
    const last = result.samples[result.samples.length - 1]!;
    expect(first.x).toBeCloseTo(-280, 0);
    expect(last.x).toBeCloseTo(0, 1);

    let monotonic = true;
    for (let index = 1; index < result.samples.length; index += 1) {
      if (result.samples[index]!.x < result.samples[index - 1]!.x - 0.01) {
        monotonic = false;
      }
    }
    expect(monotonic).toBe(true);

    const moving = result.samples.filter((sample) => sample.x > -279.5 && sample.x < -0.01);
    expect(moving.length).toBeGreaterThan(2);
    const observedSpan = moving[moving.length - 1]!.t - moving[0]!.t;
    expect(observedSpan).toBeGreaterThan(0);
    expect(observedSpan).toBeLessThanOrEqual(350);

    const drawerAnimation = result.animations.find((animation) =>
      animation.name.startsWith('shell-drawer-'),
    );
    const overlayAnimation = result.animations.find((animation) =>
      animation.name.startsWith('shell-overlay-'),
    );
    expect(drawerAnimation).toBeTruthy();
    expect(overlayAnimation).toBeTruthy();
    expect(drawerAnimation?.name).toBe('shell-drawer-in');
    expect(overlayAnimation?.name).toBe('shell-overlay-in');
    expect(drawerAnimation?.targetClass).toContain('shell-drawer-panel');
    expect(overlayAnimation?.targetClass).toContain('shell-drawer-overlay');
    expect(drawerAnimation?.properties).toEqual(['transform']);
    expect(overlayAnimation?.properties).toEqual(['opacity']);
    expect(drawerAnimation?.duration).toBeGreaterThanOrEqual(200);
    expect(drawerAnimation?.duration).toBeLessThanOrEqual(350);
    expect(drawerAnimation?.duration).toBeCloseTo(280, 0);
    expect(drawerAnimation?.easing).toBe('cubic-bezier(0, 0, 0, 1)');
    expect(overlayAnimation?.duration).toBeCloseTo(200, 0);
    expect(overlayAnimation?.easing).toBe('cubic-bezier(0, 0, 0, 1)');

    await page.waitForTimeout(350);
    const exit = await page.evaluate(async () => {
      const button = document.querySelector<HTMLButtonElement>('button[aria-label="Close menu"]');
      if (!button) {
        throw new Error('close button missing');
      }
      button.click();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return document.getAnimations().map((animation) => {
        const effect = animation.effect as KeyframeEffect | null;
        const target = effect?.target as Element | null;
        const properties = new Set<string>();
        for (const frame of effect?.getKeyframes() ?? []) {
          for (const key of Object.keys(frame)) {
            if (!['offset', 'computedOffset', 'easing', 'composite'].includes(key)) {
              properties.add(key);
            }
          }
        }
        return {
          name: (animation as CSSAnimation).animationName ?? '',
          targetClass: target instanceof Element ? String(target.className) : '',
          properties: [...properties],
          duration: Number(effect?.getComputedTiming().duration ?? 0),
          easing: target instanceof Element ? getComputedStyle(target).animationTimingFunction : '',
        };
      });
    });
    const exitDrawer = exit.find((animation) => animation.name.startsWith('shell-drawer-'));
    const exitOverlay = exit.find((animation) => animation.name.startsWith('shell-overlay-'));
    expect(exitDrawer?.name).toBe('shell-drawer-out');
    expect(exitOverlay?.name).toBe('shell-overlay-out');
    expect(exitDrawer?.properties).toEqual(['transform']);
    expect(exitOverlay?.properties).toEqual(['opacity']);
    expect(exitDrawer?.duration).toBeCloseTo(200, 0);
    expect(exitDrawer?.easing).toBe('cubic-bezier(0.3, 0, 1, 1)');
    expect(exitOverlay?.duration).toBeCloseTo(200, 0);
    expect(exitOverlay?.easing).toBe('cubic-bezier(0.3, 0, 1, 1)');
    await waitForDrawerGone(page);
  });

  test.describe('with prefers-reduced-motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('fades with opacity only and no slide', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, requester);
      const animations = await page.evaluate(async () => {
        const button = document.querySelector<HTMLButtonElement>(
          'button[aria-label="Open main menu"]',
        );
        if (!button) {
          throw new Error('menu button missing');
        }
        const readAnimations = () =>
          document.getAnimations().flatMap((animation) => {
            const effect = animation.effect as KeyframeEffect | null;
            const target = effect?.target as Element | null;
            const className = target instanceof Element ? String(target.className) : '';
            if (
              !className.includes('shell-drawer-panel') &&
              !className.includes('shell-drawer-overlay')
            ) {
              return [];
            }
            const properties = new Set<string>();
            for (const frame of effect?.getKeyframes() ?? []) {
              for (const key of Object.keys(frame)) {
                if (!['offset', 'computedOffset', 'easing', 'composite'].includes(key)) {
                  properties.add(key);
                }
              }
            }
            return [
              {
                name: (animation as CSSAnimation).animationName ?? '',
                targetClass: className,
                properties: [...properties],
                duration: Number(effect?.getComputedTiming().duration ?? 0),
                easing:
                  target instanceof Element ? getComputedStyle(target).animationTimingFunction : '',
              },
            ];
          });
        button.click();
        const start = performance.now();
        return new Promise<ReturnType<typeof readAnimations>>((resolve) => {
          const loop = () => {
            const active = readAnimations();
            if (active.length > 0 || performance.now() - start > 1000) {
              resolve(active);
              return;
            }
            requestAnimationFrame(loop);
          };
          requestAnimationFrame(loop);
        });
      });
      expect(animations.length).toBeGreaterThanOrEqual(2);
      for (const animation of animations) {
        expect(animation.properties).not.toContain('transform');
        expect(animation.properties).toEqual(['opacity']);
        expect(animation.duration).toBeCloseTo(120, 0);
        expect(animation.easing).toBe('linear');
      }
      const drawerAnimation = animations.find((animation) =>
        animation.targetClass.includes('shell-drawer-panel'),
      );
      expect(drawerAnimation?.name).toBe('shell-drawer-fade-in');
      const overlayAnimation = animations.find((animation) =>
        animation.targetClass.includes('shell-drawer-overlay'),
      );
      expect(overlayAnimation?.name).toBe('shell-overlay-in');
      await waitForDrawerSettled(page);
      await page.waitForTimeout(200);
      const transform = await drawer(page).evaluate(
        (element) => getComputedStyle(element).transform,
      );
      expect(transform === 'none' || transform === 'matrix(1, 0, 0, 1, 0, 0)').toBe(true);
    });
  });
});

test.describe('drawer closing rules', () => {
  test('outside presses are consumed, inside presses are ignored', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);

    await page.evaluate(() => {
      const main = document.querySelector('main');
      const button = document.createElement('button');
      button.type = 'button';
      button.id = 'underlay-counter';
      button.textContent = 'Underlay counter';
      button.className = 'rounded-md border border-default bg-overlay px-3 py-2 text-primary';
      button.style.cssText = 'position:fixed;right:24px;bottom:24px;';
      button.addEventListener('click', () => {
        button.dataset.clicks = String(Number(button.dataset.clicks ?? '0') + 1);
      });
      main?.appendChild(button);
    });

    const panelInsidePoint = async () => {
      const box = await drawer(page).boundingBox();
      if (!box) {
        throw new Error('panel missing');
      }
      return { x: box.x + box.width / 2, y: box.y + box.height - 6 };
    };

    // Clicking a non-interactive part of the panel does nothing.
    await openDrawer(page);
    await waitForDrawerSettled(page);
    const inside = await panelInsidePoint();
    await page.mouse.click(inside.x, inside.y);
    await page.waitForTimeout(300);
    await expect(drawer(page)).toBeVisible();

    // Clicking a page button underneath closes the drawer and does not activate it.
    const counterBox = await page.locator('#underlay-counter').boundingBox();
    if (!counterBox) {
      throw new Error('counter missing');
    }
    await page.mouse.click(
      counterBox.x + counterBox.width / 2,
      counterBox.y + counterBox.height / 2,
    );
    await waitForDrawerGone(page);
    expect(await page.locator('#underlay-counter').getAttribute('data-clicks')).toBeNull();
    await expect(menuButton(page)).toBeFocused();

    // Clicking the header area (Theme trigger position) closes the drawer without opening a menu.
    await openDrawer(page);
    await waitForDrawerSettled(page);
    const themeBox = await page.locator('header button[aria-label="Theme"]').boundingBox();
    if (!themeBox) {
      throw new Error('theme button missing');
    }
    await page.mouse.click(themeBox.x + themeBox.width / 2, themeBox.y + themeBox.height / 2);
    await waitForDrawerGone(page);
    await expect(page.getByRole('menu')).toHaveCount(0);

    // Clicking the demo banner closes the drawer and does not follow the banner link.
    await openDrawer(page);
    await waitForDrawerSettled(page);
    const bannerLink = await page
      .locator('[role="region"][aria-label="Demo mode"] a')
      .boundingBox();
    if (!bannerLink) {
      throw new Error('banner link missing');
    }
    await page.mouse.click(
      bannerLink.x + bannerLink.width / 2,
      bannerLink.y + bannerLink.height / 2,
    );
    await waitForDrawerGone(page);
    expect(new URL(page.url()).pathname).toBe('/');

    // Clicking the far edge of the scrim closes the drawer.
    await openDrawer(page);
    await waitForDrawerSettled(page);
    const viewport = page.viewportSize();
    if (!viewport) {
      throw new Error('viewport missing');
    }
    await page.mouse.click(viewport.width - 60, viewport.height - 60);
    await waitForDrawerGone(page);
    await expect(menuButton(page)).toBeFocused();

    // Escape closes.
    await openDrawer(page);
    await waitForDrawerSettled(page);
    await page.keyboard.press('Escape');
    await waitForDrawerGone(page);
    await expect(menuButton(page)).toBeFocused();

    // Close button closes.
    await openDrawer(page);
    await waitForDrawerSettled(page);
    await page.getByRole('button', { name: 'Close menu' }).click();
    await waitForDrawerGone(page);
    await expect(menuButton(page)).toBeFocused();
  });

  test('activating a nav link navigates, closes and focuses main', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);
    await openDrawer(page);
    await waitForDrawerSettled(page);
    await drawer(page).getByRole('link', { name: 'My tickets' }).click();
    await page.waitForURL((url) => url.pathname === '/tickets');
    await waitForDrawerGone(page);
    await expect(page.locator('#main-content')).toBeFocused();
  });

  test('keeps layout stable and locks scrolling while open', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);
    const before = await page.evaluate(() => {
      const main = document.querySelector('main');
      const header = document.querySelector('header');
      if (!main || !header) {
        throw new Error('layout missing');
      }
      const rect = (element: Element) => {
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      };
      return {
        main: rect(main),
        header: rect(header),
        scrollbarGutter: getComputedStyle(document.documentElement).scrollbarGutter,
      };
    });
    expect(before.scrollbarGutter).toContain('stable');

    await openDrawer(page);
    await waitForDrawerSettled(page);
    const during = await page.evaluate(() => {
      const main = document.querySelector('main');
      const header = document.querySelector('header');
      if (!main || !header) {
        throw new Error('layout missing');
      }
      const rect = (element: Element) => {
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      };
      return {
        main: rect(main),
        header: rect(header),
        bodyPointerEvents: getComputedStyle(document.body).pointerEvents,
        bodyOverflow: getComputedStyle(document.body).overflow,
        mainHidden:
          main.closest('[aria-hidden="true"]') !== null || main.hasAttribute('aria-hidden'),
      };
    });
    expect(during.main).toEqual(before.main);
    expect(during.header).toEqual(before.header);
    expect(during.bodyPointerEvents).toBe('none');
    expect(during.bodyOverflow).toBe('hidden');
    expect(during.mainHidden).toBe(true);

    await closeDrawerWithEscape(page);
    const after = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) {
        throw new Error('main missing');
      }
      const box = main.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    });
    expect(after).toEqual(before.main);
  });
});

test.describe('320px viewport', () => {
  test('fits header controls without overflow and keeps 40px targets', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await signIn(page, requester);

    const metrics = await page.evaluate(() => {
      const header = document.querySelector('header');
      if (!header) {
        throw new Error('header missing');
      }
      const controls = Array.from(header.querySelectorAll('button, a')).map((element) => {
        const box = element.getBoundingClientRect();
        return {
          label: element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '',
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          right: box.right,
        };
      });
      const brandWordmark = header.querySelector('a span:last-child');
      const headerStyle = getComputedStyle(header);
      const headerBox = header.getBoundingClientRect();
      return {
        controls,
        headerHeight: headerBox.height,
        headerRight: headerBox.right,
        paddingLeft: Number.parseFloat(headerStyle.paddingLeft),
        paddingRight: Number.parseFloat(headerStyle.paddingRight),
        brandWordmarkDisplay: brandWordmark ? getComputedStyle(brandWordmark).display : null,
        clientWidth: document.documentElement.clientWidth,
        innerWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        bodyScrollWidth: document.body.scrollWidth,
      };
    });

    expect(metrics.headerHeight).toBeCloseTo(56, 1);
    expect(metrics.paddingLeft).toBe(16);
    expect(metrics.paddingRight).toBe(16);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
    expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
    expect(metrics.brandWordmarkDisplay).toBe('none');

    const brand = metrics.controls.find((control) => control.label === 'HelpDesk');
    expect(brand).toBeTruthy();
    expect(brand!.width).toBeLessThan(60);
    expect(brand!.height).toBeGreaterThanOrEqual(24);

    const rightLabels = ['Theme', 'Notifications', 'Account menu'];
    const rightControls = rightLabels.map((label) =>
      metrics.controls.find((control) =>
        label === 'Notifications'
          ? control.label.startsWith('Notifications,')
          : control.label === label,
      ),
    );
    for (const control of rightControls) {
      expect(control).toBeTruthy();
      expect(control!.width).toBeCloseTo(40, 1);
      expect(control!.height).toBeCloseTo(40, 1);
    }
    expect(rightControls[0]!.y).toBeCloseTo(rightControls[1]!.y, 1);
    expect(rightControls[1]!.y).toBeCloseTo(rightControls[2]!.y, 1);
    expect(rightControls[1]!.x - rightControls[0]!.right).toBeCloseTo(4, 1);
    expect(rightControls[2]!.x - rightControls[1]!.right).toBeCloseTo(4, 1);
    expect(rightControls[2]!.right).toBeCloseTo(metrics.headerRight - metrics.paddingRight, 1);

    for (const control of metrics.controls) {
      expect(control.width).toBeGreaterThanOrEqual(24);
      expect(control.height).toBeGreaterThanOrEqual(24);
    }

    await openDrawer(page);
    await waitForDrawerSettled(page);
    await expectDrawerGeometry(page, 272);
    const overflowWhileOpen = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(overflowWhileOpen).toBe(true);
    await closeDrawerWithEscape(page);
  });
});

test.describe('command palette', () => {
  test('Ctrl+K and the drawer Search item open it', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);

    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog', { name: 'Search' });
    await expect(dialog).toBeVisible();
    const input = page.locator('#global-search-input');
    await expect(input).toBeFocused();
    await expect(dialog.getByRole('button', { name: 'Home' })).toBeVisible();
    await input.fill('queue');
    await expect(dialog.getByRole('button', { name: 'Queue' })).toHaveCount(0);
    await expect(dialog.getByText('No matching pages.')).toBeVisible();
    await input.fill('');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(menuButton(page)).toBeFocused();

    await openDrawer(page);
    await waitForDrawerSettled(page);
    await drawer(page)
      .getByRole('button', { name: /Search/ })
      .click();
    await waitForDrawerGone(page);
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await input.fill('ticket');
    await dialog.getByRole('button', { name: 'My tickets' }).click();
    await page.waitForURL((url) => url.pathname === '/tickets');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('#main-content')).toBeFocused();
  });
});

test.describe('print and reduced-motion styles', () => {
  test('print hides the drawer, scrim and header actions', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, requester);
    await openDrawer(page);
    await waitForDrawerSettled(page);
    await page.emulateMedia({ media: 'print' });
    const display = await page.evaluate(() => ({
      panel: getComputedStyle(document.querySelector('#main-navigation-drawer')!).display,
      overlay: getComputedStyle(document.querySelector('.shell-drawer-overlay')!).display,
      actions: getComputedStyle(document.querySelector('.app-header-actions')!).display,
    }));
    expect(display.panel).toBe('none');
    expect(display.overlay).toBe('none');
    expect(display.actions).toBe('none');
    await page.emulateMedia({ media: 'screen' });
  });
});
