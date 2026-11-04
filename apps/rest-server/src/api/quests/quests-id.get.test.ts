import { afterEach, beforeEach, describe, it } from 'bun:test';
import { GENERIC_ERROR_MESSAGE } from '@repo/core/error';
import { clearDatabase, QuestsSeed } from '@repo/db/test';
import { API_PREFIX } from '#api/rest.config.js';
import type { Quest } from '#domain/model/quests.model.js';
import { QuestErrors } from '#domain/quests/quests.error.js';
import { checkErrors } from '#test/checkers/checker.test.js';
import { checkQuest } from '#test/checkers/quests.checker.test.js';
import { RequestMaker } from '#test/request-maker.test.js';

describe('GET /quests/:id', () => {
  const invalidDataMessage = 'Os dados enviados são inválidos. Por favor, reveja as informações.';
  let requestMaker: RequestMaker<Quest>;

  beforeEach(() => {
    requestMaker = new RequestMaker();
  });

  afterEach(async () => {
    await clearDatabase();
  });

  it('should return the quest successfully', async () => {
    const questDb = await QuestsSeed.insert();

    const response = await requestMaker.get({ endpoint: `${API_PREFIX}/quests/${questDb.id}` });

    checkQuest(response.data, questDb);
  });

  it('should give a 404 error if the quest does not exist', async () => {
    const response = await requestMaker.get({ endpoint: `${API_PREFIX}/quests/q_missing`, expectedStatus: 404 });

    checkErrors(response, [QuestErrors.NotFound]);
  });

  it.each(['not-a-quest', 'q_%00'])('should give a validation error for invalid quest id %s', async id => {
    const response = await requestMaker.get({ endpoint: `${API_PREFIX}/quests/${id}`, expectedStatus: 422 });

    checkErrors(response, [{ code: 'VAL_01', message: invalidDataMessage }]);
  });

  it('should give a 500 error if the stored status is not a known quest status', async () => {
    const questDb = await QuestsSeed.insert({ status: 'archived' });

    const response = await requestMaker.get({ endpoint: `${API_PREFIX}/quests/${questDb.id}`, expectedStatus: 500 });

    checkErrors(response, [{ code: 'GLB_01', message: GENERIC_ERROR_MESSAGE }]);
  });
});
