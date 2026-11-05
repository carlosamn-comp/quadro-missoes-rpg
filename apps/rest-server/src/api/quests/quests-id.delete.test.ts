import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { Paginated } from '@repo/core/pagination';
import { dbClient } from '@repo/db';
import { clearDatabase, QuestsSeed } from '@repo/db/test';
import { API_PREFIX } from '#api/rest.config.js';
import type { Quest, QuestStatus } from '#domain/model/quests.model.js';
import { QuestErrors } from '#domain/quests/quests.error.js';
import { checkErrors, checkPage } from '#test/checkers/checker.test.js';
import { checkQuest, checkQuests } from '#test/checkers/quests.checker.test.js';
import { RequestMaker } from '#test/request-maker.test.js';

describe('DELETE /quests/:id', () => {
  const endpoint = `${API_PREFIX}/quests`;
  let requestMaker: RequestMaker<Quest>;

  beforeEach(() => {
    requestMaker = new RequestMaker();
  });

  afterEach(async () => {
    await clearDatabase();
  });

  it.each(['open', 'in_progress', 'resolved'] satisfies QuestStatus[])(
    'should soft-delete a %s quest and return its JSON representation with status 200',
    async status => {
      const questDb = await QuestsSeed.insert({
        status,
        difficulty: 'high',
        updatedAt: new Date('2000-01-01T00:00:00.000Z'),
      });
      const otherQuest = await QuestsSeed.insert();

      const response = await requestMaker.delete({ endpoint: `${endpoint}/${questDb.id}` });

      const deleted = (await dbClient.query.questTable.findFirst({ where: { id: questDb.id } }))!;
      expect(deleted).toEqual({ ...questDb, deletedAt: expect.any(Date), updatedAt: expect.any(Date) });
      expect(deleted.updatedAt.getTime()).toBeGreaterThan(questDb.updatedAt.getTime());
      checkQuest(response.data, deleted);
      expect(response.data.xpReward).toBe(50);
      expect(await dbClient.query.questTable.findFirst({ where: { id: otherQuest.id } })).toEqual(otherQuest);
    },
  );

  it('should exclude the removed quest from list results, counts and status-filtered pagination', async () => {
    const removed = await QuestsSeed.insert({ status: 'resolved', createdAt: new Date('2026-01-02T00:00:00Z') });
    const resolved = await QuestsSeed.insert({ status: 'resolved', createdAt: new Date('2026-01-01T00:00:00Z') });
    const open = await QuestsSeed.insert({ status: 'open', createdAt: new Date('2026-01-03T00:00:00Z') });
    const listRequest = new RequestMaker<Paginated<Quest>>();

    await requestMaker.delete({ endpoint: `${endpoint}/${removed.id}` });
    const response = await listRequest.get({ endpoint });

    checkQuests(response.data.nodes, [open, resolved]);
    expect(response.data.count).toBe(2);

    const filtered = await listRequest.get({ endpoint, query: { status: 'resolved', limit: 1 } });

    checkQuests(filtered.data.nodes, [resolved]);
    expect(filtered.data.count).toBe(1);
    checkPage(filtered.data.pageInfo, { limit: 1, hasNextPage: false });
  });

  it('should return 404 when fetching a removed quest by id', async () => {
    const questDb = await QuestsSeed.insert();
    await requestMaker.delete({ endpoint: `${endpoint}/${questDb.id}` });

    const response = await requestMaker.get({ endpoint: `${endpoint}/${questDb.id}`, expectedStatus: 404 });

    checkErrors(response, [QuestErrors.NotFound]);
  });

  it('should return 404 without modifying a removed quest when patching it', async () => {
    const questDb = await QuestsSeed.insert();
    await requestMaker.delete({ endpoint: `${endpoint}/${questDb.id}` });
    const deleted = await dbClient.query.questTable.findFirst({ where: { id: questDb.id } });
    const patchRequest = new RequestMaker<Quest, { title: string }>();

    const response = await patchRequest.patch({
      endpoint: `${endpoint}/${questDb.id}`,
      body: { title: 'Must not be saved' },
      expectedStatus: 404,
    });

    checkErrors(response, [QuestErrors.NotFound]);
    expect(await dbClient.query.questTable.findFirst({ where: { id: questDb.id } })).toEqual(deleted);
  });

  it('should return 404 QST_01 when the quest does not exist', async () => {
    const response = await requestMaker.delete({ endpoint: `${endpoint}/q_missing`, expectedStatus: 404 });

    checkErrors(response, [QuestErrors.NotFound]);
  });

  it('should return 404 without modifying an already soft-deleted quest', async () => {
    const questDb = await QuestsSeed.insert({
      deletedAt: new Date('2000-01-01T00:00:00.000Z'),
      updatedAt: new Date('2000-01-01T00:00:00.000Z'),
    });

    const response = await requestMaker.delete({ endpoint: `${endpoint}/${questDb.id}`, expectedStatus: 404 });

    checkErrors(response, [QuestErrors.NotFound]);
    expect(await dbClient.query.questTable.findFirst({ where: { id: questDb.id } })).toEqual(questDb);
  });

  it('should return 404 on the second deletion and preserve the first deletion timestamps', async () => {
    const questDb = await QuestsSeed.insert();
    await requestMaker.delete({ endpoint: `${endpoint}/${questDb.id}` });
    const deleted = await dbClient.query.questTable.findFirst({ where: { id: questDb.id } });

    const response = await requestMaker.delete({ endpoint: `${endpoint}/${questDb.id}`, expectedStatus: 404 });

    checkErrors(response, [QuestErrors.NotFound]);
    expect(await dbClient.query.questTable.findFirst({ where: { id: questDb.id } })).toEqual(deleted);
  });

  it.each(['not-a-quest', 'q_%00'])('should return 422 for invalid quest id %s', async id => {
    const response = await requestMaker.delete({ endpoint: `${endpoint}/${id}`, expectedStatus: 422 });

    checkErrors(response, [
      { code: 'VAL_01', message: 'Os dados enviados são inválidos. Por favor, reveja as informações.' },
    ]);
  });
});
