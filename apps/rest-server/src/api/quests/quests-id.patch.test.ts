import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { dbClient } from '@repo/db';
import { clearDatabase, QuestsSeed } from '@repo/db/test';
import { API_PREFIX } from '#api/rest.config.js';
import type { Quest, QuestDifficulty, QuestStatus } from '#domain/model/quests.model.js';
import { QuestErrors } from '#domain/quests/quests.error.js';
import { checkErrors } from '#test/checkers/checker.test.js';
import { checkQuest } from '#test/checkers/quests.checker.test.js';
import { RequestMaker } from '#test/request-maker.test.js';

describe('PATCH /quests/:id', () => {
  const endpoint = `${API_PREFIX}/quests`;
  const invalidDataMessage = 'Os dados enviados são inválidos. Por favor, reveja as informações.';
  const difficultyCases: Array<[QuestDifficulty, number]> = [
    ['easy', 10],
    ['normal', 25],
    ['high', 50],
  ];
  const statusCases: QuestStatus[] = ['open', 'in_progress', 'resolved'];
  const invalidEnumCases: Array<[unknown]> = [
    [null],
    [''],
    [' '],
    ['legendary'],
    ['RESOLVED'],
    [123],
    [false],
    [[]],
    [{}],
  ];
  const unknownFieldCases: Array<[string, unknown]> = [
    ['extra', '\u0000\ud800'],
    ['id', 'q_replacement'],
    ['xpReward', 9999],
    ['createdAt', '2000-01-01T00:00:00.000Z'],
    ['deletedAt', '2000-01-01T00:00:00.000Z'],
    ['updatedAt', '2000-01-01T00:00:00.000Z'],
    ['internalId', -1],
  ];
  const invalidTextCases: Array<[string, unknown]> = [
    ['null', null],
    ['a number', 123],
    ['a boolean', false],
    ['an array', []],
    ['an object', {}],
    ['empty', ''],
    ['only whitespace', ' \t\r\n '],
    ['only non-breaking spaces', '\u00a0\u202f'],
    ['only zero-width spaces', '\u200b'],
    ['only joiners', '\u200c\u200d\u2060'],
    ['only invisible characters mixed with whitespace', ' \u200b\u200d\u202e\ufe0f '],
    ['a NUL character', 'before\u0000after'],
    ['a C0 control character', 'before\u0007after'],
    ['a leading control character that trim would remove', '\u000bValid text'],
    ['a trailing control character that trim would remove', 'Valid text\u000c'],
    ['a DEL character', 'before\u007fafter'],
    ['a C1 control character', 'before\u0085after'],
    ['an unpaired high surrogate', 'before\ud800after'],
    ['an unpaired low surrogate', 'before\udc00after'],
  ];
  let requestMaker: RequestMaker<Quest, Record<string, unknown>>;

  beforeEach(() => {
    requestMaker = new RequestMaker();
  });

  afterEach(async () => {
    await clearDatabase();
  });

  it('should update only the title, preserve difficulty and status, and advance updatedAt', async () => {
    const questDb = await QuestsSeed.insert({
      difficulty: 'high',
      status: 'in_progress',
      updatedAt: new Date('2000-01-01T00:00:00.000Z'),
    });
    const body = { title: 'Updated title' };

    const response = await requestMaker.patch({ endpoint: `${endpoint}/${questDb.id}`, body });

    const updated = (await dbClient.query.questTable.findFirst({ where: { id: questDb.id } }))!;
    expect(updated).toEqual({ ...questDb, ...body, updatedAt: expect.any(Date) });
    expect(updated.updatedAt.getTime()).toBeGreaterThan(questDb.updatedAt.getTime());
    checkQuest(response.data, updated);
    expect(response.data.xpReward).toBe(50);
  });

  it('should update only the description and preserve omitted fields', async () => {
    const questDb = await QuestsSeed.insert({ difficulty: 'easy', status: 'resolved' });
    const body = { description: 'Updated description' };

    const response = await requestMaker.patch({ endpoint: `${endpoint}/${questDb.id}`, body });

    const updated = (await dbClient.query.questTable.findFirst({ where: { id: questDb.id } }))!;
    expect(updated).toEqual({ ...questDb, ...body, updatedAt: expect.any(Date) });
    checkQuest(response.data, updated);
    expect(response.data.xpReward).toBe(10);
  });

  it('should update all editable fields without modifying another quest', async () => {
    const questDb = await QuestsSeed.insert({ difficulty: 'easy' });
    const otherQuest = await QuestsSeed.insert();
    const body = { title: 'Updated title', description: 'Updated description', difficulty: 'high', status: 'resolved' };

    const response = await requestMaker.patch({ endpoint: `${endpoint}/${questDb.id}`, body });

    const updated = (await dbClient.query.questTable.findFirst({ where: { id: questDb.id } }))!;
    expect(updated).toEqual({ ...questDb, ...body, updatedAt: expect.any(Date) });
    checkQuest(response.data, updated);
    expect(response.data.xpReward).toBe(50);
    expect(await dbClient.query.questTable.findFirst({ where: { id: otherQuest.id } })).toEqual(otherQuest);
  });

  it.each(difficultyCases)('should update difficulty to %s and recalculate XP to %d', async (difficulty, xpReward) => {
    const questDb = await QuestsSeed.insert({
      difficulty: difficulty === 'high' ? 'easy' : 'high',
      status: 'resolved',
    });

    const response = await requestMaker.patch({ endpoint: `${endpoint}/${questDb.id}`, body: { difficulty } });

    const updated = (await dbClient.query.questTable.findFirst({ where: { id: questDb.id } }))!;
    expect(updated).toEqual({ ...questDb, difficulty, updatedAt: expect.any(Date) });
    checkQuest(response.data, updated);
    expect(response.data.xpReward).toBe(xpReward);
  });

  it.each(statusCases)('should update only the status to %s', async status => {
    const questDb = await QuestsSeed.insert({
      status: status === 'resolved' ? 'open' : 'resolved',
      difficulty: 'high',
    });

    const response = await requestMaker.patch({ endpoint: `${endpoint}/${questDb.id}`, body: { status } });

    const updated = (await dbClient.query.questTable.findFirst({ where: { id: questDb.id } }))!;
    expect(updated).toEqual({ ...questDb, status, updatedAt: expect.any(Date) });
    checkQuest(response.data, updated);
    expect(response.data.xpReward).toBe(50);
  });

  it('should trim text before validating its maximum length', async () => {
    const questDb = await QuestsSeed.insert();
    const title = 'a'.repeat(200);
    const description = 'b'.repeat(5000);

    const response = await requestMaker.patch({
      endpoint: `${endpoint}/${questDb.id}`,
      body: { title: `  ${title}  `, description: `\n${description}\t` },
    });

    const updated = (await dbClient.query.questTable.findFirst({ where: { id: questDb.id } }))!;
    expect(updated).toEqual({ ...questDb, title, description, updatedAt: expect.any(Date) });
    checkQuest(response.data, updated);
  });

  it('should accept emoji at the UTF-16 length limits', async () => {
    const questDb = await QuestsSeed.insert();
    const body = { title: '😀'.repeat(100), description: '😀'.repeat(2500) };

    const response = await requestMaker.patch({ endpoint: `${endpoint}/${questDb.id}`, body });

    const updated = (await dbClient.query.questTable.findFirst({ where: { id: questDb.id } }))!;
    expect(updated).toEqual({ ...questDb, ...body, updatedAt: expect.any(Date) });
    checkQuest(response.data, updated);
  });

  it.each([
    ['international text', 'Missão: ação! 日本語 العربية'],
    ['compound emoji', 'Family 👨‍👩‍👧‍👦 and adventurer 🧙‍♀️'],
    ['literal markup and SQL punctuation', '<script>alert("x")</script> O\'Brien; DROP TABLE quest; -- \\'],
    ['combining accents', 'é and e\u0301'],
    ['internal line breaks and tabs', 'First line\nSecond\tpart\r\nThird line'],
  ])('should preserve %s as plain text', async (_name, text) => {
    const questDb = await QuestsSeed.insert();
    const body = { title: text, description: text };

    const response = await requestMaker.patch({ endpoint: `${endpoint}/${questDb.id}`, body });

    const updated = (await dbClient.query.questTable.findFirst({ where: { id: questDb.id } }))!;
    expect(updated).toEqual({ ...questDb, ...body, updatedAt: expect.any(Date) });
    checkQuest(response.data, updated);
  });

  it.each(unknownFieldCases)('should ignore %s when an editable field is present', async (field, value) => {
    const questDb = await QuestsSeed.insert({ difficulty: 'high', status: 'in_progress' });
    const body = { title: 'Updated title', [field]: value };

    const response = await requestMaker.patch({ endpoint: `${endpoint}/${questDb.id}`, body });

    const updated = (await dbClient.query.questTable.findFirst({ where: { id: questDb.id } }))!;
    expect(updated).toEqual({ ...questDb, title: body.title, updatedAt: expect.any(Date) });
    checkQuest(response.data, updated);
    expect(response.data.xpReward).toBe(50);
  });

  it.each(unknownFieldCases)('should reject a body containing only %s', async (field, value) => {
    const questDb = await QuestsSeed.insert();

    const response = await requestMaker.patch({
      endpoint: `${endpoint}/${questDb.id}`,
      body: { [field]: value },
      expectedStatus: 422,
    });

    checkErrors(response, [{ code: 'VAL_01', message: invalidDataMessage }]);
    expect(await dbClient.query.questTable.findFirst({ where: { id: questDb.id } })).toEqual(questDb);
  });

  it('should reject an empty body without changing the quest', async () => {
    const questDb = await QuestsSeed.insert();

    const response = await requestMaker.patch({ endpoint: `${endpoint}/${questDb.id}`, body: {}, expectedStatus: 422 });

    checkErrors(response, [{ code: 'VAL_01', message: invalidDataMessage }]);
    expect(await dbClient.query.questTable.findFirst({ where: { id: questDb.id } })).toEqual(questDb);
  });

  for (const field of ['title', 'description'] as const) {
    describe(field, () => {
      it.each(invalidTextCases)('should reject %s without changing any field', async (_name, value) => {
        const questDb = await QuestsSeed.insert();

        const response = await requestMaker.patch({
          endpoint: `${endpoint}/${questDb.id}`,
          body: { status: 'resolved', [field]: value },
          expectedStatus: 422,
        });

        checkErrors(response, [{ code: 'VAL_01', message: invalidDataMessage }]);
        expect(await dbClient.query.questTable.findFirst({ where: { id: questDb.id } })).toEqual(questDb);
      });

      const maxLength = field === 'title' ? 200 : 5000;
      it.each([
        ['ASCII text', 'a'.repeat(maxLength + 1)],
        ['emoji', '😀'.repeat(maxLength / 2 + 1)],
        ['combining accents', 'e\u0301'.repeat(maxLength / 2) + 'a'],
      ])('should reject %s exceeding the UTF-16 length limit', async (_name, value) => {
        const questDb = await QuestsSeed.insert();

        const response = await requestMaker.patch({
          endpoint: `${endpoint}/${questDb.id}`,
          body: { [field]: value },
          expectedStatus: 422,
        });

        checkErrors(response, [{ code: 'VAL_01', message: invalidDataMessage }]);
        expect(await dbClient.query.questTable.findFirst({ where: { id: questDb.id } })).toEqual(questDb);
      });
    });
  }

  for (const field of ['difficulty', 'status'] as const) {
    it.each(invalidEnumCases)(`should reject invalid ${field} value %j without changing the quest`, async value => {
      const questDb = await QuestsSeed.insert();

      const response = await requestMaker.patch({
        endpoint: `${endpoint}/${questDb.id}`,
        body: { title: 'Must not be saved', [field]: value },
        expectedStatus: 422,
      });

      checkErrors(response, [{ code: 'VAL_01', message: invalidDataMessage }]);
      expect(await dbClient.query.questTable.findFirst({ where: { id: questDb.id } })).toEqual(questDb);
    });
  }

  it.each(['not-a-quest', 'q_%00'])('should reject invalid quest id %s', async id => {
    const response = await requestMaker.patch({
      endpoint: `${endpoint}/${id}`,
      body: { title: 'Updated title' },
      expectedStatus: 422,
    });

    checkErrors(response, [{ code: 'VAL_01', message: invalidDataMessage }]);
  });

  it('should give a 404 QST_01 error if the quest does not exist', async () => {
    const response = await requestMaker.patch({
      endpoint: `${endpoint}/q_missing`,
      body: { title: 'Updated title' },
      expectedStatus: 404,
    });

    checkErrors(response, [QuestErrors.NotFound]);
  });

  it('should give a 404 QST_01 error without modifying a soft-deleted quest', async () => {
    const questDb = await QuestsSeed.insert({ deletedAt: new Date() });

    const response = await requestMaker.patch({
      endpoint: `${endpoint}/${questDb.id}`,
      body: { title: 'Updated title', difficulty: 'high', status: 'resolved', deletedAt: null },
      expectedStatus: 404,
    });

    checkErrors(response, [QuestErrors.NotFound]);
    expect(await dbClient.query.questTable.findFirst({ where: { id: questDb.id } })).toEqual(questDb);
  });
});
