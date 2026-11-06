import { expect, test } from '@playwright/test';

test('should start in light mode without a saved choice even when the system uses dark mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');

  await expect(page.getByRole('button', { name: 'Tema escuro', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
  expect(await page.evaluate(() => localStorage.getItem('quest-board-theme'))).toBeNull();
});

test('should write and restore both themes through the same quest-board-theme key on reload', async ({ page }) => {
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Tema escuro', exact: true });

  await toggle.click();
  expect(await page.evaluate(() => localStorage.getItem('quest-board-theme'))).toBe('dark');

  await page.reload();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);

  await toggle.click();
  expect(await page.evaluate(() => localStorage.getItem('quest-board-theme'))).toBe('light');

  await page.reload();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
});

for (const savedTheme of ['dark', 'light', 'invalid']) {
  test(`should apply saved ${savedTheme} before React starts`, async ({ page }) => {
    await page.addInitScript(theme => localStorage.setItem('quest-board-theme', theme), savedTheme);
    // A blocked entrypoint proves the HTML bootstrap, rather than React, restores the theme.
    await page.route('**/src/index.tsx', route => route.abort());

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('#root')).toBeEmpty();
    if (savedTheme === 'dark') {
      await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    } else {
      await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
    }
  });
}

for (const failure of ['access', 'read'] as const) {
  test(`should start in light mode and allow toggling when storage ${failure} fails`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(failureMode => {
      if (failureMode === 'access') {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('Storage is blocked', 'SecurityError');
          },
        });
      } else {
        Storage.prototype.getItem = () => {
          throw new DOMException('Storage is blocked', 'SecurityError');
        };
      }
    }, failure);

    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Tema escuro', exact: true });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
    expect(errors).toEqual([]);
  });
}
