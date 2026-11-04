import { afterAll, afterEach, beforeAll, describe, expect, it, mock, spyOn } from 'bun:test';
import { DatabaseIdGenerator, dbClient } from '@repo/db';
import { clearDatabase } from '@repo/db/test';
import { API_PREFIX } from '#api/rest.config.js';
import type { Quest, QuestDifficulty, QuestInput } from '#domain/model/quests.model.js';
import { checkErrors } from '#test/checkers/checker.test.js';
import { checkQuest } from '#test/checkers/quests.checker.test.js';
import { ValidationError } from '#test/checkers/validation.error.test.js';
import { RequestMaker } from '#test/request-maker.test.js';

describe('POST /quests', () => {
  const endpoint = `${API_PREFIX}/quests`;
  const questId = 'q_123';
  const invalidDataMessage = 'Os dados enviados são inválidos. Por favor, reveja as informações.';
  const difficultyCases: Array<[QuestDifficulty, number]> = [
    ['easy', 10],
    ['normal', 25],
    ['high', 50],
  ];

  let requestMaker: RequestMaker<Quest, QuestInput>;

  beforeAll(() => {
    requestMaker = new RequestMaker();
    spyOn(DatabaseIdGenerator, 'generate').mockReturnValue(questId);
  });

  afterEach(async () => {
    await clearDatabase();
  });

  afterAll(() => {
    mock.restore();
  });

  it('should create quest successfully with the default difficulty', async () => {
    const body = { title: 'Login page is throwing 500', description: 'Users report a server error.' };
    const response = await requestMaker.post({ endpoint, body });

    const questDb = (await dbClient.query.questTable.findFirst({ where: { id: questId } }))!;
    checkQuest(response.data, questDb);
    expect(questDb).toEqual({
      id: questId,
      title: body.title,
      description: body.description,
      status: 'open',
      difficulty: 'normal',
      internalId: expect.any(Number),
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date),
      deletedAt: null,
    });
  });

  it('should create a quest with createdAt less than five seconds from now', async () => {
    const body = { title: 'New quest', description: 'Created just now.' };
    const response = await requestMaker.post({ endpoint, body });
    const now = Date.now();

    const questDb = (await dbClient.query.questTable.findFirst({ where: { id: questId } }))!;
    checkQuest(response.data, questDb);

    const createdAt = new Date(response.data.createdAt).getTime();
    expect(Math.abs(createdAt - now)).toBeLessThan(5_000);
  });

  it.each(difficultyCases)('should create a quest with %s difficulty and %d XP', async (difficulty, xpReward) => {
    const body = { title: 'Urgent: production checkout is down', description: 'desc', difficulty };
    const response = await requestMaker.post({ endpoint, body });

    const questDb = (await dbClient.query.questTable.findFirst({ where: { id: questId } }))!;
    checkQuest(response.data, questDb);
    expect(response.data.xpReward).toBe(xpReward);
    expect(questDb.difficulty).toBe(difficulty);
  });

  it('should give an error if difficulty is legendary', async () => {
    const body = { title: 'New quest', description: 'desc', difficulty: 'legendary' } as any;
    const response = await requestMaker.post({ endpoint, body, expectedStatus: 422 });

    checkErrors(response, [{ code: 'VAL_01', message: invalidDataMessage }]);
  });

  it('should give an error if title is missing', async () => {
    const body = { description: 'desc' } as any;
    const response = await requestMaker.post({ endpoint, body, expectedStatus: 422 });

    checkErrors(response, [
      { code: 'VAL_01', message: invalidDataMessage, details: [{ message: ValidationError.requiredString }] },
    ]);
  });

  it('should give an error if title is not a string', async () => {
    const body = { title: 12345, description: 'desc' } as any;
    const response = await requestMaker.post({ endpoint, body, expectedStatus: 422 });

    checkErrors(response, [
      {
        code: 'VAL_01',
        message: invalidDataMessage,
        details: [{ message: ValidationError.invalidStringType }],
      },
    ]);
  });

  it('should give an error if description is missing', async () => {
    const body = { title: 'Missing description' } as any;
    const response = await requestMaker.post({ endpoint, body, expectedStatus: 422 });

    checkErrors(response, [
      { code: 'VAL_01', message: invalidDataMessage, details: [{ message: ValidationError.requiredString }] },
    ]);
  });

  for (const field of ['title', 'description'] as const) {
    it.each([
      ['NUL', 'before\u0000after'],
      ['an unpaired high surrogate', '\ud800'],
      ['an unpaired low surrogate', '\udc00'],
      ['a C0 control', 'before\u0007after'],
      ['a leading vertical tab', '\u000bValid text'],
      ['a trailing form feed', 'Valid text\u000c'],
      ['DEL', 'before\u007fafter'],
      ['a C1 control', 'before\u0085after'],
      ['only zero-width spaces', '\u200b'],
      ['only invisible characters', ' \u200c\u200d\u2060\u202e\ufe0f '],
    ])(`should reject %s in ${field} without creating a quest`, async (_name, value) => {
      const body = { title: 'New quest', description: 'Description', [field]: value };

      const response = await requestMaker.post({ endpoint, body, expectedStatus: 422 });

      checkErrors(response, [{ code: 'VAL_01', message: invalidDataMessage }]);
      expect(await dbClient.query.questTable.findFirst({ where: { id: questId } })).toBeUndefined();
    });
  }

  it.each([
    ['international text and compound emoji', 'Missão 日本語 العربية 👨‍👩‍👧‍👦 🧙‍♀️ é e\u0301'],
    ['literal markup, punctuation, line breaks and tabs', "<b>O'Brien</b>; -- \\\nSecond\tpart\r\nThird"],
  ])('should preserve %s when creating a quest', async (_name, text) => {
    const body = { title: text, description: text };

    const response = await requestMaker.post({ endpoint, body });

    const questDb = (await dbClient.query.questTable.findFirst({ where: { id: questId } }))!;
    expect(questDb.title).toBe(text);
    expect(questDb.description).toBe(text);
    checkQuest(response.data, questDb);
  });
});
