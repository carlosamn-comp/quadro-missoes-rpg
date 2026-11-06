import { expect, type Locator, test } from '@playwright/test';

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error('The expected HUD element has no visible bounding box.');
  }
  return box;
}

function overlaps(
  first: { x: number; y: number; width: number; height: number },
  second: { x: number; y: number; width: number; height: number },
) {
  return (
    first.x < second.x + second.width &&
    first.x + first.width > second.x &&
    first.y < second.y + second.height &&
    first.y + first.height > second.y
  );
}

for (const theme of ['light', 'dark']) {
  for (const level of [1, 2, 3, 4, 5]) {
    test(`should keep level ${level} ornaments aligned and clear of content in ${theme} mode`, async ({ page }) => {
      const quests = Array.from({ length: (level - 1) * 2 + 1 }, (_, index) => ({
        id: `hud_frame_${index}`,
        title: `Missão da guilda ${index + 1}`,
        description: 'Uma missão concluída para conferir a ficha do jogador.',
        status: 'resolved',
        difficulty: index === 0 ? 'normal' : 'high',
        xpReward: index === 0 ? 25 : 50,
        createdAt: '2026-11-01T12:00:00.000Z',
      }));
      await page.addInitScript(value => localStorage.setItem('quest-board-theme', value), theme);
      await page.route('**/api/v1/quests**', route =>
        route.fulfill({
          json: {
            nodes: quests,
            count: quests.length,
            pageInfo: { limit: 100, offset: 0, hasNextPage: false, hasPreviousPage: false },
          },
        }),
      );
      await page.goto('/');
      const hud = page.locator('.quest-player-hud');
      await expect(hud).toContainText(`Nível ${level}`);
      // Web-font swapping can move the HUD between separate geometry measurements.
      await page.evaluate(async () => {
        await document.fonts.ready;
      });

      let plaqueSize: { width: number; height: number } | undefined;
      let cornerSize: { width: number; height: number } | undefined;
      for (const width of [320, 768, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        const hudBox = await boxOf(hud);
        expect(hudBox.x).toBeGreaterThanOrEqual(0);
        expect(hudBox.x + hudBox.width).toBeLessThanOrEqual(width);
        await expect(hud.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');

        const frame = hud.locator('.quest-player-hud-frame');
        if (level === 1) {
          await expect(frame).toHaveCount(0);
          continue;
        }

        await expect(frame).toHaveAttribute('aria-hidden', 'true');
        await expect(frame).toHaveCSS('pointer-events', 'none');
        const contentBox = await boxOf(hud.locator('.quest-player-hud__content'));
        const plaqueBox = await boxOf(frame.locator('.quest-player-hud-frame__plaque'));
        const currentPlaqueSize = { width: plaqueBox.width, height: plaqueBox.height };
        plaqueSize ??= currentPlaqueSize;
        expect(currentPlaqueSize).toEqual(plaqueSize);
        expect(Math.abs(plaqueBox.x + plaqueBox.width / 2 - (hudBox.x + hudBox.width / 2))).toBeLessThan(0.5);
        expect(overlaps(plaqueBox, contentBox)).toBe(false);

        const corners = frame.locator('.quest-player-hud-frame__corner');
        for (let index = 0; index < (await corners.count()); index++) {
          const cornerBox = await boxOf(corners.nth(index));
          const currentCornerSize = { width: cornerBox.width, height: cornerBox.height };
          cornerSize ??= currentCornerSize;
          expect(currentCornerSize).toEqual(cornerSize);
          expect(
            overlaps(cornerBox, contentBox),
            `Viewport ${width}, corner ${index}: ${JSON.stringify({ cornerBox, contentBox })}`,
          ).toBe(false);
        }

        const jewels = frame.locator('.quest-player-hud-frame__diamond');
        for (let index = 0; index < (await jewels.count()); index++) {
          expect(overlaps(await boxOf(jewels.nth(index)), contentBox)).toBe(false);
        }

        if (level === 5) {
          await expect(frame.locator('.quest-player-hud-frame__stem')).toHaveCount(0);
          const lineBox = await boxOf(frame.locator('.quest-player-hud-frame__line--top'));
          const lineY = lineBox.y + lineBox.height / 2;
          expect(Math.abs(lineY - (plaqueBox.y + plaqueBox.height / 2))).toBeLessThan(0.5);
          const diamonds = frame.locator('.quest-player-hud-frame__plaque-diamond');
          await expect(diamonds).toHaveCount(2);
          const leftDiamond = await boxOf(diamonds.nth(0));
          const rightDiamond = await boxOf(diamonds.nth(1));
          for (const diamond of [leftDiamond, rightDiamond]) {
            expect(Math.abs(diamond.y + diamond.height / 2 - lineY)).toBeLessThan(0.5);
          }
          expect(leftDiamond.x + leftDiamond.width).toBeLessThan(plaqueBox.x);
          expect(rightDiamond.x).toBeGreaterThan(plaqueBox.x + plaqueBox.width);
          expect(lineBox.x).toBeLessThan(plaqueBox.x);
          expect(lineBox.x + lineBox.width).toBeGreaterThan(plaqueBox.x + plaqueBox.width);
        }
      }
    });
  }
}
