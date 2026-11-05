import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page, test } from '@playwright/test';

async function readProgress(page: Page) {
  const levelText = await page.getByRole('main').innerText();
  const levelMatch = levelText.match(/Nível (\d+)/);
  if (!levelMatch) {
    throw new Error('The player level is not visible.');
  }

  const level = Number(levelMatch[1]);
  const levelXp = Number(
    await page.getByRole('progressbar', { name: 'Experiência até o próximo nível' }).getAttribute('aria-valuenow'),
  );

  return { level, levelXp, totalXp: (level - 1) * 100 + levelXp };
}

async function advanceQuest(page: Page, card: Locator, questPath: string, action: string) {
  const responsePromise = page.waitForResponse(
    response => response.request().method() === 'PATCH' && new URL(response.url()).pathname === questPath,
  );
  await card.getByRole('button', { name: action, exact: true }).click();
  expect((await responsePromise).status()).toBe(200);

  // The board is optimistic: wait for the PATCH and its refresh, not just the new column.
  await expect(card.getByRole('button', { name: /^Editar missão:/ })).toBeEnabled();
}

test('should persist a completed high-difficulty quest and its 50 XP after reload', async ({ page }) => {
  const title = `E2E - Enfrentar o dragão ${randomUUID()}`;

  await page.goto('/');
  // Column headings appear only after the initial quest list has finished loading.
  await expect(page.getByRole('heading', { name: 'Pergaminhos Novos', exact: true })).toBeVisible();
  const initialProgress = await readProgress(page);

  await page.getByRole('button', { name: 'Nova missão', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Nova missão', exact: true });
  await dialog.getByLabel('Título da missão', { exact: true }).fill(title);
  await dialog.getByLabel('Descrição', { exact: true }).fill('Derrote o dragão e registre a vitória da guilda.');
  await dialog.getByLabel('Dificuldade', { exact: true }).selectOption({ label: 'Difícil' });

  const creationPromise = page.waitForResponse(
    response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/quests',
  );
  await dialog.getByRole('button', { name: 'Publicar missão', exact: true }).click();
  const creationResponse = await creationPromise;
  expect(creationResponse.status()).toBe(201);
  const createdQuest: { id: string } = await creationResponse.json();
  const questPath = `/api/v1/quests/${createdQuest.id}`;

  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Difícil');
  await expect(card).toContainText('50 XP');

  await advanceQuest(page, card, questPath, 'Aceitar missão');
  await expect.poll(() => readProgress(page)).toEqual(initialProgress);
  await advanceQuest(page, card, questPath, 'Selar a vitória');

  const expectedTotalXp = initialProgress.totalXp + 50;
  const expectedProgress = {
    level: Math.floor(expectedTotalXp / 100) + 1,
    levelXp: expectedTotalXp % 100,
    totalXp: expectedTotalXp,
  };
  await expect(card).toContainText('Cantada pelos bardos');
  await expect.poll(() => readProgress(page)).toEqual(expectedProgress);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Lendas Concluídas', exact: true })).toBeVisible();
  await expect(card).toContainText('Cantada pelos bardos');
  await expect.poll(() => readProgress(page)).toEqual(expectedProgress);
});
